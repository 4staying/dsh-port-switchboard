/** Typed Client wrapper around ctx.connection.rpc.call('/port-switchboard', ...). */

import type { PortsResult, StatusSnapshot } from '../shared/protocol'
import { RPC_CHANNEL } from '../shared/protocol'
import type { ClientConnectionLike, SwitchboardApi } from './types'

export class ApiError extends Error {
  readonly code: string
  readonly details: Record<string, unknown>

  constructor(code: string, message: string, details: Record<string, unknown> = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.details = details
  }
}

export function createApi(connection: ClientConnectionLike): SwitchboardApi {
  const call = async <T>(method: string, payload: unknown = {}, signal?: AbortSignal): Promise<T> => {
    try {
      const result = await connection.rpc.call(RPC_CHANNEL, method, payload, signal)
      if (!result.ok) {
        throw new ApiError(result.error.code, result.error.message, result.error.details || {})
      }
      return result.value as T
    } catch (err) {
      if (err instanceof ApiError) throw err
      const message = err instanceof Error ? err.message : String(err)
      throw new ApiError('TRANSPORT_ERROR', message)
    }
  }

  return {
    status: (signal) => call<StatusSnapshot>('status', {}, signal),
    ports: (force = false, signal) => call<PortsResult>('ports', { force }, signal),
    switchTarget: (target, signal) => call<StatusSnapshot>('switch', { target }, signal),
    start: (signal) => call<StatusSnapshot>('start', {}, signal),
    stop: (signal) => call<StatusSnapshot>('stop', {}, signal),
    setFront: (input, signal) => call<StatusSnapshot>('setFront', input, signal),
    setAutoStart: (enabled, signal) => call<StatusSnapshot>('setAutoStart', { enabled }, signal),
    savePreset: (input, signal) => call<StatusSnapshot>('savePreset', input, signal),
    deletePreset: (id, signal) => call<StatusSnapshot>('deletePreset', { id }, signal),
    clearLogs: (signal) => call<StatusSnapshot>('clearLogs', {}, signal),
  }
}
