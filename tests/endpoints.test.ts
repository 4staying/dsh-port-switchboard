import { test } from "vitest";
import assert from "node:assert/strict";
import {
  assertNoSelfLoop,
  canonicalHost,
  connectHost,
  formatEndpoint,
  isLoopbackHost,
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
