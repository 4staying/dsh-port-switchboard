import type { SwitchboardRpcMethod } from "../protocol/types.ts";

/** Generic typed unary transport used by the client wire adapter. */
export interface SwitchboardTransport {
  call<T>(method: SwitchboardRpcMethod, payload?: unknown, signal?: AbortSignal): Promise<T>;
}
