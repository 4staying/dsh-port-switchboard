import { afterEach, test, vi } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { mkdtemp } from "node:fs/promises";
import { StateStore, type StateDefaults } from "../src/backend/store.ts";
import { SwitchboardService } from "../src/backend/service.ts";
import { createWireServerHandler } from "../src/adapters/wire-server.ts";
import { createWireClient } from "../src/adapters/wire-client.ts";
import { createOwnerRpcHandler } from "../src/dsh/rpc.ts";
import type { SwitchboardRpcMethod } from "../src/protocol/types.ts";
import { SwitchboardError } from "../src/protocol/errors.ts";

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
});

async function tempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), prefix));
  cleanups.push(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

test("StateStore persists atomically and quarantines corrupt files without crashing", async () => {
  const dir = await tempDir("psb-store-");
  const file = path.join(dir, "state.json");
  const defaults: StateDefaults = {
    front: { host: "127.0.0.1", port: 12480 },
    target: { host: "127.0.0.1", port: 3000 },
  };
  const store = new StateStore(file);
  assert.equal((await store.load(defaults)).warning, null);

  await store.save({
    ...(await store.load(defaults)).state,
    target: { host: "127.0.0.1", port: 5173 },
  });
  assert.equal((await store.load(defaults)).state.target?.port, 5173);

  await fs.writeFile(file, "{ broken", "utf8");
  const recovered = await store.load(defaults);
  assert.ok(recovered.warning);
  await fs.access(`${file}.invalid`);
});

test("wire server and wire client adapters round-trip Switchboard operations end-to-end", async () => {
  const upstream = net.createServer((s) => s.on("data", (d) => s.write(`OK:${d.toString()}`)));
  const upstreamPort = await new Promise<number>((resolve) =>
    upstream.listen({ host: "127.0.0.1", port: 0 }, () => {
      const a = upstream.address();
      resolve(typeof a === "object" && a ? a.port : 0);
    }),
  );
  cleanups.push(() => new Promise<void>((r) => upstream.close(() => r())));

  const dir = await tempDir("psb-svc-");
  const service = new SwitchboardService({
    config: { port: 0, targetPort: upstreamPort },
    statePath: path.join(dir, "web.json"),
  });
  cleanups.push(() => service.dispose());
  await service.init();

  // In-memory wire transport with the exact { ok, value } / { ok, error } envelope used by Connection RPC.
  const serverHandler = createWireServerHandler(service);
  const client = createWireClient({
    async call<T>(
      method: SwitchboardRpcMethod,
      payload?: unknown,
      signal?: AbortSignal,
    ): Promise<T> {
      const res = await serverHandler(method, payload ?? {}, signal);
      if (!res.ok) throw new SwitchboardError(res.error.code, res.error.message, res.error.details);
      return res.value as T;
    },
  });

  const s0 = await client.status();
  assert.equal(s0.running, true);

  const saved = await client.savePreset({ name: "Vite", target: String(upstreamPort) });
  assert.ok(saved.presets.some((p) => p.name === "Vite"));
  const s1 = await client.switchTarget(String(upstreamPort));
  assert.equal(s1.target.port, upstreamPort);

  // Custom front door port roundtrip via client.setFront.
  const freePort = await new Promise<number>((resolve) => {
    const probe = net.createServer();
    probe.listen({ host: "127.0.0.1", port: 0 }, () => {
      const a = probe.address();
      const p = typeof a === "object" && a ? a.port : 0;
      probe.close(() => resolve(p));
    });
  });
  const s2 = await client.setFront({ port: freePort });
  assert.equal(s2.front.endpoint, `127.0.0.1:${freePort}`);

  // Persisted JSON has custom front port and no agent-tool remnants.
  const savedJson = JSON.parse(await fs.readFile(path.join(dir, "web.json"), "utf8"));
  assert.equal(savedJson.front.port, freePort);

  // Restart from disk with no explicit port in config -> picks up custom front port.
  await service.stop();
  const service2 = new SwitchboardService({ config: {}, statePath: path.join(dir, "web.json") });
  await service2.init();
  try {
    assert.equal(service2.getStatus({ probe: false }).front.port, freePort);
    assert.equal(service2.getStatus({ probe: false }).running, true);
  } finally {
    await service2.dispose();
  }
});

test("owner RPC bridge rejects non-owner peers and switchTarget never clears listener bind error", async () => {
  const blocker = net.createServer();
  const busyPort = await new Promise<number>((resolve) =>
    blocker.listen({ host: "127.0.0.1", port: 0 }, () => {
      const a = blocker.address();
      resolve(typeof a === "object" && a ? a.port : 0);
    }),
  );
  cleanups.push(() => new Promise<void>((r) => blocker.close(() => r())));

  const dir = await tempDir("psb-owner-");
  const service = new SwitchboardService({
    config: { port: busyPort, targetPort: 3000 },
    statePath: path.join(dir, "s.json"),
  });
  cleanups.push(() => service.dispose());
  await service.init();
  assert.equal(service.getStatus({ probe: false }).running, false);
  assert.equal(service.getStatus({ probe: false }).startupRetrying, true);

  const handler = createOwnerRpcHandler(service);
  const signal = new AbortController().signal;
  const denied = await handler("switch", { target: "3000" }, signal, {
    principal: { kind: "guest" },
  });
  assert.equal(denied.ok, false);
  if (!denied.ok) assert.equal(denied.error.code, "port-switchboard/forbidden");

  const sw = await handler("switch", { target: "3001" }, signal, { principal: { kind: "owner" } });
  assert.equal(sw.ok, true);
  if (sw.ok) {
    const st = sw.value as { running: boolean; lastError: { code: string } | null };
    assert.equal(st.running, false);
    assert.equal(st.lastError?.code, "EADDRINUSE");
  }
});

test("autoStart config is the fallback for missing or incomplete state, saved preferences win", async () => {
  const file = path.join(await tempDir("psb-defaults-"), "state.json");
  for (const contents of [null, "{}", "{broken", '{"autoStart":true}']) {
    if (contents) await fs.writeFile(file, contents);
    const service = new SwitchboardService({
      config: { port: 0, autoStart: false },
      statePath: file,
    });
    try {
      const status = await service.init();
      assert.equal(status.autoStart, contents === '{"autoStart":true}');
      assert.equal(status.running, status.autoStart);
    } finally {
      await service.dispose();
    }
  }
});

test("selecting the same target retries a failed save and persists recent targets", async () => {
  const dir = await tempDir("psb-save-");
  const file = path.join(dir, "settings", "state.json");
  const service = new SwitchboardService({
    config: { port: 0, autoStart: false },
    statePath: file,
  });
  cleanups.push(() => service.dispose());
  await service.init();
  await fs.writeFile(path.dirname(file), "blocked");
  const failed = await service.switchTarget(4444);
  assert.equal(failed.warningCode, "PERSIST_FAILED");
  await fs.unlink(path.dirname(file));
  const saved = await service.switchTarget(4444);
  assert.equal(saved.warningCode, null);
  assert.deepEqual(JSON.parse(await fs.readFile(file, "utf8")).recentTargets, saved.recentTargets);
});

test("stopping during a failed start prevents a background restart", async () => {
  const blocker = net.createServer();
  await new Promise<void>((resolve) => blocker.listen(0, "127.0.0.1", resolve));
  const busyPort = (blocker.address() as net.AddressInfo).port;
  cleanups.push(() => new Promise<void>((resolve) => blocker.close(() => resolve())));
  const service = new SwitchboardService({
    statePath: path.join(await tempDir("psb-stop-"), "state.json"),
  });
  cleanups.push(() => service.dispose());
  service.proxy.requestedPort = busyPort;
  const [, stopped] = await Promise.all([service.start(), service.stop()]);
  assert.equal(stopped.running, false);
  assert.equal(stopped.startupRetrying, false);
  assert.equal(stopped.lastError, null);
});

test("a saved target conflicting with the configured front is visible and repairable", async () => {
  const file = path.join(await tempDir("psb-conflict-"), "state.json");
  await fs.writeFile(file, JSON.stringify({ target: { host: "127.0.0.1", port: 4567 } }));
  const service = new SwitchboardService({ config: { port: 4567 }, statePath: file });
  cleanups.push(() => service.dispose());
  const status = await service.init();
  assert.equal(status.running, false);
  assert.equal(status.lastError?.code, "SELF_LOOP");
  const repaired = await service.switchTarget(4568);
  assert.equal(repaired.lastError, null);
  assert.equal(repaired.running, false);
});

test("background retry recovers after the previous listener releases the port", async () => {
  const blocker = net.createServer();
  await new Promise<void>((resolve) => blocker.listen(0, "127.0.0.1", resolve));
  const port = (blocker.address() as net.AddressInfo).port;
  cleanups.push(() => new Promise<void>((resolve) => blocker.close(() => resolve())));
  const service = new SwitchboardService({
    config: { port },
    statePath: path.join(await tempDir("psb-recover-"), "state.json"),
  });
  cleanups.push(() => service.dispose());
  assert.equal((await service.init()).startupRetrying, true);
  await new Promise<void>((resolve) => blocker.close(() => resolve()));
  await vi.waitFor(() => assert.equal(service.getStatus({ probe: false }).running, true), {
    timeout: 3000,
  });
  const status = service.getStatus({ probe: false });
  assert.equal(status.startupRetrying, false);
  assert.equal(status.lastError, null);
  assert.equal(status.front.boundPort, port);
});

test("invalid RPC flags cannot silently change a saved auto-start preference", async () => {
  const file = path.join(await tempDir("psb-pref-"), "state.json");
  const service = new SwitchboardService({
    config: { port: 0, autoStart: false },
    statePath: file,
  });
  cleanups.push(() => service.dispose());
  await service.init();
  const handle = createWireServerHandler(service);
  for (const enabled of ["false", 1, undefined, null]) {
    const result = await handle("setAutoStart", { enabled });
    assert.equal(result.ok, false);
    assert.equal(service.getStatus({ probe: false }).autoStart, false);
  }
  await assert.rejects(fs.access(file), { code: "ENOENT" });
});

test("overlapping stores in one host use independent temp files and commit valid snapshots", async () => {
  const dir = await tempDir("psb-overlap-");
  const file = path.join(dir, "state.json");
  const store = new StateStore(file);
  const { state } = await store.load({
    front: { host: "127.0.0.1", port: 12480 },
    target: { host: "127.0.0.1", port: 3000 },
  });
  const writes = Array.from({ length: 8 }, (_, index) => ({
    ...state,
    target: { host: "127.0.0.1", port: 3000 + index },
  }));
  await Promise.all(writes.map((value) => new StateStore(file).save(value)));
  const actual = JSON.parse(await fs.readFile(file, "utf8"));
  assert.deepEqual(actual, writes[actual.target.port - 3000]);
  assert.deepEqual(await fs.readdir(dir), ["state.json"]);
});

test("disposal waits for the most recent queued settings write", async () => {
  const file = path.join(await tempDir("psb-flush-"), "state.json");
  const service = new SwitchboardService({
    config: { port: 0, autoStart: false },
    statePath: file,
  });
  await service.init();
  const writes = Array.from({ length: 8 }, (_, i) => service.switchTarget(5000 + i));
  await service.dispose();
  const actual = JSON.parse(await fs.readFile(file, "utf8"));
  await Promise.all(writes);
  assert.equal(actual.target.port, 5007);
  assert.deepEqual(
    actual.recentTargets.map((target: { port: number }) => target.port),
    [5007, 5006, 5005, 5004, 5003, 5002, 5001, 5000],
  );
});

test("stopping while state loads cancels automatic startup", async () => {
  const service = new SwitchboardService({
    config: { port: 0 },
    statePath: path.join(await tempDir("psb-loading-"), "state.json"),
  });
  cleanups.push(() => service.dispose());
  await Promise.all([service.init(), service.stop()]);
  const status = service.getStatus({ probe: false });
  assert.equal(status.running, false);
  assert.equal(status.front.boundHost, null);
});

test("initialization can be disposed before activation without installing a stale RPC route", async () => {
  const { apply } = await import("../src/dsh/service.ts");
  const inject = vi.fn();
  const cleanup: Array<() => unknown> = [];
  const statePath = path.join(await tempDir("psb-host-"), "state.json");
  const activation = apply(
    {
      effect(install) {
        const dispose = install();
        if (typeof dispose === "function") cleanup.push(() => dispose());
      },
      inject,
    },
    { port: 0, statePath },
  );
  await Promise.all(cleanup.map((dispose) => dispose()));
  await activation;
  assert.equal(inject.mock.calls.length, 0);
});

test("undo preserves preset identity and conflicting edits never overwrite another preset", async () => {
  const file = path.join(await tempDir("psb-presets-"), "state.json");
  const service = new SwitchboardService({
    config: { port: 0, autoStart: false },
    statePath: file,
  });
  cleanups.push(() => service.dispose());
  const original = await service.init();
  const [first, second] = original.presets;
  await service.deletePreset(first.id);
  const undone = await service.savePreset({ id: first.id, name: first.name, target: first });
  assert.deepEqual(
    undone.presets.find((p) => p.id === first.id),
    first,
  );
  await assert.rejects(service.savePreset({ id: first.id, name: "collision", target: second }), {
    code: "PRESET_CONFLICT",
  });
  assert.deepEqual(service.getStatus({ probe: false }).presets, undone.presets);
});
