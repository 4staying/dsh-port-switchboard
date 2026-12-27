import { afterEach, test, vi } from "vitest";
import assert from "node:assert/strict";
import {
  ClientProcessResolver,
  cleanProcessName,
  clientLookupKey,
  matchClientOwnerRows,
  parseAddressPort,
  parseLsofTcpOwners,
  parseNetstatTcpRows,
  parseProcTcpConnections,
  resolveProcClients,
  type ClientLookupTarget,
  type ResolvedProcess,
} from "../src/backend/client-process.ts";

afterEach(() => {
  vi.useRealTimers();
});

test("lsof parser and tuple matcher select the client socket, never the proxy's own socket", () => {
  const fixture = [
    "p101",
    "cGoogle Chrome Helper (Renderer)",
    "f25",
    "tIPv4",
    "n127.0.0.1:57762->127.0.0.1:12480",
    "p202",
    "cDeepSeek Harness",
    "f88",
    "tIPv4",
    "n127.0.0.1:12480->127.0.0.1:57762",
    "f89",
    "tIPv6",
    "n[::1]:12480->[::1]:57764",
    "p303",
    "cIPv6App",
    "f3",
    "tIPv6",
    "n[::1]:57764->[::1]:12480",
    "p304",
    "cMappedApp",
    "f4",
    "tIPv4",
    "n127.0.0.1:57765->127.0.0.1:12480",
  ].join("\n");
  const rows = parseLsofTcpOwners(fixture);
  assert.equal(rows.length, 5);
  const targets: ClientLookupTarget[] = [
    { key: "a", host: "127.0.0.1", port: 57762, remotePort: 12480 },
    { key: "b", host: "::1", port: 57764, remotePort: 12480 },
    { key: "c", host: "::ffff:127.0.0.1", port: 57765, remotePort: 12480 },
  ];
  const matched = matchClientOwnerRows(targets, rows);
  assert.equal(matched.get("a")?.pid, 101);
  assert.equal(matched.get("a")?.command, "Google Chrome Helper (Renderer)");
  assert.equal(matched.get("b")?.pid, 303);
  assert.equal(matched.get("c")?.pid, 304);
});

test("address, process name, /proc and netstat parsers handle platform variants", () => {
  assert.deepEqual(parseAddressPort("[::1]:8080"), { host: "::1", port: 8080 });
  assert.deepEqual(parseAddressPort("::ffff:127.0.0.1:3000"), { host: "127.0.0.1", port: 3000 });
  assert.equal(parseAddressPort("broken"), null);
  assert.equal(cleanProcessName("NeteaseMusic Helper"), "NeteaseMusic");
  assert.equal(cleanProcessName("chrome.exe"), "chrome");
  assert.equal(cleanProcessName("node"), "node");
  assert.equal(cleanProcessName("—"), null);

  const localHex = "0100007F:" + (57762).toString(16).toUpperCase().padStart(4, "0");
  const remoteHex = "0100007F:" + (12480).toString(16).toUpperCase().padStart(4, "0");
  const procText = [
    "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode",
    `   0: ${localHex} ${remoteHex} 01 00000000:00000000 00:00000000 00000000  501        0 987654 1`,
    `   1: ${localHex} 00000000:0000 0A 00000000:00000000 00:00000000 00000000  501        0 123456 1`,
  ].join("\n");
  const procRows = parseProcTcpConnections(procText, false);
  assert.equal(procRows.length, 1);
  assert.equal(procRows[0]!.localPort, 57762);
  assert.equal(procRows[0]!.remotePort, 12480);
  assert.equal(procRows[0]!.inode, "987654");

  const win = parseNetstatTcpRows(
    "  TCP    127.0.0.1:57762      127.0.0.1:12480    ESTABLISHED     4242\r\n" +
      "  TCP    0.0.0.0:12480          0.0.0.0:0              LISTENING       999\r\n",
  );
  assert.equal(win.length, 2);
  assert.equal(win[0]!.pid, 4242);
  assert.equal(win[0]!.localPort, 57762);
});

test("Linux matches live socket inodes before resolving PIDs, including IPv6", async () => {
  const v4 = "0100007F";
  const v6 = "00000000000000000000000001000000";
  const row = (src: string, dst: string, inode: string) =>
    `0: ${src}:E1A2 ${dst}:30C0 01 00000000:00000000 00:00000000 00000000 501 0 ${inode}`;
  const sockets = [
    ...parseProcTcpConnections(
      ["header", row(v4, v4, "0"), row(v4, "0200007F", "91"), row(v4, v4, "92")].join("\n"),
      false,
    ),
    ...parseProcTcpConnections(["header", row(v6, v6, "93")].join("\n"), true),
  ];
  const matches = await resolveProcClients(
    ["127.0.0.1", "::1"].map((host) => ({
      key: host,
      host,
      port: 57762,
      remoteHost: host,
      remotePort: 12480,
    })),
    sockets,
    async (inodes) => {
      assert.deepEqual(inodes, new Set(["92", "93"]));
      return new Map([
        ["92", { pid: 123, process: "node" }],
        ["93", { pid: 456, process: "curl" }],
      ]);
    },
  );
  assert.deepEqual(matches.get("127.0.0.1"), { pid: 123, process: "node" });
  assert.deepEqual(matches.get("::1"), { pid: 456, process: "curl" });
});

