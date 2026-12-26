/** Agent tool exposing SwitchboardService operations with the same semantics as the UI. */

import type { StatusSnapshot } from '../shared/protocol.js'
import { TOOL_NAME } from '../shared/protocol.js'
import type { SwitchboardService } from './service.js'

const ACTIONS = ['status', 'switch', 'set_front', 'ports', 'start', 'stop'] as const

interface TextBlock {
  type: 'text'
  text: string
}

export interface ToolDefinitionLike {
  name: string
  host: string
  description: string
  parameters: Record<string, unknown>
  output: {
    schema: Record<string, unknown>
    render: (args: unknown, value: Record<string, unknown>) => TextBlock[]
  }
  isConcurrencySafe: (args: { action?: string }) => boolean
  execute: (
    args: { action?: string; target?: string; query?: string; host?: string; port?: number },
    exec?: { signal?: AbortSignal },
  ) => Promise<Record<string, unknown>>
}

function compactStatus(status: StatusSnapshot): Record<string, unknown> {
  return {
    running: status.running,
    frontDoor: status.front.endpoint,
    url: status.front.url,
    target: status.target.endpoint,
    targetHealth: status.target.health,
    autoStart: status.autoStart,
    activeConnections: status.stats.activeConnections,
    acceptedTotal: status.stats.acceptedTotal,
    failedTotal: status.stats.failedTotal,
    bytesUp: status.stats.bytesUp,
    bytesDown: status.stats.bytesDown,
    presets: status.presets.map((p) => ({ name: p.name, target: `${p.host}:${p.port}` })),
    recentTargets: status.recentTargets.map((r) => `${r.host}:${r.port}`),
    ...(status.lastError ? { lastError: { code: status.lastError.code, message: status.lastError.message } } : {}),
  }
}

/** Build the `port_switchboard` ToolDefinition (plain JSON Schema, zero runtime imports). */
export function buildSwitchboardTool(service: SwitchboardService): ToolDefinitionLike {
  return {
    name: TOOL_NAME,
    host: 'independent',
    description:
      'Inspect or control this Host\'s fixed local TCP front door from dsh-port-switchboard (default 127.0.0.1:12480). '
      + 'Bookmarks, scripts, IDE, and tunnels point at the front-door address and never need to change when the target moves. '
      + 'Use action \'switch\' to route new connections to another local port (for example \'3000\' in the morning, \'5173\' later); '
      + 'existing TCP connections keep their original target. Use \'set_front\' with \'port\' (and optional \'host\') to move the '
      + 'front-door listener itself to a new address and persist it (default is 127.0.0.1:12480); if the new port is busy, the '
      + 'previous front door stays active. Use \'ports\' to discover listening TCP ports on this machine, '
      + 'and \'start\'/\'stop\' to control the front-door listener.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [...ACTIONS],
          description: 'status: current front door, target, health and stats. switch: move target for new connections. set_front: move the front-door address itself. ports: list local TCP listeners. start/stop: control front-door listener.',
        },
        target: {
          type: 'string',
          description: 'Required for action \'switch\': a port like \'5173\' or an address like \'127.0.0.1:5173\', \'localhost:3000\', \'[::1]:8888\'.',
        },
        host: {
          type: 'string',
          description: 'Optional bind address for action \'set_front\' (defaults to the current front-door host, typically \'127.0.0.1\').',
        },
        port: {
          type: 'integer',
          description: 'Required for action \'set_front\': the new front-door TCP port (1-65535).',
        },
        query: {
          type: 'string',
          description: 'Optional case-insensitive filter for action \'ports\' matching port number, process name, or bind host.',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    isConcurrencySafe: (args) => args?.action === 'status' || args?.action === 'ports',
    async execute(args) {
      const action = args?.action
      try {
        if (action === 'status') {
          return { ok: true, ...compactStatus(service.getStatus({ probe: true })) }
        }
        if (action === 'switch') {
          if (typeof args.target !== 'string' && typeof args.target !== 'number') {
            return { ok: false, code: 'INVALID_TARGET', message: 'action "switch" requires target (for example "5173" or "127.0.0.1:5173").' }
          }
          const status = await service.switchTarget(String(args.target))
          return { ok: true, ...compactStatus(status), switched: true }
        }
        if (action === 'set_front') {
          if (typeof args.port !== 'number') {
            return { ok: false, code: 'INVALID_PORT', message: 'action "set_front" requires a numeric port (1-65535).' }
          }
          const status = await service.setFront({ port: args.port, ...(args.host ? { host: args.host } : {}) })
          return { ok: true, ...compactStatus(status), frontMoved: true }
        }
        if (action === 'ports') {
          const result = await service.listPorts({ force: true })
          const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : ''
          const matched = result.items.filter((l) =>
            !query
            || String(l.port).includes(query)
            || String(l.process).toLowerCase().includes(query)
            || String(l.host).toLowerCase().includes(query))
          return {
            ok: true,
            totalMatches: matched.length,
            truncated: matched.length > 50,
            listeners: matched.slice(0, 50).map((l) => ({
              port: l.port,
              host: l.connectHost,
              process: l.process,
              pid: l.pid,
              isTarget: l.isTarget,
              isFrontDoor: l.isFrontDoor,
              ...(l.hint ? { hint: l.hint } : {}),
            })),
          }
        }
        if (action === 'start') {
          const status = await service.start()
          return { ok: status.running, ...compactStatus(status) }
        }
        if (action === 'stop') {
          const status = await service.stop()
          return { ok: true, ...compactStatus(status) }
        }
        return { ok: false, code: 'INVALID_ACTION', message: `Unknown action ${JSON.stringify(action)}; use one of ${ACTIONS.join(', ')}.` }
      } catch (err) {
        return {
          ...compactStatus(service.getStatus({ probe: false })),
          ok: false,
          code: (err as { code?: string } | null)?.code || 'SWITCHBOARD_ERROR',
          message: err instanceof Error ? err.message : String(err),
        }
      }
    },
  }
}
