import { afterEach, test } from "vitest";
import assert from "node:assert/strict";
import net from "node:net";
import { SwitchboardProxy } from "../src/backend/proxy.ts";
import { SwitchboardError } from "../src/protocol/errors.ts";

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
});

function listen(server: net.Server, host = "127.0.0.1", port = 0): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen({ host, port }, () => {
      const addr = server.address();
      resolve(typeof addr === "object" && addr ? addr.port : port);
    });
  });
}

function closeServer(server: net.Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

function startTagServer(tag: string): Promise<{ port: number; close: () => Promise<void> }> {
  const sockets = new Set<net.Socket>();
  const server = net.createServer({ allowHalfOpen: true }, (socket) => {
    sockets.add(socket);
    socket.setNoDelay(true);
    let buf = "";
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      let idx: number;
      while ((idx = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 1);
        socket.write(`${tag}:${line}\n`);
      }
    });
    socket.on("end", () => socket.end());
    socket.on("error", () => {});
    socket.on("close", () => sockets.delete(socket));
  });
  return listen(server).then((port) => ({
    port,
    close: async () => {
      for (const s of sockets) s.destroy();
      await closeServer(server);
    },
  }));
}

function connectClient(port: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.on("error", () => {});
      resolve(socket);
    });
    socket.once("error", reject);
  });
}

function exchange(socket: net.Socket, line: string): Promise<string> {
  return new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("exchange timed out")), 3000);
    const onData = (chunk: Buffer): void => {
      buf += chunk.toString("utf8");
      const idx = buf.indexOf("\n");
      if (idx !== -1) {
        clearTimeout(timer);
        socket.off("data", onData);
        resolve(buf.slice(0, idx));
      }
    };
    socket.on("data", onData);
    socket.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    socket.write(`${line}\n`);
  });
}

async function waitFor(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error("waitFor timed out");
}

test("TCP switchboard routes and switches targets while keeping existing connections pinned", async () => {
  const a = await startTagServer("A");
  const b = await startTagServer("B");
  const proxy = new SwitchboardProxy();
  cleanups.push(
    async () => {
      await proxy.dispose();
    },
    a.close,
    b.close,
  );

  proxy.requestedPort = 0;
  proxy.setTarget("127.0.0.1", a.port);
  await proxy.start();
  const frontPort = proxy.boundPort!;
  assert.ok(frontPort > 0);

  const c1 = await connectClient(frontPort);
  assert.equal(await exchange(c1, "hello"), "A:hello");
  await waitFor(() => proxy.snapshot().activeConnections === 1);

  proxy.setTarget("127.0.0.1", b.port);
  const c2 = await connectClient(frontPort);
  assert.equal(await exchange(c2, "hi"), "B:hi");
  assert.equal(await exchange(c1, "again"), "A:again");
  const snap = proxy.snapshot();
  assert.equal(snap.activeConnections, 2);
  assert.ok(snap.sessions.every((s) => s.listenPort === frontPort));

  c1.destroy();
  c2.destroy();
  await waitFor(() => proxy.snapshot().activeConnections === 0);
  assert.throws(
    () => proxy.setTarget("127.0.0.1", frontPort),
    (e: unknown) => (e as SwitchboardError).code === "SELF_LOOP",
  );
});

test("half-close propagates for HTTP/1.0 style request-response", async () => {
  let received = "";
  const server = net.createServer({ allowHalfOpen: true }, (socket) => {
    socket.on("data", (c) => {
      received += c.toString("utf8");
    });
    socket.on("end", () =>
      socket.end("HTTP/1.0 200 OK\r\nContent-Length: 5\r\nConnection: close\r\n\r\nhello"),
    );
    socket.on("error", () => {});
  });
  const upstreamPort = await listen(server);
  const proxy = new SwitchboardProxy();
  cleanups.push(
    async () => {
      await proxy.dispose();
    },
    () => closeServer(server),
  );
  proxy.requestedPort = 0;
  proxy.setTarget("127.0.0.1", upstreamPort);
  await proxy.start();

  const response = await new Promise<string>((resolve, reject) => {
    const client = net.createConnection({
      host: "127.0.0.1",
      port: proxy.boundPort!,
      allowHalfOpen: true,
    });
    let text = "";
    client.on("data", (c) => {
      text += c.toString("utf8");
    });
    client.on("end", () => {
      client.end();
      resolve(text);
    });
    client.on("error", reject);
    client.once("connect", () => {
      client.write("GET / HTTP/1.0\r\n\r\n");
      client.end();
    });
  });
  assert.match(response, /200 OK/);
  assert.match(received, /GET \/ HTTP/);
});

test("setFront keeps old front door alive on EADDRINUSE and preserves existing sessions on move", async () => {
  const a = await startTagServer("A");
  const blocker = net.createServer();
  const blockedPort = await listen(blocker);
  const proxy = new SwitchboardProxy();
  cleanups.push(
    async () => {
      await proxy.dispose();
    },
    () => closeServer(blocker),
    a.close,
  );

  proxy.requestedPort = 0;
  proxy.setTarget("127.0.0.1", a.port);
  await proxy.start();
  const originalPort = proxy.boundPort!;

  await assert.rejects(
    proxy.setFront({ host: "127.0.0.1", port: blockedPort }),
    (err: unknown) =>
      (err as SwitchboardError).code === "EADDRINUSE" &&
      Boolean((err as SwitchboardError).details.keptEndpoint),
  );
  assert.equal(proxy.boundPort, originalPort);

  // Open a long-lived connection on the old front door.
  const longLived = await connectClient(originalPort);
  assert.equal(await exchange(longLived, "before"), "A:before");

  // Move to a free port: old listener stops accepting new connections, existing one keeps working.
  const probe = net.createServer();
  const freePort = await listen(probe);
  await closeServer(probe);
  await proxy.setFront({ host: "127.0.0.1", port: freePort });

  assert.equal(proxy.boundPort, freePort);
  await assert.rejects(
    connectClient(originalPort),
    (e: unknown) => (e as NodeJS.ErrnoException).code === "ECONNREFUSED",
  );
  const cNew = await connectClient(freePort);
  assert.equal(await exchange(cNew, "moved"), "A:moved");
  assert.equal(await exchange(longLived, "still-here"), "A:still-here");

  const snap = proxy.snapshot();
  assert.equal(snap.activeConnections, 2);
  const portsInSessions = snap.sessions.map((s) => s.listenPort).sort((x, y) => x - y);
  assert.deepEqual(
    portsInSessions,
    [originalPort, freePort].sort((x, y) => x - y),
  );

  longLived.destroy();
  cNew.destroy();
});