test("owner lookup and cache keys distinguish destination IPs on the same port", () => {
  const rows = parseLsofTcpOwners(
    [
      "p0",
      "n127.0.0.1:51000->127.0.0.1:12480",
      "p101",
      "n127.0.0.1:51000->127.0.0.2:12480",
      "p202",
      "n127.0.0.1:51000->127.0.0.1:12480",
    ].join("\n"),
  );
  const targets = ["::ffff:127.0.0.1", "127.0.0.2"].map((remoteHost) => ({
    key: clientLookupKey("127.0.0.1", 51000, 12480, remoteHost),
    host: "127.0.0.1",
    port: 51000,
    remoteHost,
    remotePort: 12480,
  }));
  const hits = matchClientOwnerRows(targets, rows);
  assert.equal(hits.get(targets[0].key)?.pid, 202);
  assert.equal(hits.get(targets[1].key)?.pid, 101);
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flushMicrotasks = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

test("resolver is non-blocking, single-flight, loopback-only, and caches hits", async () => {
  const gate = deferred<Map<string, ResolvedProcess>>();
  const calls: ClientLookupTarget[][] = [];
  const resolver = new ClientProcessResolver({
    minAttemptIntervalMs: 1000,
    lookup: (targets) => {
      calls.push(targets);
      return gate.promise;
    },
  });
  const k = clientLookupKey("127.0.0.1", 50001, 12480);
  const target = { key: k, host: "127.0.0.1", port: 50001, remotePort: 12480 };
  resolver.kick([target, { key: "remote", host: "192.168.1.20", port: 50001 }]);
  assert.equal(resolver.peek(k), undefined);
  resolver.kick([target]);
  await flushMicrotasks();
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.length, 1);
  gate.resolve(new Map([[k, { pid: 777, process: "curl" }]]));
  await flushMicrotasks();
  assert.deepEqual(resolver.peek(k), { pid: 777, process: "curl" });
  // Cached result means no further lookup even after cooldown.
  await new Promise((r) => setTimeout(r, 20));
  resolver.kick([target]);
  await flushMicrotasks();
  assert.equal(calls.length, 1);
  await resolver.dispose();
});

test("resolver refreshes expired entries that were not peeked first", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(10_000);
  let counter = 0;
  const resolver = new ClientProcessResolver({
    minAttemptIntervalMs: 0,
    positiveTtlMs: 1000,
    lookup: async (targets) => {
      counter += 1;
      return new Map(
        targets.map((t) => [t.key, { pid: counter, process: counter === 1 ? "first" : "next" }]),
      );
    },
  });
  resolver.kick([{ key: "k0", host: "127.0.0.1", port: 40000 }]);
  await vi.advanceTimersByTimeAsync(1);
  assert.equal(resolver.peek("k0")?.process, "first");
  vi.setSystemTime(12_000);
  resolver.kick([{ key: "k0", host: "127.0.0.1", port: 40000 }]);
  await vi.advanceTimersByTimeAsync(1);
  assert.equal(resolver.peek("k0")?.process, "next");
  await resolver.dispose();
});

test("resolver enforces hard cache capacity and ignores post-dispose results", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(10_000);
  const resolver = new ClientProcessResolver({
    maxEntries: 16,
    minAttemptIntervalMs: 0,
    lookup: async (targets) => new Map(targets.map((t) => [t.key, { pid: 2, process: "app" }])),
  });
  const mk = (start: number, n: number) =>
    Array.from({ length: n }, (_, i) => ({
      key: "k" + (start + i),
      host: "127.0.0.1",
      port: 41000 + start + i,
    }));
  resolver.kick(mk(0, 16));
  await vi.advanceTimersByTimeAsync(1);
  resolver.kick(mk(16, 4));
  await vi.advanceTimersByTimeAsync(1);
  const present = Array.from({ length: 20 }, (_, i) => resolver.peek("k" + i)).filter(Boolean);
  assert.equal(present.length, 16);
  assert.equal(resolver.peek("k0"), undefined);
  assert.equal(resolver.peek("k19")?.process, "app");
  await resolver.dispose();

  const slow = deferred<Map<string, ResolvedProcess>>();
  const r2 = new ClientProcessResolver({ minAttemptIntervalMs: 0, lookup: () => slow.promise });
  r2.kick([{ key: "late", host: "127.0.0.1", port: 42000 }]);
  await vi.advanceTimersByTimeAsync(0);
  const disposeP = r2.dispose();
  slow.resolve(new Map([["late", { pid: 5, process: "late" }]]));
  await vi.advanceTimersByTimeAsync(1);
  await disposeP;
  assert.equal(r2.peek("late"), undefined);
});

test("all 500 visible sessions get a turn even when early lookups expire", async () => {
  vi.useFakeTimers();
  const targets = Array.from({ length: 500 }, (_, i) => ({
    key: String(i),
    host: "127.0.0.1",
    port: 40000 + i,
  }));
  for (const success of [true, false]) {
    const seen = new Set<string>();
    const resolver = new ClientProcessResolver({
      lookup: async (batch) => {
        assert.ok(batch.length <= 48);
        for (const t of batch) seen.add(t.key);
        return success
          ? new Map(batch.map((t) => [t.key, { pid: 1, process: "node" }]))
          : new Map();
      },
    });
    for (let i = 0; i < 11; i++) {
      resolver.kick(targets);
      await vi.advanceTimersByTimeAsync(2000);
    }
    assert.equal(seen.size, targets.length);
    if (success) assert.ok(targets.every((t) => resolver.peek(t.key)?.pid === 1));
    await resolver.dispose();
  }
});
