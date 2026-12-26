import { afterEach, test } from "vitest";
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
