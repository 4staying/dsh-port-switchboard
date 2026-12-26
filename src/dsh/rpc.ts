/** Owner-only DSH Connection RPC bridge wrapping the transport-agnostic wire server handler. */

import { createWireServerHandler } from "../adapters/wire-server.ts";
import { RPC_CHANNEL, type RpcResult, type SwitchboardBackend } from "../protocol/index.ts";

export { RPC_CHANNEL };

export interface PeerLike {
  principal?: { kind?: string };
}

export type DshRpcHandler = (
  endpoint: string,
  payload: unknown,
  signal: AbortSignal,
  peer: PeerLike,
) => Promise<RpcResult>;

export function createOwnerRpcHandler(service: SwitchboardBackend): DshRpcHandler {
  const inner = createWireServerHandler(service);
  return async (method, payload, signal, peer) => {
    if (peer?.principal?.kind !== "owner") {
      return {
        ok: false,
        error: {
          code: "port-switchboard/forbidden",
          message: "Switchboard control requires an owner connection.",
          details: {},
        },
      };
    }
    return inner(method, payload, signal);
  };
}
