/** Shared Switchboard domain service used by the Web RPC bridge and plugin lifecycle. */

import os from "node:os";
import path from "node:path";
import { SwitchboardError, toSwitchboardError } from "../protocol/errors.ts";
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
  SwitchboardBackend,
} from "../protocol/types.ts";
import { TRAFFIC_SAMPLE_INTERVAL_MS } from "../protocol/types.ts";
import { scanListeners, type ScanResult } from "./discovery.ts";
import {
  ClientProcessResolver,
  clientLookupKey,
  parseAddressPort,
  type ClientLookupTarget,
} from "./client-process.ts";
import { probeTcp, SwitchboardProxy } from "./proxy.ts";
import { DEFAULT_PRESETS, StateStore } from "./store.ts";
import { TrafficHistory } from "./traffic-history.ts";
import {
  DEFAULT_FRONT_HOST,
  DEFAULT_FRONT_PORT,
  DEFAULT_TARGET_HOST,
  DEFAULT_TARGET_PORT,
  assertNoSelfLoop,
  connectHost,
  formatEndpoint,
  frontBrowserUrl,
  isLoopbackHost,
  normalizeHost,
  parseEndpoint,
  sameEndpoint,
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

  return {
    front: { host: frontHost, port: frontPort },
    target,
    autoStart: config.autoStart !== undefined ? Boolean(config.autoStart) : true,
    explicitFront,
  };
}

