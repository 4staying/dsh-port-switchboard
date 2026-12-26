import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { SwitchboardService } from "../src/backend/service.ts";
import { scanListeners, type ScanResult } from "../src/backend/discovery.ts";

vi.mock("../src/backend/discovery.ts", () => ({ scanListeners: vi.fn() }));

function result(hosts: string[]): ScanResult {
  return {
    source: "fixture",
    error: null,
    scannedAt: Date.now(),
    listeners: hosts.map((host) => ({
      host,
      connectHost: host,
      port: 3000,
      process: "node",
      pid: 123,
      hint: "frontend",
    })),
  };
}

test("listener scans share work, refresh target flags from live settings and expire after a bind", async () => {
  const service = new SwitchboardService();
  service.proxy.requestedPort = 0;
  const scan = vi.mocked(scanListeners);
  let completeOldScan!: (result: ScanResult) => void;
  const old = new Promise<ScanResult>((resolve) => {
    completeOldScan = resolve;
  });
  scan.mockReturnValueOnce(old).mockResolvedValueOnce(result(["127.0.0.1", "::1", "127.0.0.2"]));
  try {
    const first = service.listPorts();
    const second = service.listPorts({ force: true });
    assert.equal(scan.mock.calls.length, 1);
    await service.start();
    const current = await service.listPorts();
    assert.equal(scan.mock.calls.length, 2);
    assert.deepEqual(
      current.items.map((l) => l.isTarget),
      [true, false, false],
    );
    completeOldScan(result([]));
    await Promise.all([first, second]);
    service.proxy.setTarget("::1", 3000);
    assert.deepEqual(
      (await service.listPorts()).items.map((l) => l.isTarget),
      [false, true, false],
    );
    assert.equal(scan.mock.calls.length, 2);
    await service.stop();
    scan.mockResolvedValueOnce(result([]));
    assert.equal((await service.listPorts()).total, 0);
    assert.equal(scan.mock.calls.length, 3);
  } finally {
    await service.dispose();
  }
});
