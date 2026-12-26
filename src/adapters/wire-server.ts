/** Server-side wire adapter: maps SwitchboardRpcMethod names and JSON payloads onto a SwitchboardBackend. */

import type {
  PortsResult,
  RpcResult,
  StatusSnapshot,
  SwitchboardBackend,
} from "../protocol/types.ts";
import { SwitchboardError } from "../protocol/errors.ts";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function failure(code: string, message: string, details: Record<string, unknown> = {}): RpcResult {
  let safeDetails: Record<string, unknown> = {};
  try {
    safeDetails = JSON.parse(JSON.stringify(details)) as Record<string, unknown>;
  } catch {
    safeDetails = {};
  }
  return {
    ok: false,
    error: {
      code: String(code || "port-switchboard/error"),
      message: String(message || "Switchboard request failed."),
      details: safeDetails,
    },
  };
}

export type WireServerHandler = (
  method: string,
  payload: unknown,
  signal?: AbortSignal,
) => Promise<RpcResult>;

export function createWireServerHandler(service: SwitchboardBackend): WireServerHandler {
  return async (method, payload, signal) => {
    try {
      signal?.throwIfAborted();
      switch (method) {
        case "status":
          return {
            ok: true,
            value: service.getStatus({ probe: asRecord(payload).probe !== false }),
          };
        case "ports":
          return {
            ok: true,
            value: await service.listPorts({ force: Boolean(asRecord(payload).force) }),
          } as RpcResult<PortsResult>;
        case "switch": {
          const target =
            payload && typeof payload === "object" && "target" in payload
              ? asRecord(payload).target
              : payload;
          return {
            ok: true,
            value: await service.switchTarget(target),
          } as RpcResult<StatusSnapshot>;
        }
        case "start":
          return { ok: true, value: await service.start() };
        case "stop":
          return { ok: true, value: await service.stop() };
        case "setFront":
          return {
            ok: true,
            value: await service.setFront(
              asRecord(payload) as { host?: string; port?: number | string },
            ),
          };
        case "setAutoStart": {
          const { enabled } = asRecord(payload);
          if (typeof enabled !== "boolean") {
            return failure("INVALID_AUTO_START", "Auto-start must be a boolean.");
          }
          return {
            ok: true,
            value: await service.setAutoStart(enabled),
          };
        }
        case "savePreset":
          return {
            ok: true,
            value: await service.savePreset(
              asRecord(payload) as { name?: string; target?: unknown; id?: string },
            ),
          };
        case "deletePreset":
          return {
            ok: true,
            value: await service.deletePreset(String(asRecord(payload).id ?? "")),
          };
        case "clearLogs":
          return { ok: true, value: service.clearLogs() };
        default:
          return failure(
            "port-switchboard/unknown-method",
            `Unknown Switchboard RPC method: ${String(method)}.`,
          );
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      if (err instanceof SwitchboardError) return failure(err.code, err.message, err.details);
      return failure("port-switchboard/error", err instanceof Error ? err.message : String(err));
    }
  };
}
