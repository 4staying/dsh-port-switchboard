import { SwitchboardError } from "../protocol/errors.ts";
/** Shared Switchboard domain service used by the Web RPC bridge and plugin lifecycle. */

import os from "node:os";
import path from "node:path";
import type {
  Endpoint,
  ErrorInfo,
  HealthState,
  ListenerInfo,
  LogEntry,
  PortsResult,
  Preset,
  RecentTarget,
  StatusSnapshot,
} from "../protocol/types.ts";
import { scanListeners, type ScannedListener } from "./discovery.ts";
import { probeTcp, SwitchboardProxy } from "./proxy.ts";
import { DEFAULT_PRESETS, StateStore } from "./store.ts";
import {
  DEFAULT_FRONT_HOST,
  DEFAULT_FRONT_PORT,
  DEFAULT_TARGET_HOST,
  DEFAULT_TARGET_PORT,
  assertNoSelfLoop,
  connectHost,
  formatEndpoint,
  normalizeHost,
  parseEndpoint,
  validatePort,
} from "../protocol/endpoints.ts";

const MAX_LOGS = 200;

export interface SwitchboardRowConfig {
  host?: string;
  listenHost?: string;
  port?: number;
  listenPort?: number;
  target?: unknown;
  targetHost?: string;
  targetPort?: number;
  autoStart?: boolean;
  statePath?: string;
  connectTimeoutMs?: number;
  [key: string]: unknown;
}

interface RowDefaults {
  front: Endpoint;
  target: Endpoint;
  autoStart: boolean;
  explicitFront: boolean;
}

/**
 * Compute default state file path, isolated per DSH profile so two profiles do not fight over one front door.
 * `process.env.DSH_PROFILE` is only injected into shell subprocesses, not the Host process itself,
 * so callers pass the authoritative profile name from `ctx.get('profileContext')?.name`.
 */
export function defaultStatePath(config: SwitchboardRowConfig = {}, profileName?: string): string {
  if (typeof config.statePath === "string" && config.statePath.trim()) {
    return path.resolve(config.statePath.trim());
  }
  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  const rawProfile = profileName || process.env.DSH_PROFILE || "default";
  const profile = rawProfile.replace(/[^A-Za-z0-9._-]/g, "_");
  return path.join(dshHome, "port-switchboard", `${profile}.json`);
}

function readRowDefaults(config: SwitchboardRowConfig): RowDefaults {
  const host =
    typeof config.host === "string"
      ? config.host
      : typeof config.listenHost === "string"
        ? config.listenHost
        : DEFAULT_FRONT_HOST;
  const portRaw = config.port !== undefined ? config.port : config.listenPort;
  const frontPort =
    portRaw === undefined ? DEFAULT_FRONT_PORT : validatePort(portRaw, { allowZero: true });
  const frontHost = normalizeHost(host);
  const explicitFront =
    portRaw !== undefined ||
    typeof config.host === "string" ||
    typeof config.listenHost === "string";

  let target: Endpoint = { host: DEFAULT_TARGET_HOST, port: DEFAULT_TARGET_PORT };
  if (config.target !== undefined) target = parseEndpoint(config.target, DEFAULT_TARGET_HOST);
  else if (config.targetPort !== undefined) {
    target = {
      host: connectHost(
        typeof config.targetHost === "string" && config.targetHost
          ? config.targetHost
          : DEFAULT_TARGET_HOST,
      ),
      port: validatePort(config.targetPort),
    };
  }
  assertNoSelfLoop(frontPort, target.port);

  return {
    front: { host: frontHost, port: frontPort },
    target,
    autoStart: config.autoStart !== undefined ? Boolean(config.autoStart) : true,
    explicitFront,
  };
}

function formatUrlHost(host: string): string {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}

function isLoopback(host: string): boolean {
  return host === "127.0.0.1" || host === "::1" || host.startsWith("127.");
}

