import { test } from "vitest";
import assert from "node:assert/strict";
import {
  assertNoSelfLoop,
  canonicalHost,
  connectHost,
  formatEndpoint,
  frontBrowserUrl,
  isLoopbackHost,
  listenerRouting,
  parseEndpoint,
  sameEndpoint,
  SwitchboardError,
  validatePort,
} from "../src/protocol/index.ts";

test("parseEndpoint accepts ports, host:port, IPv6 brackets and URLs", () => {
  assert.deepEqual(parseEndpoint("3000"), { host: "127.0.0.1", port: 3000 });
  assert.deepEqual(parseEndpoint(5173), { host: "127.0.0.1", port: 5173 });
  assert.deepEqual(parseEndpoint("localhost:5173"), { host: "localhost", port: 5173 });
  assert.deepEqual(parseEndpoint("[::1]:8888"), { host: "::1", port: 8888 });
  assert.deepEqual(parseEndpoint("http://127.0.0.1:3000/app?x=1"), {
    host: "127.0.0.1",
    port: 3000,
  });
  assert.deepEqual(parseEndpoint("0.0.0.0:8080"), { host: "127.0.0.1", port: 8080 });
  assert.deepEqual(parseEndpoint({ host: "[::1]", port: 9000 }), { host: "::1", port: 9000 });
});

test("parseEndpoint rejects invalid input with stable error codes", () => {
  for (const bad of ["", "abc", "0", "70000", "[::1]", "::1", "http://127.0.0.1/path", "1:2:3"]) {
    assert.throws(
      () => parseEndpoint(bad),
      (err: unknown) => err instanceof SwitchboardError,
    );
  }
  assert.throws(
    () => validatePort(1.5),
    (err: unknown) => (err as SwitchboardError).code === "INVALID_PORT",
  );
});

test("loopback equivalence and wildcard formatting helpers", () => {
  assert.equal(connectHost("0.0.0.0"), "127.0.0.1");
  assert.equal(connectHost("::"), "::1");
  assert.equal(frontBrowserUrl("::", 8000), "http://[::1]:8000/");
  assert.equal(frontBrowserUrl("0.0.0.0", 8000), "http://127.0.0.1:8000/");
  assert.equal(formatEndpoint("::1", 8080), "[::1]:8080");
  assert.equal(formatEndpoint("127.0.0.1", 8080), "127.0.0.1:8080");
  assert.ok(isLoopbackHost("localhost") && isLoopbackHost("127.0.0.1") && isLoopbackHost("::1"));
  assert.ok(!isLoopbackHost("0.0.0.0"));
  assert.equal(canonicalHost("localhost"), "127.0.0.1");
  assert.ok(sameEndpoint({ host: "localhost", port: 3000 }, { host: "127.0.0.1", port: 3000 }));
});

test("assertNoSelfLoop blocks identical front and target port", () => {
  assert.throws(
    () => assertNoSelfLoop(12480, 12480),
    (err: unknown) => (err as SwitchboardError).code === "SELF_LOOP",
  );
  assert.doesNotThrow(() => assertNoSelfLoop(12480, 3000));
});

test("URL parsing keeps explicit default ports and ignores port-like credentials and paths", () => {
  assert.deepEqual(parseEndpoint("http://localhost:80/"), { host: "localhost", port: 80 });
  assert.deepEqual(parseEndpoint("https://[::1]:443?q=:80"), { host: "::1", port: 443 });
  assert.deepEqual(parseEndpoint("ws://localhost:080"), { host: "localhost", port: 80 });
  for (const invalid of [
    "http://localhost/path:80",
    "http://user:80@localhost",
    "https://localhost?q=:443",
    "https://localhost#:443",
  ]) {
    assert.throws(() => parseEndpoint(invalid), { code: "INVALID_ENDPOINT" });
  }
});

test("distinct loopback addresses remain selectable even when their ports are identical", () => {
  const v4 = parseEndpoint("127.0.0.1:3000");
  for (const address of ["[::1]:3000", "127.0.0.2:3000"]) {
    const other = parseEndpoint(address);
    assert.ok(isLoopbackHost(other.host));
    assert.ok(!sameEndpoint(v4, other));
  }
  for (const host of ["127.example.com", "127.0.0.1.example.com", "127.0.0.999"])
    assert.ok(!isLoopbackHost(host));
});

test("invalid bracketed endpoints and host delimiters cannot be saved as socket addresses", () => {
  for (const bad of [
    "[]:3000",
    "[hostname]:3000",
    "[::1::2]:3000",
    "user@host:80",
    "example.org?x:80",
    "a\u0000b:80",
    { host: "host:80", port: 80 },
    { host: 127, port: 80 },
    { host: "", port: 80 },
  ]) {
    assert.throws(() => parseEndpoint(bad), SwitchboardError);
  }
  assert.deepEqual(parseEndpoint("[fe80::1%en0]:3000"), { host: "fe80::1%en0", port: 3000 });
});

test("distinguish active front listeners from ports blocked by the self-loop guard", () => {
  const row = { connectHost: "127.0.0.1", port: 12480 };
  const blocked = { isFrontDoor: false, conflicts: true };
  assert.deepEqual(listenerRouting(row, 12480), blocked);
  assert.deepEqual(listenerRouting(row, 12480, 12480, "::1"), blocked);
  assert.deepEqual(listenerRouting(row, 0, 12480, "0.0.0.0"), {
    isFrontDoor: true,
    conflicts: true,
  });
  assert.deepEqual(listenerRouting(row, 23456, 23456, "127.0.0.1"), {
    isFrontDoor: false,
    conflicts: false,
  });
});
