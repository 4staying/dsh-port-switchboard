import { test, expect, vi } from "vitest";
import { createPortScanner } from "../src/frontend/port-scan.ts";
import type { PortsResult, SwitchboardClientApi } from "../src/protocol/types.ts";

const result: PortsResult = {
  items: [],
  total: 0,
  truncated: false,
  scannedAt: 1000,
  source: "test",
  error: null,
};

function setup() {
  const ports = vi.fn<SwitchboardClientApi["ports"]>();
  const onResult = vi.fn();
  const onError = vi.fn();
  const onLoading = vi.fn();
  const scanner = createPortScanner({ ports }, onResult, onError, onLoading, (key) => key);
  return { ports, onResult, onError, onLoading, ...scanner };
}

test("a forced silent scan takes over the loading indicator and ignores late responses", async () => {
  const { ports, onResult, onLoading, loadPorts } = setup();
  let finish!: (value: PortsResult) => void;
  ports
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(result);
  const manual = loadPorts(true);
  expect(onLoading).toHaveBeenLastCalledWith(true);
  await loadPorts(false, true);
  expect(ports).toHaveBeenCalledTimes(1);
  await loadPorts(true, true);
  expect(ports.mock.calls[0][1]?.aborted).toBe(true);
  expect(onLoading.mock.calls).toEqual([[true], [false]]);
  finish({ ...result, scannedAt: 1 });
  await manual;
  expect(onResult.mock.calls).toEqual([[result]]);
});

test("scan errors preserve the last successful result until a new scan succeeds", async () => {
  const { ports, onResult, onError, loadPorts } = setup();
  const failure = { ...result, error: "scan failed", scannedAt: 2000 };
  ports
    .mockResolvedValueOnce(failure)
    .mockResolvedValueOnce(result)
    .mockResolvedValueOnce(failure)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ...result, scannedAt: 3000 });
  await loadPorts();
  expect(onResult).not.toHaveBeenCalled();
  expect(onError).toHaveBeenLastCalledWith("scan failed");
  await loadPorts();
  await loadPorts(false, true);
  expect(onError).toHaveBeenLastCalledWith("scan failed");
  await loadPorts(false, true);
  expect(onError).toHaveBeenLastCalledWith("offline");
  expect(onResult.mock.calls).toEqual([[result]]);
  await loadPorts(false, true);
  expect(onResult).toHaveBeenLastCalledWith({ ...result, scannedAt: 3000 });
  expect(onError).toHaveBeenLastCalledWith(null);
});