function normalizeError(err: unknown): SwitchboardError {
  if (err instanceof SwitchboardError) return err;
  const code =
    err && typeof (err as NodeJS.ErrnoException).code === "string"
      ? (err as NodeJS.ErrnoException).code!
      : "SWITCHBOARD_ERROR";
  return new SwitchboardError(code, err instanceof Error ? err.message : String(err));
}

/**
 * The Switchboard service. Implements every user operation once so the sidebar panel,
 * Connection RPC bridge, and the agent tool all share identical behavior.
 */
import type { SwitchboardBackend } from "../protocol/types.ts";

export class SwitchboardService implements SwitchboardBackend {
  readonly config: SwitchboardRowConfig;
  readonly store: StateStore;
  readonly proxy: SwitchboardProxy;

  private rowDefaults: RowDefaults;
  private storageWarning: string | null = null;
  private lastError: ErrorInfo | null = null;
  private logs: LogEntry[] = [];
  private persisted: { autoStart: boolean; presets: Preset[]; recentTargets: RecentTarget[] };
  private listenersCache: {
    listeners: ScannedListener[];
    source: string;
    scannedAt: number;
    error: string | null;
    scanning: Promise<void> | null;
  } = { listeners: [], source: "", scannedAt: 0, error: null, scanning: null };
  private health: { state: HealthState; checkedAt: number; targetKey: string; checking: boolean } =
    { state: "unknown", checkedAt: 0, targetKey: "", checking: false };
  private closed = false;
  private startRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private startRetriesLeft = 0;
  private startupRetrying = false;
  private warningCode: string | null = null;

  constructor({
    config = {},
    statePath,
    profileName,
  }: { config?: SwitchboardRowConfig; statePath?: string; profileName?: string } = {}) {
    this.config = config || {};
    const defaults = readRowDefaults(this.config);
    this.rowDefaults = defaults;
    this.store = new StateStore(statePath || defaultStatePath(this.config, profileName));
    this.persisted = {
      autoStart: defaults.autoStart,
      presets: [],
      recentTargets: [],
    };
    this.proxy = new SwitchboardProxy({
      connectTimeoutMs:
        Number(this.config.connectTimeoutMs) > 0 ? Number(this.config.connectTimeoutMs) : 4000,
      onLog: (level, message) => this.addLog(level, message),
    });
    this.persisted.presets = DEFAULT_PRESETS.map((p) => ({ ...p }));
  }

  addLog(level: string, message: string): void {
    this.logs.push({ time: Date.now(), level, message });
    if (this.logs.length > MAX_LOGS) this.logs.splice(0, this.logs.length - MAX_LOGS);
  }

  /**
   * Load saved state and start the front door according to config.
   * A failed bind is recorded in `lastError` and surfaced in the UI — it never throws out of plugin activation.
   */
  async init(): Promise<StatusSnapshot> {
    const loaded = await this.store.load({
      front: this.rowDefaults.front,
      target: this.rowDefaults.target,
    });
    this.storageWarning = loaded.warning;
    if (loaded.warning) this.addLog("warn", loaded.warning);
    const s = loaded.state;

    this.persisted.autoStart = s.autoStart;
    this.persisted.presets = s.presets;
    this.persisted.recentTargets = s.recentTargets;

    const front = this.rowDefaults.explicitFront
      ? this.rowDefaults.front
      : s.front || this.rowDefaults.front;
    this.proxy.requestedHost = front.host;
    this.proxy.requestedPort = front.port;
    this.proxy.targetHost = s.target?.host ?? this.rowDefaults.target.host;
    this.proxy.targetPort = s.target?.port ?? this.rowDefaults.target.port;
    assertNoSelfLoop(this.proxy.requestedPort, this.proxy.targetPort);

    if (s.autoStart) {
      await this.startWithRetry(true);
    } else {
      this.addLog("info", "Auto-start is off; front door is currently stopped.");
    }
    this.triggerHealthProbe(true);
    return this.getStatus({ probe: false });
  }

