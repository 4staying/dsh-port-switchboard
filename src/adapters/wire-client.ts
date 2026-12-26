/** Client-side wire adapter: turns a generic SwitchboardTransport into the typed SwitchboardClientApi. */

import type { PortsResult, StatusSnapshot, SwitchboardClientApi } from "../protocol/types.ts";
import type { SwitchboardTransport } from "./transport.ts";

export function createWireClient(transport: SwitchboardTransport): SwitchboardClientApi {
  return {
    status: (signal) => transport.call<StatusSnapshot>("status", {}, signal),
    ports: (force = false, signal) => transport.call<PortsResult>("ports", { force }, signal),
    switchTarget: (target, signal) => transport.call<StatusSnapshot>("switch", { target }, signal),
    start: (signal) => transport.call<StatusSnapshot>("start", {}, signal),
    stop: (signal) => transport.call<StatusSnapshot>("stop", {}, signal),
    setFront: (input, signal) => transport.call<StatusSnapshot>("setFront", input, signal),
    setAutoStart: (enabled, signal) =>
      transport.call<StatusSnapshot>("setAutoStart", { enabled }, signal),
    savePreset: (input, signal) => transport.call<StatusSnapshot>("savePreset", input, signal),
    deletePreset: (id, signal) => transport.call<StatusSnapshot>("deletePreset", { id }, signal),
    clearLogs: (signal) => transport.call<StatusSnapshot>("clearLogs", {}, signal),
  };
}
