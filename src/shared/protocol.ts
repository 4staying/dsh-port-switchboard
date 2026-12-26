/**
 * Shared protocol contracts between the Switchboard Host service and its Web Client panel.
 * Pure TypeScript types and string constants — safe to bundle into both halves.
 */

export const PACKAGE_NAME = 'dsh-port-switchboard'
export const PANEL_ID = 'dsh-port-switchboard'
export const RPC_CHANNEL = '/port-switchboard'
export const LOCALE_NS = 'portSwitchboard'
export const TOOL_NAME = 'port_switchboard'

export type HealthState = 'unknown' | 'reachable' | 'unreachable'

export interface Endpoint {
  host: string
  port: number
}

export interface Preset extends Endpoint {
  id: string
  name: string
}

export interface RecentTarget extends Endpoint {
  usedAt: number
}

export interface LogEntry {
  time: number
  level: 'info' | 'warn' | 'error' | string
  message: string
}

export interface SessionInfo {
  id: number
  client: string
  /** Local front-door port that accepted this connection (distinguishes sessions from before a front move). */
  listenPort: number
  target: string
  targetHost: string
  targetPort: number
  openedAt: number
  bytesUp: number
  bytesDown: number
}

export interface ErrorInfo {
  code: string
  message: string
  details?: Record<string, unknown>
}

export interface StatusSnapshot {
  running: boolean
  front: {
    host: string
    /** Effective front-door port currently bound, or configured port when stopped. */
    port: number
    /** Configured front-door port (used when starting). */
    configuredPort: number
    boundHost: string | null
    boundPort: number | null
    endpoint: string
    url: string
  }
  target: {
    host: string
    port: number
    endpoint: string
    health: HealthState
    checkedAt: number
  }
  autoStart: boolean
  presets: Preset[]
  recentTargets: RecentTarget[]
  stats: {
    activeConnections: number
    pendingConnections: number
    acceptedTotal: number
    failedTotal: number
    bytesUp: number
    bytesDown: number
    startedAt: number | null
  }
  sessions: SessionInfo[]
  lastError: ErrorInfo | null
  warning: string | null
  /** Set when a state write failed (`PERSIST_FAILED`) so the UI never claims "saved" falsely. */
  warningCode: string | null
  /** True while background bind retries are still in progress after EADDRINUSE. */
  startupRetrying: boolean
  logs: LogEntry[]
  time: number
}

export interface ListenerInfo {
  host: string
  connectHost: string
  port: number
  pid: number | null
  process: string
  hint: string | null
  isFrontDoor: boolean
  isTarget: boolean
  loopbackOnly: boolean
}

export interface PortsResult {
  items: ListenerInfo[]
  total: number
  truncated: boolean
  scannedAt: number
  source: string
  error: string | null
}

/** RPC endpoint names carried over `ctx.connection.rpc` on channel `/port-switchboard`. */
export type SwitchboardRpcMethod =
  | 'status'
  | 'ports'
  | 'switch'
  | 'start'
  | 'stop'
  | 'setFront'
  | 'setAutoStart'
  | 'savePreset'
  | 'deletePreset'
  | 'clearLogs'