  private persistSnapshot(): Promise<boolean> {
    const target = { host: this.proxy.targetHost, port: this.proxy.targetPort };
    const front = { host: this.proxy.requestedHost, port: this.proxy.requestedPort };
    return this.store
      .save({
        version: 1,
        front,
        target,
        autoStart: this.persisted.autoStart,
        presets: this.persisted.presets,
        recentTargets: this.persisted.recentTargets,
      })
      .then(() => {
        // A successful write also clears any earlier load/quarantine or persist warning.
        this.storageWarning = null;
        this.warningCode = null;
        return true;
      })
      .catch((err: unknown) => {
        this.warningCode = "PERSIST_FAILED";
        this.storageWarning = `Could not save state to ${this.store.filePath}: ${err instanceof Error ? err.message : String(err)}.`;
        this.addLog("warn", this.storageWarning);
        return false;
      });
  }

  /** Trigger a background TCP reachability probe of the current target if stale (never blocks status calls). */
  triggerHealthProbe(force = false): void {
    const host = this.proxy.targetHost;
    const port = this.proxy.targetPort;
    const key = `${host}:${port}`;
    const now = Date.now();
    if (this.health.checking) return;
    if (!force && this.health.targetKey === key && now - this.health.checkedAt < 3000) return;
    if (this.health.targetKey !== key) {
      this.health = { state: "unknown", checkedAt: 0, targetKey: key, checking: true };
    } else {
      this.health.checking = true;
    }
    void probeTcp(host, port, 800)
      .then((ok) => {
        if (this.closed) return;
        if (`${this.proxy.targetHost}:${this.proxy.targetPort}` !== key) return;
        this.health = {
          state: ok ? "reachable" : "unreachable",
          checkedAt: Date.now(),
          targetKey: key,
          checking: false,
        };
      })
      .catch(() => {
        this.health.checking = false;
      });
  }

  /** Full JSON status shared by UI polling and agent `status` action. */
  getStatus(options: { probe?: boolean } = {}): StatusSnapshot {
    const { probe = true } = options;
    if (probe) this.triggerHealthProbe(false);
    const snap = this.proxy.snapshot();
    const healthFresh = this.health.targetKey === `${snap.targetHost}:${snap.targetPort}`;
    return {
      running: snap.running,
      front: {
        host: snap.requestedHost,
        port: snap.listenPort,
        configuredPort: snap.requestedPort,
        boundHost: snap.listenHost,
        boundPort: snap.boundPort,
        endpoint: snap.listenEndpoint,
        url: `http://${formatUrlHost(snap.listenHost)}:${snap.listenPort}/`,
      },
      target: {
        host: snap.targetHost,
        port: snap.targetPort,
        endpoint: snap.targetEndpoint,
        health: healthFresh ? this.health.state : "unknown",
        checkedAt: healthFresh ? this.health.checkedAt : 0,
      },
      autoStart: this.persisted.autoStart,
      presets: this.persisted.presets.map((p) => ({ ...p })),
      recentTargets: this.persisted.recentTargets.map((r) => ({ ...r })),
      stats: {
        activeConnections: snap.activeConnections,
        pendingConnections: snap.pendingConnections,
        acceptedTotal: snap.acceptedTotal,
        failedTotal: snap.failedTotal,
        bytesUp: snap.bytesUp,
        bytesDown: snap.bytesDown,
        startedAt: snap.startedAt,
      },
      sessions: snap.sessions,
      lastError: this.lastError ? { ...this.lastError } : null,
      warning: this.storageWarning,
      warningCode: this.warningCode,
      startupRetrying: this.startupRetrying,
      logs: this.logs.slice(-60),
      time: Date.now(),
    };
  }

