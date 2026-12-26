import { test } from "vitest";
import assert from "node:assert/strict";
import net from "node:net";
import {
  decodeProcAddress,
  parseLsofFieldOutput,
  parseNetstatWindows,
  parseProcNetTcp,
  scanListeners,
} from "../src/backend/discovery.ts";

test("decodeProcAddress handles IPv4, IPv6 loopback and IPv4-mapped", () => {
  assert.equal(decodeProcAddress("0100007F", false), "127.0.0.1");
  assert.equal(decodeProcAddress("00000000000000000000000001000000", true), "::1");
  assert.equal(decodeProcAddress("0000000000000000FFFF00000100007F", true), "127.0.0.1");
});

test("proc, lsof, and netstat parsers extract listeners", () => {
  const text = [
    "  sl  local_address rem_address   st ... inode",
    "   0: 0100007F:1F90 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 12345 1 0000000000000000",
    "   1: 0100007F:1F90 0100007F:ABCD 01 00000000:00000000 00:00000000 00000000  1000        0 12346 1 0000000000000000",
  ].join("\n");
  assert.deepEqual(parseProcNetTcp(text, false), [
    { host: "127.0.0.1", port: 8080, inode: "12345" },
  ]);
  assert.equal(parseLsofFieldOutput("p123\ncnode\nn127.0.0.1:3000")[0]?.process, "node");
  assert.equal(
    parseNetstatWindows("  TCP    127.0.0.1:5173  0.0.0.0:0  LISTENING  777")[0]?.pid,
    777,
  );
});

test("scanListeners discovers a real local TCP listener on this machine", async () => {
  const server = net.createServer();
  const port = await new Promise<number>((resolve) =>
    server.listen({ host: "127.0.0.1", port: 0 }, () => {
      const addr = server.address();
      resolve(typeof addr === "object" && addr ? addr.port : 0);
    }),
  );
  try {
    const result = await scanListeners();
    const found = result.listeners.find((l) => l.port === port);
    assert.ok(found, `expected port ${port} in ${result.listeners.length} listeners`);
    assert.equal(found.connectHost, "127.0.0.1");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("wildcard listeners keep the correct address family on macOS and Windows", () => {
  const lsof = parseLsofFieldOutput("p123\ncnode\nf20\ntIPv6\nn*:5173\nf21\ntIPv4\nn*:5173");
  assert.deepEqual(
    lsof.map((row) => row.host),
    ["::", "0.0.0.0"],
  );
  const windows = parseNetstatWindows(
    "  TCP    [::]:5173   [::]:0   LISTENING   777\r\n  UDP    [::]:5173   *:*  777",
  );
  assert.deepEqual(windows, [{ host: "::", port: 5173, pid: 777, process: "—" }]);
});

test("two local services in one process on the same port remain independently selectable", async (ctx) => {
  const ipv4 = net.createServer();
  const ipv6 = net.createServer();
  const bind = (server: net.Server, host: string, port = 0) =>
    new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen({ port, host }, resolve);
    });
  try {
    await bind(ipv4, "127.0.0.1");
    const port = (ipv4.address() as net.AddressInfo).port;
    try {
      await bind(ipv6, "::1", port);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "EADDRNOTAVAIL" || code === "EAFNOSUPPORT" || code === "EADDRINUSE")
        return ctx.skip("IPv6 loopback is unavailable on the selected port");
      throw err;
    }
    const result = await scanListeners();
    const hosts = result.listeners.filter((l) => l.port === port).map((l) => l.connectHost);
    assert.ok(hosts.includes("127.0.0.1"));
    assert.ok(hosts.includes("::1"));
  } finally {
    ipv4.close();
    ipv6.close();
  }
});
