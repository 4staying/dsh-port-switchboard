/** Pure transport-agnostic domain contracts for dsh-port-switchboard. */

export const PACKAGE_NAME = "dsh-port-switchboard";
export const PANEL_ID = "dsh-port-switchboard";
export const RPC_CHANNEL = "/port-switchboard";
export const MAX_TRACKED_SESSIONS_SNAPSHOT = 500;
/** Fixed traffic history cadence and ring capacity shared by host and client (2s * 120 = 4 min). */
export const TRAFFIC_SAMPLE_INTERVAL_MS = 2000;
export const TRAFFIC_HISTORY_CAPACITY = 120;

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
  /** Friendly local client process/app name when the OS owner could be resolved. */
  clientProcess?: string | null;
  /** PID of the local client process, when known. */
  clientPid?: number | null;
  /** Actual destination IP on the accepted socket, including for wildcard listeners. */
  listenHost?: string;
  /** Local front-door port that accepted this connection. */
  listenPort: number;
  target: string;
  targetHost: string;
  targetPort: number;
  openedAt: number;
  bytesUp: number;
  bytesDown: number;
}

/** One bounded traffic-rate sample. Rates are bytes per second averaged over the interval ending at time. */
export interface TrafficSample {
  time: number;
  up: number;
  down: number;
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
  /** Bounded chronological ring of recent traffic rates (bytes/sec). Omitted by older hosts. */
  traffic?: TrafficSample[];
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
