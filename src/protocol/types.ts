/** Pure transport-agnostic domain contracts for dsh-port-switchboard. */

export const PACKAGE_NAME = "dsh-port-switchboard";
export const PANEL_ID = "dsh-port-switchboard";
export const RPC_CHANNEL = "/port-switchboard";

export type HealthState = "unknown" | "reachable" | "unreachable";

export interface Endpoint {
  host: string;
  port: number;
}

export interface Preset extends Endpoint {
  id: string;
  name: string;
}

export interface RecentTarget extends Endpoint {
  usedAt: number;
}

export interface LogEntry {
  time: number;
  level: "info" | "warn" | "error" | string;
  message: string;
}

export interface SessionInfo {
  id: number;
  client: string;
  /** Local front-door port that accepted this connection. */
  listenPort: number;
  target: string;
  targetHost: string;
  targetPort: number;
  openedAt: number;
  bytesUp: number;
  bytesDown: number;
}

export interface ErrorInfo {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface StatusSnapshot {
  running: boolean;
  front: {
    host: string;
    port: number;
    configuredPort: number;
    boundHost: string | null;
    boundPort: number | null;
    endpoint: string;
    url: string;
  };
  target: {
    host: string;
    port: number;
    endpoint: string;
    health: HealthState;
    checkedAt: number;
  };
  autoStart: boolean;
  presets: Preset[];
  recentTargets: RecentTarget[];
  stats: {
    activeConnections: number;
    pendingConnections: number;
    acceptedTotal: number;
    failedTotal: number;
    bytesUp: number;
    bytesDown: number;
    startedAt: number | null;
  };
  sessions: SessionInfo[];
  lastError: ErrorInfo | null;
  warning: string | null;
  warningCode: string | null;
  startupRetrying: boolean;
  logs: LogEntry[];
  time: number;
}

export interface ListenerInfo {
  host: string;
  connectHost: string;
  port: number;
  pid: number | null;
  process: string;
  hint: string | null;
  isFrontDoor: boolean;
  isTarget: boolean;
  loopbackOnly: boolean;
}

export interface PortsResult {
  items: ListenerInfo[];
  total: number;
  truncated: boolean;
  scannedAt: number;
  source: string;
  error: string | null;
}

/** Domain backend interface implemented by `SwitchboardService` and used by the wire server adapter. */
export interface SwitchboardBackend {
  getStatus(options?: { probe?: boolean }): StatusSnapshot;
  listPorts(options?: { force?: boolean }): Promise<PortsResult>;
  switchTarget(targetInput: unknown): Promise<StatusSnapshot>;
  start(): Promise<StatusSnapshot>;
  stop(): Promise<StatusSnapshot>;
  setFront(input: { host?: string; port?: number | string }): Promise<StatusSnapshot>;
  setAutoStart(enabled: boolean): Promise<StatusSnapshot>;
  savePreset(input: { name?: string; target?: unknown; id?: string }): Promise<StatusSnapshot>;
  deletePreset(id: string): Promise<StatusSnapshot>;
  clearLogs(): StatusSnapshot;
}

/** Client-facing typed API consumed by the React panel (transport-agnostic). */
export interface SwitchboardClientApi {
  status(signal?: AbortSignal): Promise<StatusSnapshot>;
  ports(force?: boolean, signal?: AbortSignal): Promise<PortsResult>;
  switchTarget(target: string, signal?: AbortSignal): Promise<StatusSnapshot>;
  start(signal?: AbortSignal): Promise<StatusSnapshot>;
  stop(signal?: AbortSignal): Promise<StatusSnapshot>;
  setFront(
    input: { host?: string; port?: number | string },
    signal?: AbortSignal,
  ): Promise<StatusSnapshot>;
  setAutoStart(enabled: boolean, signal?: AbortSignal): Promise<StatusSnapshot>;
  savePreset(
    input: { name: string; target: string; id?: string },
    signal?: AbortSignal,
  ): Promise<StatusSnapshot>;
  deletePreset(id: string, signal?: AbortSignal): Promise<StatusSnapshot>;
  clearLogs(signal?: AbortSignal): Promise<StatusSnapshot>;
}

export type SwitchboardRpcMethod =
  | "status"
  | "ports"
  | "switch"
  | "start"
  | "stop"
  | "setFront"
  | "setAutoStart"
  | "savePreset"
  | "deletePreset"
  | "clearLogs";

export type RpcResult<T = unknown> =
  | { ok: true; value: T }
  | { ok: false; error: { code: string; message: string; details: Record<string, unknown> } };

export interface HostEnvironment {
  appName: string;
  packageName: string;
  version: string;
  hostLabel?: string;
  repositoryUrl?: string;
  supportsHostTheme: boolean;
}
