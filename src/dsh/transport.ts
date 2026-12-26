/** Adapts DSH's Connection RPC client (`ctx.connection.rpc.call`) to SwitchboardTransport. */

import { createWireClient } from "../adapters/wire-client.ts";
import type { SwitchboardTransport } from "../adapters/transport.ts";
import { RPC_CHANNEL, SwitchboardError } from "../protocol/index.ts";
import type { SwitchboardRpcMethod } from "../protocol/types.ts";

/** Release the panel even if a disconnected host never settles its RPC promise. */
function awaitRpc<T>(response: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return response;
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    if (signal.aborted) onAbort();
    else signal.addEventListener("abort", onAbort, { once: true });
    Promise.resolve(response)
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export function createDshTransport(readConnection: () => any): SwitchboardTransport {
  return {
    async call<T>(
      method: SwitchboardRpcMethod,
      payload?: unknown,
      signal?: AbortSignal,
    ): Promise<T> {
      const connection = readConnection();
      if (!connection?.rpc?.call) {
        throw new SwitchboardError("TRANSPORT_ERROR", "Connection RPC service is unavailable.");
      }
      let result: any;
      try {
        signal?.throwIfAborted();
        result = await awaitRpc(
          connection.rpc.call(RPC_CHANNEL, method, payload ?? {}, signal),
          signal,
        );
      } catch (err) {
        if (signal?.aborted) throw signal.reason;
        throw new SwitchboardError(
          "TRANSPORT_ERROR",
          err instanceof Error ? err.message : String(err),
        );
      }
      if (
        !result ||
        typeof result.ok !== "boolean" ||
        (result.ok && (!result.value || typeof result.value !== "object"))
      ) {
        throw new SwitchboardError("TRANSPORT_ERROR", "Malformed RPC response envelope.");
      }
      if (!result.ok) {
        const err = result.error || {};
        throw new SwitchboardError(
          String(err.code || "port-switchboard/error"),
          String(err.message || "Switchboard request failed."),
          (err.details && typeof err.details === "object" ? err.details : {}) as Record<
            string,
            unknown
          >,
        );
      }
      return result.value as T;
    },
  };
}

export function createDshClient(readConnection: () => any) {
  return createWireClient(createDshTransport(readConnection));
}
