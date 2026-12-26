import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { createDshClient } from "../src/dsh/transport.ts";
import { describeError } from "../src/frontend/format.ts";
import { createTranslator } from "../src/frontend/i18n.ts";

test("an unresponsive RPC cannot block the panel after timeout or cancellation", async () => {
  const call = vi.fn(() => new Promise<never>(() => {}));
  const client = createDshClient(() => ({ rpc: { call } }));
  const controller = new AbortController();
  const pending = client.status(controller.signal);
  const reason = new DOMException("Timed out", "TimeoutError");
  controller.abort(reason);
  await assert.rejects(pending, (err) => err === reason);
  await assert.rejects(client.start(controller.signal), (err) => err === reason);
  assert.equal(call.mock.calls.length, 1);
  const t = createTranslator();
  assert.equal(describeError(reason, t), t("errTimeout"));
});

test("malformed RPC successes and invalid flags fail before updating the UI", async () => {
  for (const reply of [null, {}, { ok: "false" }, { ok: true }, { ok: true, value: null }]) {
    const client = createDshClient(() => ({ rpc: { call: async () => reply } }));
    await assert.rejects(client.status(), { code: "TRANSPORT_ERROR" });
  }
});

test("structured backend errors retain their message and kept endpoint across the transport", async () => {
  const t = createTranslator();
  assert.equal(
    describeError({ code: "ENOTFOUND", message: "Address could not be resolved" }, t),
    "Address could not be resolved",
  );
  const details = { endpoint: "127.0.0.1:6001", keptEndpoint: "127.0.0.1:6000" };
  const client = createDshClient(() => ({
    rpc: {
      call: async () => ({ ok: false, error: { code: "EADDRINUSE", message: "busy", details } }),
    },
  }));
  await assert.rejects(
    client.setFront({ port: 6001 }),
    (err) =>
      describeError(err, t) ===
      t("errEADDRINUSEKept", { endpoint: details.endpoint, kept: details.keptEndpoint }),
  );
});