  /** Switch target for new connections and persist. */
  async switchTarget(targetInput: unknown): Promise<StatusSnapshot> {
    const next = parseEndpoint(targetInput);
    assertNoSelfLoop(this.proxy.requestedPort, next.port);
    assertNoSelfLoop(this.proxy.boundPort, next.port);
    const prev = `${this.proxy.targetHost}:${this.proxy.targetPort}`;
    this.proxy.setTarget(next.host, next.port);
    // Listener bind errors belong to listener lifecycle; switching target must not erase them.

    const now = Date.now();
    this.persisted.recentTargets = [
      { host: next.host, port: next.port, usedAt: now },
      ...this.persisted.recentTargets.filter(
        (r) => !(r.host === next.host && r.port === next.port),
      ),
    ].slice(0, 8);

    if (prev !== `${next.host}:${next.port}`) {
      await this.persistSnapshot();
    }
    this.health = {
      state: "unknown",
      checkedAt: 0,
      targetKey: `${next.host}:${next.port}`,
      checking: false,
    };
    this.triggerHealthProbe(true);
    return this.getStatus({ probe: false });
  }

  async start(): Promise<StatusSnapshot> {
    return this.startWithRetry(true);
  }

  /**
   * Start the front door; when another (previous) instance is still releasing the port during
   * profile recomposition / HMR (EADDRINUSE), retry in the background for a bounded window instead
   * of staying permanently stopped after the old listener closes.
   */
  private async startWithRetry(allowAutoRetry: boolean): Promise<StatusSnapshot> {
    this.clearStartRetry();
    try {
      await this.proxy.start();
      this.lastError = null;
    } catch (err) {
      const e = normalizeError(err);
      this.lastError = { code: e.code, message: e.message, details: e.details };
      this.addLog("error", `Front door start failed: ${e.message}`);
      if (allowAutoRetry && e.code === "EADDRINUSE") {
        this.scheduleStartRetry();
      }
    }
    return this.getStatus({ probe: false });
  }

  private scheduleStartRetry(): void {
    if (this.closed) return;
    if (this.startRetriesLeft <= 0) {
      this.startRetriesLeft = 20; // ~12 seconds total budget
      this.startupRetrying = true;
    }
    if (this.startRetryTimer) return;
    this.startRetryTimer = setTimeout(() => {
      this.startRetryTimer = null;
      if (this.closed) return;
      if (this.proxy.running) {
        this.startupRetrying = false;
        this.startRetriesLeft = 0;
        this.lastError = null;
        return;
      }
      this.startRetriesLeft -= 1;
      this.proxy
        .start()
        .then(() => {
          if (this.closed) return;
          this.lastError = null;
          this.startRetriesLeft = 0;
          this.startupRetrying = false;
          this.addLog(
            "info",
            `Front door recovered automatically on ${this.proxy.snapshot().listenEndpoint}.`,
          );
        })
        .catch((err: unknown) => {
          if (this.closed) return;
          const e = normalizeError(err);
          this.lastError = { code: e.code, message: e.message, details: e.details };
          if (e.code === "EADDRINUSE" && this.startRetriesLeft > 0) {
            this.scheduleStartRetry();
          } else {
            this.startupRetrying = false;
            this.addLog(
              "warn",
              `Front door auto-retry stopped after repeated bind failures on ${this.proxy.requestedPort}.`,
            );
          }
        });
    }, 600);
    this.startRetryTimer.unref?.();
  }

  private clearStartRetry(): void {
    if (this.startRetryTimer) {
      clearTimeout(this.startRetryTimer);
      this.startRetryTimer = null;
    }
    this.startRetriesLeft = 0;
    this.startupRetrying = false;
  }

  async stop(): Promise<StatusSnapshot> {
    this.clearStartRetry();
    await this.proxy.stop();
    this.lastError = null;
    return this.getStatus({ probe: false });
  }

  /** Move or save the front door host/port. On bind failure, old front door keeps running. */
  async setFront(input: { host?: string; port?: number | string }): Promise<StatusSnapshot> {
    const host = normalizeHost(input?.host || this.proxy.requestedHost);
    const port = input?.port === undefined ? this.proxy.requestedPort : validatePort(input.port);
    assertNoSelfLoop(port, this.proxy.targetPort);
    await this.proxy.setFront({ host, port });
    this.clearStartRetry();
    if (this.proxy.running) this.lastError = null;
    await this.persistSnapshot();
    return this.getStatus({ probe: false });
  }