/** Shared by the sidebar RPC bridge and the plugin lifecycle. */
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
    front: string;
    result: Promise<ScanResult>;
    completedAt: number | null;
  } | null = null;
  private health: { state: HealthState; checkedAt: number; targetKey: string } = {
    state: "unknown",
    checkedAt: 0,
    targetKey: "",
  };
  private closed = false;
  private startRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private trafficTimer: ReturnType<typeof setInterval> | null = null;
  private readonly trafficHistory = new TrafficHistory();
  private readonly clientResolver: ClientProcessResolver;
  private startGeneration = 0;
  private probeController: AbortController | null = null;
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
      presets: DEFAULT_PRESETS.map((p) => ({ ...p })),
      recentTargets: [],
    };
    this.proxy = new SwitchboardProxy({
      connectTimeoutMs: Number(this.config.connectTimeoutMs),
      onLog: (level, message) => this.addLog(level, message),
    });
    this.clientResolver = new ClientProcessResolver();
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
    this.ensureTrafficSampling();
    const generation = this.startGeneration;
    const loaded = await this.store.load(this.rowDefaults);
    if (this.closed) return this.getStatus({ probe: false });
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

    if (s.autoStart && generation === this.startGeneration) {
      await this.start();
    } else if (!s.autoStart) {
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
    if (this.closed || this.proxy.requestedPort === port) return;
    const key = formatEndpoint(host, port);
    if (this.health.targetKey === key) {
      if (this.probeController || (!force && Date.now() - this.health.checkedAt < 3000)) return;
    } else {
      this.probeController?.abort();
      this.health = { state: "unknown", checkedAt: 0, targetKey: key };
    }
    const controller = new AbortController();
    this.probeController = controller;
    void probeTcp(host, port, 800, controller.signal).then((ok) => {
      if (controller.signal.aborted) return;
      this.probeController = null;
      this.health = {
        state: ok ? "reachable" : "unreachable",
        checkedAt: Date.now(),
        targetKey: key,
      };
    });
  }

  /** Full JSON status for the panel. */
  getStatus(options: { probe?: boolean } = {}): StatusSnapshot {
    this.ensureTrafficSampling();
    const { probe = true } = options;
    if (probe) this.triggerHealthProbe(false);
    const snap = this.proxy.snapshot();
    const lookupTargets: ClientLookupTarget[] = [];
    for (const session of snap.sessions) {
      const peer = parseAddressPort(session.client);
      if (!peer || !session.listenPort) continue;
      const key = clientLookupKey(peer.host, peer.port, session.listenPort, session.listenHost);
      const hit = this.clientResolver.peek(key);
      session.clientProcess = hit?.process ?? null;
      session.clientPid = hit?.pid ?? null;
      lookupTargets.push({
        key,
        host: peer.host,
        port: peer.port,
        remoteHost: session.listenHost,
        remotePort: session.listenPort,
      });
    }
    if (lookupTargets.length > 0) this.clientResolver.kick(lookupTargets);
    const healthFresh = this.health.targetKey === snap.targetEndpoint;
    return {
      running: snap.running,
      front: {
        host: snap.requestedHost,
        port: snap.listenPort,
        configuredPort: snap.requestedPort,
        boundHost: snap.boundHost,
        boundPort: snap.boundPort,
        endpoint: snap.listenEndpoint,
        url: frontBrowserUrl(snap.listenHost, snap.listenPort),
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
      traffic: this.trafficHistory.snapshot(),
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
    this.proxy.setTarget(next.host, next.port);
    // A corrected target resolves a configuration loop, but not a listener bind failure.
    if (this.lastError?.code === "SELF_LOOP") this.lastError = null;

    const now = Date.now();
    this.persisted.recentTargets = [
      { host: next.host, port: next.port, usedAt: now },
      ...this.persisted.recentTargets.filter(
        (r) => !(r.host === next.host && r.port === next.port),
      ),
    ].slice(0, 8);

    this.triggerHealthProbe(true);
    // Even a repeated selection updates recents and can retry a failed write.
    await this.persistSnapshot();
    return this.getStatus({ probe: false });
  }

  async start(): Promise<StatusSnapshot> {
    this.clearStartRetry();
    await this.tryStart(this.startGeneration, 20);
    return this.getStatus({ probe: false });
  }

  /** Retry transient port conflicts during profile reload for at most 20 more attempts. */
  private async tryStart(generation: number, retriesLeft: number): Promise<void> {
    if (this.closed || generation !== this.startGeneration) return;
    try {
      const snap = await this.proxy.start();
      if (generation !== this.startGeneration) return;
      if (this.startupRetrying) {
        this.addLog("info", `Front door recovered automatically on ${snap.listenEndpoint}.`);
      }
      this.lastError = null;
      this.startupRetrying = false;
    } catch (err) {
      // A stop, address change or unload can arrive while listen() is pending.
      if (generation !== this.startGeneration) return;
      const e = toSwitchboardError(err);
      this.lastError = { code: e.code, message: e.message, details: e.details };
      if (!this.startupRetrying) this.addLog("error", `Front door start failed: ${e.message}`);
      if (e.code === "EADDRINUSE" && retriesLeft > 0) {
        this.startupRetrying = true;
        this.startRetryTimer = setTimeout(() => {
          this.startRetryTimer = null;
          void this.tryStart(generation, retriesLeft - 1);
        }, 600);
        this.startRetryTimer.unref?.();
      } else if (this.startupRetrying) {
        this.startupRetrying = false;
        this.addLog("warn", `Front door auto-retry stopped: ${e.message}`);
      }
    }
  }

  private clearStartRetry(): void {
    this.startGeneration++;
    if (this.startRetryTimer) clearTimeout(this.startRetryTimer);
    this.startRetryTimer = null;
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
    const host = normalizeHost(input?.host ?? this.proxy.requestedHost);
    const port = input?.port === undefined ? this.proxy.requestedPort : validatePort(input.port);
    assertNoSelfLoop(port, this.proxy.targetPort);
    await this.proxy.setFront({ host, port });
    this.clearStartRetry();
    this.lastError = null;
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
    assertNoSelfLoop(this.proxy.boundPort, ep.port);
    const requestedId = typeof input.id === "string" ? input.id.trim().slice(0, 64) : "";
    const byId = this.persisted.presets.findIndex((p) => p.id === requestedId);
    const byTarget = this.persisted.presets.findIndex(
      (p) => p.host === ep.host && p.port === ep.port,
    );
    if (byId >= 0 && byTarget >= 0 && byId !== byTarget) {
      throw new SwitchboardError("PRESET_CONFLICT", "Another preset already uses this target.");
    }
    const existingIdx = byId >= 0 ? byId : byTarget;
    const id =
      existingIdx >= 0
        ? this.persisted.presets[existingIdx].id
        : requestedId ||
          `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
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
    const front =
      this.proxy.boundHost && this.proxy.boundPort
        ? formatEndpoint(this.proxy.boundHost, this.proxy.boundPort)
        : "";
    let cache = this.listenersCache;
    // Never reuse a scan taken before a bind, move or stop, even if still in flight.
    if (
      !cache ||
      cache.front !== front ||
      (cache.completedAt !== null && (options.force || Date.now() - cache.completedAt >= 1200))
    ) {
      cache = { front, result: scanListeners(), completedAt: null };
      this.listenersCache = cache;
    }
    let scan: ScanResult;
    try {
      scan = await cache.result;
      cache.completedAt ??= scan.scannedAt;
    } catch (err) {
      if (this.listenersCache === cache) this.listenersCache = null;
      throw err;
    }
    const frontPort = this.proxy.boundPort ?? this.proxy.requestedPort;
    const target = { host: this.proxy.targetHost, port: this.proxy.targetPort };
    const frontBoundHost = this.proxy.boundHost ?? this.proxy.requestedHost;
    const items: ListenerInfo[] = scan.listeners.slice(0, 300).map((l) => {
      let isFrontDoor = false;
      if (this.proxy.running && this.proxy.boundPort !== null && l.port === frontPort) {
        if (l.host === "0.0.0.0" || l.host === "::" || l.host === "*") {
          isFrontDoor = true;
        } else {
          try {
            isFrontDoor = sameEndpoint(
              { host: l.connectHost, port: l.port },
              { host: connectHost(frontBoundHost), port: frontPort },
            );
          } catch {
            isFrontDoor = false;
          }
        }
      }
      return {
        host: l.host,
        connectHost: l.connectHost,
        port: l.port,
        pid: l.pid,
        process: l.process,
        hint: l.hint,
        isFrontDoor,
        isTarget: sameEndpoint({ host: l.connectHost, port: l.port }, target),
        loopbackOnly: isLoopbackHost(l.host),
      };
    });
    return {
      items,
      total: scan.listeners.length,
      truncated: scan.listeners.length > items.length,
      scannedAt: scan.scannedAt,
      source: scan.source,
      error: scan.error,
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
    this.probeController?.abort();
    if (this.trafficTimer) {
      clearInterval(this.trafficTimer);
      this.trafficTimer = null;
    }
    await Promise.all([this.proxy.dispose(), this.clientResolver.dispose()]);
    await this.store.flush();
  }

  /** Start the fixed 2s ring-buffer sampler once; unref'd and never persisted. */
  private ensureTrafficSampling(): void {
    if (this.closed || this.trafficTimer) return;
    const counters = this.proxy.counters();
    this.trafficHistory.seed(Date.now(), counters.bytesUp, counters.bytesDown);
    const timer = setInterval(() => {
      if (this.closed) return;
      const c = this.proxy.counters();
      this.trafficHistory.sample(Date.now(), c.bytesUp, c.bytesDown);
    }, TRAFFIC_SAMPLE_INTERVAL_MS);
    timer.unref?.();
    this.trafficTimer = timer;
  }
}
