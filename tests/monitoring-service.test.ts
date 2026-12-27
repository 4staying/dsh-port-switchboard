import { afterEach, test, vi } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { mkdtemp } from "node:fs/promises";
import { SwitchboardService } from "../src/backend/service.ts";

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  vi.useRealTimers();
  while (cleanups.length) await cleanups.pop()!();
});

function listen(server: net.Server, port = 0): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen({ host: "127.0.0.1", port }, () => {
      const addr = server.address();
      resolve(typeof addr === "object" && addr ? addr.port : port);
    });
  });
}

async function tempStatePath(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "psb-mon-"));
  cleanups.push(() => fs.rm(dir, { recursive: true, force: true }));
  return path.join(dir, "state.json");
}

test("active sessions resolve local client app asynchronously and sample bounded traffic", async () => {
  const upstreamSockets = new Set<net.Socket>();
  const upstream = net.createServer((s) => {
    upstreamSockets.add(s);
    s.on("data", (d) => s.write(d));
    s.on("close", () => upstreamSockets.delete(s));
    s.on("error", () => {});
  });
  const upstreamPort = await listen(upstream);
  cleanups.push(async () => {
    for (const s of upstreamSockets) s.destroy();
    await new Promise<void>((r) => upstream.close(() => r()));
  });

  const service = new SwitchboardService({
    config: { port: 0, targetPort: upstreamPort },
    statePath: await tempStatePath(),
  });
  cleanups.push(() => service.dispose());
  await service.init();

  const client = net.createConnection({
    host: "127.0.0.1",
    port: service.getStatus({ probe: false }).front.port,
  });
  cleanups.push(async () => {
    client.destroy();
  });
  await new Promise<void>((resolve, reject) => {
    client.once("connect", () => resolve());
    client.once("error", reject);
  });
  client.write(Buffer.alloc(8192, 1));
  await new Promise<void>((resolve) => client.once("data", () => resolve()));

  const deadline = Date.now() + 3500;
  let resolved = service.getStatus({ probe: false }).sessions[0];
  while ((!resolved || !resolved.clientProcess) && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 60));
    resolved = service.getStatus({ probe: false }).sessions[0];
  }
  assert.ok(resolved, "session is active");
  assert.ok(
    resolved.clientProcess,
    `expected client process name, got ${JSON.stringify(resolved)}`,
  );
  assert.equal(resolved.clientPid, process.pid);
  assert.equal(resolved.listenHost, client.remoteAddress);
  const s = service.getStatus({ probe: false });
  assert.ok(s.traffic && s.traffic.length <= 120);
  assert.equal(s.stats.bytesUp >= 8192, true);
  client.destroy();
});

test("traffic sampler uses fixed 2s ticks and stops cleanly on dispose", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(100_000);
  const service = new SwitchboardService({
    config: { port: 0, autoStart: false },
    statePath: await tempStatePath(),
  });
  cleanups.push(() => service.dispose());
  let fakeUp = 0;
  let fakeDown = 1000;
  vi.spyOn(service.proxy, "counters").mockImplementation(() => ({
    bytesUp: fakeUp,
    bytesDown: fakeDown,
  }));
  await service.init();
  fakeUp += 4096;
  fakeDown += 8192;
  await vi.advanceTimersByTimeAsync(2000);
  await vi.advanceTimersByTimeAsync(2000);
  const traffic = service.getStatus({ probe: false }).traffic ?? [];
  assert.deepEqual(traffic, [
    { time: 102_000, up: 2048, down: 4096 },
    { time: 104_000, up: 0, down: 0 },
  ]);
  await service.dispose();
  await vi.advanceTimersByTimeAsync(10_000);
  assert.deepEqual(service.getStatus({ probe: false }).traffic, traffic);
});

test("stopped front door never labels a real service on its configured port as front door", async () => {
  const realService = net.createServer();
  const occupiedPort = await listen(realService);
  cleanups.push(() => new Promise<void>((r) => realService.close(() => r())));

  const service = new SwitchboardService({
    config: { port: occupiedPort, autoStart: false },
    statePath: await tempStatePath(),
  });
  cleanups.push(() => service.dispose());
  await service.init();
  assert.equal(service.getStatus({ probe: false }).running, false);
  const scan = await service.listPorts({ force: true });
  const row = scan.items.find((l) => l.port === occupiedPort);
  assert.ok(row, "the real listener is listed");
  assert.equal(row!.isFrontDoor, false);
});
