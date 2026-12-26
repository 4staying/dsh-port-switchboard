/** Connection RPC bridge between the browser panel and SwitchboardService. */

import type { SwitchboardService } from './service.js'
import { SwitchboardError } from './validate.js'
import { RPC_CHANNEL } from '../shared/protocol.js'

export { RPC_CHANNEL }

export type RpcResult<T = unknown> =
  | { ok: true; value: T }
  | { ok: false; error: { code: string; message: string; details: Record<string, unknown> } }

export interface RpcPeerLike {
  principal?: { kind?: string }
}

export type ConnectionRpcHandlerLike = (
  endpoint: string,
  payload: unknown,
  signal: AbortSignal,
  peer: RpcPeerLike,
) => Promise<RpcResult>

function rpcFailure(code: string, message: string, details: Record<string, unknown> = {}): RpcResult {
  let safeDetails: Record<string, unknown> = {}
  try {
    safeDetails = JSON.parse(JSON.stringify(details)) as Record<string, unknown>
  } catch {
    safeDetails = {}
  }
  return {
    ok: false,
    error: {
      code: String(code || 'port-switchboard/error'),
      message: String(message || 'Switchboard request failed.'),
      details: safeDetails,
    },
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

/**
 * Build the handler for `ctx.connection.rpc.handle('/port-switchboard', ...)`.
 * Only owner Peers are admitted, and all operations delegate to SwitchboardService.
 */
export function createRpcHandler(service: SwitchboardService): ConnectionRpcHandlerLike {
  return async (method, payload, signal, peer) => {
    if (peer?.principal?.kind !== 'owner') {
      return rpcFailure('port-switchboard/forbidden', 'Switchboard control requires an owner connection.')
    }
    try {
      signal?.throwIfAborted()
      switch (method) {
        case 'status':
          return { ok: true, value: service.getStatus({ probe: asRecord(payload).probe !== false }) }
        case 'ports':
          return { ok: true, value: await service.listPorts({ force: Boolean(asRecord(payload).force) }) }
        case 'switch':
          return { ok: true, value: await service.switchTarget(payload && typeof payload === 'object' && 'target' in payload ? asRecord(payload).target : payload) }
        case 'start':
          return { ok: true, value: await service.start() }
        case 'stop':
          return { ok: true, value: await service.stop() }
        case 'setFront':
          return { ok: true, value: await service.setFront(asRecord(payload) as { host?: string; port?: number | string }) }
        case 'setAutoStart':
          return { ok: true, value: await service.setAutoStart(Boolean(asRecord(payload).enabled)) }
        case 'savePreset':
          return { ok: true, value: await service.savePreset(asRecord(payload) as { name?: string; target?: unknown; id?: string }) }
        case 'deletePreset':
          return { ok: true, value: await service.deletePreset(String(asRecord(payload).id ?? '')) }
        case 'clearLogs':
          return { ok: true, value: service.clearLogs() }
        default:
          return rpcFailure('port-switchboard/unknown-method', `Unknown Switchboard RPC method: ${String(method)}.`)
      }
    } catch (err) {
      if (signal?.aborted) throw err
      if (err instanceof SwitchboardError) return rpcFailure(err.code, err.message, err.details)
      return rpcFailure('port-switchboard/error', err instanceof Error ? err.message : String(err))
    }
  }
}
