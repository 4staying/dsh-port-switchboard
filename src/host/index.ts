/**
 * Host half of dsh-port-switchboard (TypeScript source).
 * Starts the fixed local TCP front door (default 127.0.0.1:12480), exposes owner-only
 * RPC on `/port-switchboard` for the sidebar panel, and registers `port_switchboard` for agents.
 */

import { SwitchboardService, type SwitchboardRowConfig } from './service.js'
import { createRpcHandler } from './rpc.js'
import { buildSwitchboardTool } from './tool.js'
import { RPC_CHANNEL } from '../shared/protocol.js'

export { SwitchboardService } from './service.js'
export { SwitchboardProxy } from './proxy.js'
export { RPC_CHANNEL } from '../shared/protocol.js'

/** Minimal structural Cordis context face used here (no runtime import of DSH packages). */
export interface HostContextLike {
  effect(callback: () => unknown, label?: string): unknown
  provide(name: string, value: unknown): () => void
  get(name: string): unknown
  inject(services: string[], callback: (scope: Record<string, any>) => void): unknown
  logger?: { warn?: (...args: unknown[]) => void; info?: (...args: unknown[]) => void; error?: (...args: unknown[]) => void }
}

export async function apply(ctx: HostContextLike, config: SwitchboardRowConfig = {}): Promise<void> {
  const rowConfig = config && typeof config === 'object' ? config : {}
  const profileCtx = ctx.get('profileContext') as { name?: unknown } | undefined
  const profileName = typeof profileCtx?.name === 'string' && profileCtx.name ? profileCtx.name : undefined
  const service = new SwitchboardService({ config: rowConfig, ...(profileName ? { profileName } : {}) })

  // Register cleanup before init so a partially initialized listener still closes on unload.
  ctx.effect(() => async () => {
    await service.dispose()
  }, 'dsh-port-switchboard: tcp proxy lifecycle')

  ctx.effect(() => ctx.provide('portSwitchboard', service), 'dsh-port-switchboard: service')

  try {
    await service.init()
  } catch (err) {
    ctx.logger?.warn?.(`dsh-port-switchboard: initialization warning: ${err instanceof Error ? err.message : String(err)}`)
  }

  // Owner-only unary RPC channel for the Web UI; bound to an injected child context so unload removes it.
  ctx.inject(['connection', 'webServer'], (scope) => {
    scope.connection.rpc.handle(RPC_CHANNEL, createRpcHandler(service))
  })

  // Agent tool sharing the exact same service methods as the UI.
  ctx.inject(['tools'], (scope) => {
    scope.tools.register(buildSwitchboardTool(service))
  })
}