  async setAutoStart(enabled: boolean): Promise<StatusSnapshot> {
    this.persisted.autoStart = Boolean(enabled);
    if (!enabled) this.clearStartRetry();
    await this.persistSnapshot();
    return this.getStatus({ probe: false });
  }

  async savePreset(input: {
    name?: string;
    target?: unknown;
    id?: string;
  }): Promise<StatusSnapshot> {
    const name = String(input?.name ?? "")
      .trim()
      .slice(0, 40);
    if (!name) throw new SwitchboardError("INVALID_PRESET_NAME", "Preset name cannot be empty.");
    const ep = parseEndpoint(input?.target);
    assertNoSelfLoop(this.proxy.requestedPort, ep.port);
    const existingIdx = this.persisted.presets.findIndex(
      (p) => (input.id ? p.id === input.id : false) || (p.host === ep.host && p.port === ep.port),
    );
    const id =
      existingIdx >= 0
        ? this.persisted.presets[existingIdx].id
        : `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const entry: Preset = { id, name, host: ep.host, port: ep.port };
    if (existingIdx >= 0) {
      this.persisted.presets.splice(existingIdx, 1, entry);
    } else {
      if (this.persisted.presets.length >= 32) {
        throw new SwitchboardError(
          "TOO_MANY_PRESETS",
          "Preset limit reached (32). Remove one before adding another.",
        );
      }
      this.persisted.presets.push(entry);
    }
    await this.persistSnapshot();
    return this.getStatus({ probe: false });
  }

  async deletePreset(id: string): Promise<StatusSnapshot> {
    this.persisted.presets = this.persisted.presets.filter((p) => p.id !== id);
    await this.persistSnapshot();
    return this.getStatus({ probe: false });
  }

  /** Scan local TCP listeners (cached for 1.2s unless forced; concurrent callers share one scan). */
  async listPorts(options: { force?: boolean } = {}): Promise<PortsResult> {
    const force = Boolean(options?.force);
    const now = Date.now();
    if (
      !force &&
      this.listenersCache.scannedAt &&
      now - this.listenersCache.scannedAt < 1200 &&
      !this.listenersCache.scanning
    ) {
      return this._portsResponse();
    }
    if (this.listenersCache.scanning) {
      await this.listenersCache.scanning;
      return this._portsResponse();
    }
    this.listenersCache.scanning = scanListeners()
      .then((result) => {
        this.listenersCache.listeners = result.listeners;
        this.listenersCache.source = result.source;
        this.listenersCache.scannedAt = Date.now();
        this.listenersCache.error = result.error;
      })
      .finally(() => {
        this.listenersCache.scanning = null;
      });
    await this.listenersCache.scanning;
    return this._portsResponse();
  }

  private _portsResponse(): PortsResult {
    const frontPort = this.proxy.boundPort ?? this.proxy.requestedPort;
    const targetPort = this.proxy.targetPort;
    const targetHost = this.proxy.targetHost;
    const localTarget =
      targetHost === "127.0.0.1" || targetHost === "localhost" || targetHost === "::1";
    const items: ListenerInfo[] = this.listenersCache.listeners.slice(0, 300).map((l) => ({
      host: l.host,
      connectHost: l.connectHost,
      port: l.port,
      pid: l.pid,
      process: l.process,
      hint: l.hint,
      isFrontDoor: l.port === frontPort,
      isTarget: l.port === targetPort && (localTarget || l.connectHost === targetHost),
      loopbackOnly: isLoopback(l.host),
    }));
    return {
      items,
      total: this.listenersCache.listeners.length,
      truncated: this.listenersCache.listeners.length > items.length,
      scannedAt: this.listenersCache.scannedAt,
      source: this.listenersCache.source,
      error: this.listenersCache.error || null,
    };
  }

  clearLogs(): StatusSnapshot {
    this.logs = [];
    return this.getStatus({ probe: false });
  }

  /** Close all sockets and stop background activity. */
  async dispose(): Promise<void> {
    this.closed = true;
    this.clearStartRetry();
    await this.proxy.dispose();
  }
}
