import { SwitchboardError } from "../protocol/errors.ts";
/** Raw TCP front-door forwarding engine built only on node:net. */

import net from "node:net";
import type { SessionInfo } from "../protocol/types.ts";
import {
  DEFAULT_FRONT_HOST,
  DEFAULT_FRONT_PORT,
  DEFAULT_TARGET_HOST,
  DEFAULT_TARGET_PORT,
  assertNoSelfLoop,
  connectHost,
  formatEndpoint,
  normalizeHost,
  validatePort,
} from "../protocol/endpoints.ts";

const MAX_TRACKED_SESSIONS_SNAPSHOT = 500;

interface SessionRecord extends SessionInfo {
  recorded: boolean;
}

interface BoundServer {
  server: net.Server;
  host: string;
  port: number;
}

export interface ProxySnapshot {
  running: boolean;
  requestedHost: string;
  requestedPort: number;
  boundHost: string | null;
  boundPort: number | null;
  listenHost: string;
  listenPort: number;
  listenEndpoint: string;
  targetHost: string;
  targetPort: number;
  targetEndpoint: string;
  startedAt: number | null;
  activeConnections: number;
  pendingConnections: number;
  acceptedTotal: number;
  failedTotal: number;
  bytesUp: number;
  bytesDown: number;
  sessions: SessionInfo[];
}

export type LogLevel = "info" | "warn" | "error";

export interface ProxyOptions {
  connectTimeoutMs?: number;
  onLog?: (level: LogLevel, message: string) => void;
}

/** Describe a bind failure in actionable terms. */
export function describeBindError(
  err: NodeJS.ErrnoException,
  host: string,
  port: number,
): SwitchboardError {
  const endpoint = formatEndpoint(host, port);
  const code = err && typeof err.code === "string" ? err.code : "BIND_FAILED";
  if (code === "EADDRINUSE") {
    return new SwitchboardError("EADDRINUSE", `${endpoint} is already in use.`, {
      endpoint,
      host,
      port,
    });
  }
  if (code === "EACCES") {
    return new SwitchboardError("EACCES", `Permission denied binding ${endpoint}.`, {
      endpoint,
      host,
      port,
    });
  }
  if (code === "EADDRNOTAVAIL") {
    return new SwitchboardError("EADDRNOTAVAIL", `${endpoint} is not an address on this machine.`, {
      endpoint,
      host,
      port,
    });
  }
  return new SwitchboardError(
    code,
    `Could not listen on ${endpoint}: ${err?.message || String(err)}.`,
    { endpoint, host, port },
  );
}

/** Probe whether a TCP endpoint accepts connections, without ever throwing. */
export function probeTcp(host: string, port: number, timeoutMs = 800): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let socket: net.Socket | undefined;
    const finish = (value: boolean): void => {
      if (settled) return;
      settled = true;
      try {
        socket?.destroy();
      } catch {
        /* ignore teardown errors */
      }
      resolve(value);
    };
    try {
      socket = net.createConnection({ host: connectHost(host), port });
      socket.setTimeout(timeoutMs);
      socket.once("connect", () => finish(true));
      socket.once("timeout", () => finish(false));
      socket.once("error", () => finish(false));
    } catch {
      finish(false);
    }
  });
}

/** Close a server listener and wait for it to finish closing, with a bounded safety cap. */
function closeServerListener(server: net.Server): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, 1500);
    try {
      server.close(() => finish());
    } catch {
      finish();
    }
  });
}

/**
 * A TCP front door with a movable target.
 * Existing sessions stay pinned to the target they connected to; only new connections use the latest target.
 */
export class SwitchboardProxy {
  connectTimeoutMs: number;
  private _onLog: (level: LogLevel, message: string) => void;
  server: net.Server | null = null;
  requestedHost = DEFAULT_FRONT_HOST;
  requestedPort = DEFAULT_FRONT_PORT;
  boundHost: string | null = null;
  boundPort: number | null = null;
  targetHost = DEFAULT_TARGET_HOST;
  targetPort = DEFAULT_TARGET_PORT;
  startedAt: number | null = null;

  private sessions = new Map<number, SessionRecord>();
  private clientSockets = new Set<net.Socket>();
  private upstreamSockets = new Set<net.Socket>();
  private retiredServers = new Set<net.Server>();
  private nextSessionId = 0;
  private acceptedTotal = 0;
  private failedTotal = 0;
  private closedBytesUp = 0;
  private closedBytesDown = 0;
  private disposed = false;
  private queue: Promise<unknown> = Promise.resolve();

  constructor({ connectTimeoutMs = 4000, onLog = () => {} }: ProxyOptions = {}) {
    this.connectTimeoutMs = connectTimeoutMs;
    this._onLog = onLog;
  }

  get running(): boolean {
    return this.server !== null && this.server.listening;
  }

  private _enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /** Switch the target for new connections. Existing sessions are untouched. */
  setTarget(host: string, port: number): void {
    const nextHost = connectHost(host);
    const nextPort = validatePort(port);
    assertNoSelfLoop(this.requestedPort, nextPort);
    assertNoSelfLoop(this.boundPort, nextPort);
    const changed = this.targetHost !== nextHost || this.targetPort !== nextPort;
    this.targetHost = nextHost;
    this.targetPort = nextPort;
    if (changed) {
      this._onLog(
        "info",
        `Target set to ${formatEndpoint(nextHost, nextPort)} (new connections only).`,
      );
    }
  }

  private _bindServer(host: string, port: number): Promise<BoundServer> {
    return new Promise((resolve, reject) => {
      const server = net.createServer({ allowHalfOpen: true }, (socket) => this._onClient(socket));
      let settled = false;
      const onError = (err: NodeJS.ErrnoException): void => {
        if (!settled) {
          settled = true;
          try {
            server.close();
          } catch {
            /* ignore */
          }
          reject(describeBindError(err, host, port));
        } else {
          this._onLog("warn", `Front door server error: ${err.message || String(err)}`);
        }
      };
      server.once("error", onError);
      server.listen({ host, port }, () => {
        if (settled) return;
        const addr = server.address();
        const boundPort = addr && typeof addr === "object" ? addr.port : port;
        const boundHost = addr && typeof addr === "object" ? addr.address : host;
        try {
          assertNoSelfLoop(boundPort, this.targetPort);
        } catch (err) {
          settled = true;
          server.removeListener("error", onError);
          server.close();
          reject(err);
          return;
        }
        settled = true;
        server.removeListener("error", onError);
        // Keep a permanent runtime error listener so a server error never crashes the DSH Host process.
        server.on("error", (err: Error) =>
          this._onLog("warn", `Front door server error: ${err.message || String(err)}`),
        );
        server.on("close", () => {
          this.retiredServers.delete(server);
        });
        resolve({ server, host: boundHost, port: boundPort });
      });
    });
  }

  /** Start listening on the configured front door address. */
  start(): Promise<ProxySnapshot> {
    return this._enqueue(async () => {
      if (this.disposed) throw new SwitchboardError("DISPOSED", "Switchboard is disposed.");
      if (this.running) return this.snapshot();
      assertNoSelfLoop(this.requestedPort, this.targetPort);
      const { server, host, port } = await this._bindServer(this.requestedHost, this.requestedPort);
      this.server = server;
      this.boundHost = host;
      this.boundPort = port;
      this.startedAt = Date.now();
      this._onLog(
        "info",
        `Front door listening on ${formatEndpoint(host, port)} -> ${formatEndpoint(this.targetHost, this.targetPort)}.`,
      );
      return this.snapshot();
    });
  }

  /** Stop the front door and close all active and pending sessions, preserving settings. */
  stop(): Promise<ProxySnapshot> {
    return this._enqueue(async () => {
      const server = this.server;
      this.server = null;
      this.boundHost = null;
      this.boundPort = null;
      this.startedAt = null;

      const closing: Promise<void>[] = [];
      if (server) closing.push(closeServerListener(server));
      for (const s of this.retiredServers) closing.push(closeServerListener(s));
      this.retiredServers.clear();

      // Explicitly destroy every tracked socket (including half-open ones) so listeners close deterministically.
      this._destroyAllSockets();
      await Promise.all(closing);

      this._onLog("info", "Front door stopped.");
      return this.snapshot();
    });
  }

  /**
   * Move the front door to a new host/port without dropping the old listener on failure.
   * When already running, the new listener binds first; the old listener then stops accepting
   * new connections while its established sessions keep flowing until they close.
   */
  setFront(input: { host?: string; port: number }): Promise<ProxySnapshot> {
    return this._enqueue(async () => {
      const host = normalizeHost(input?.host ?? this.requestedHost);
      const port = validatePort(input?.port);
      assertNoSelfLoop(port, this.targetPort);
      if (!this.running || !this.server) {
        this.requestedHost = host;
        this.requestedPort = port;
        this._onLog(
          "info",
          `Front door address saved as ${formatEndpoint(host, port)} (currently stopped).`,
        );
        return this.snapshot();
      }
      if (host === this.boundHost && port === this.boundPort) return this.snapshot();

      const previousEndpoint = formatEndpoint(this.boundHost ?? host, this.boundPort ?? port);
      let bound: BoundServer;
      try {
        bound = await this._bindServer(host, port);
      } catch (err) {
        this._onLog(
          "warn",
          `Could not move front door to ${formatEndpoint(host, port)}; still listening on ${previousEndpoint}.`,
        );
        const e =
          err instanceof SwitchboardError
            ? err
            : new SwitchboardError("BIND_FAILED", err instanceof Error ? err.message : String(err));
        throw new SwitchboardError(
          e.code,
          `${e.message} Kept previous front door ${previousEndpoint}.`,
          { ...e.details, keptEndpoint: previousEndpoint },
        );
      }

      const oldServer = this.server;
      this.server = bound.server;
      this.boundHost = bound.host;
      this.boundPort = bound.port;
      this.requestedHost = host;
      this.requestedPort = port;
      if (oldServer) {
        this.retiredServers.add(oldServer);
        try {
          oldServer.close(() => {});
        } catch {
          /* ignore */
        }
      }
      this._onLog(
        "info",
        `Front door moved: ${previousEndpoint} -> ${formatEndpoint(bound.host, bound.port)}.`,
      );
      return this.snapshot();
    });
  }

  dispose(): Promise<ProxySnapshot> {
    this.disposed = true;
    return this.stop();
  }

  private _destroyAllSockets(): void {
    for (const socket of this.clientSockets) {
      try {
        socket.destroy();
      } catch {
        /* ignore */
      }
    }
    for (const socket of this.upstreamSockets) {
      try {
        socket.destroy();
      } catch {
        /* ignore */
      }
    }
    this.clientSockets.clear();
    this.upstreamSockets.clear();
    for (const s of this.sessions.values()) {
      this._recordSessionClose(s);
    }
    this.sessions.clear();
  }

  private _recordSessionClose(record: SessionRecord): void {
    if (record.recorded) return;
    record.recorded = true;
    this.sessions.delete(record.id);
    this.closedBytesUp += record.bytesUp;
    this.closedBytesDown += record.bytesDown;
  }

  /** Handle one accepted client connection. */
  private _onClient(client: net.Socket): void {
    client.on("error", () => {});
    if (this.disposed) {
      client.destroy();
      return;
    }
    client.setNoDelay(true);
    this.clientSockets.add(client);

    const peerHost = client.remoteAddress || "unknown";
    const clientLabel = formatEndpoint(peerHost, client.remotePort || 0);
    // Pin target at accept time: switching later only affects subsequent connections.
    const targetHost = this.targetHost;
    const targetPort = this.targetPort;
    const targetLabel = formatEndpoint(targetHost, targetPort);

    let upstream: net.Socket;
    try {
      upstream = net.createConnection({ host: targetHost, port: targetPort, allowHalfOpen: true });
    } catch (err) {
      this.failedTotal += 1;
      this._onLog(
        "warn",
        `Connection from ${clientLabel} could not reach ${targetLabel}: ${err instanceof Error ? err.message : String(err)}.`,
      );
      client.destroy();
      return;
    }
    this.upstreamSockets.add(upstream);
    upstream.setNoDelay(true);
    upstream.setTimeout(this.connectTimeoutMs);

    let established = false;
    let finalized = false;
    let session: SessionRecord | null = null;

    const finalize = (): void => {
      if (finalized) return;
      finalized = true;
      this.clientSockets.delete(client);
      this.upstreamSockets.delete(upstream);
    };

    const failBeforeConnect = (
      err: { code?: string; message?: string } | null | undefined,
    ): void => {
      if (established || finalized) return;
      this.failedTotal += 1;
      this._onLog(
        "warn",
        `Connection from ${clientLabel} could not reach ${targetLabel}: ${err?.code || err?.message || "connect failed"}.`,
      );
      finalize();
      try {
        client.destroy();
      } catch {
        /* ignore */
      }
      try {
        upstream.destroy();
      } catch {
        /* ignore */
      }
    };

    // Every socket gets an error listener immediately so an abort can never crash the DSH Host process.
    client.on("error", () => {
      finalize();
      if (!upstream.destroyed) upstream.destroy();
    });
    upstream.on("error", (err: NodeJS.ErrnoException) => {
      if (!established) failBeforeConnect(err);
      else {
        finalize();
        if (!client.destroyed) client.destroy();
      }
    });
    // Clean 'close' fires only after both directions have ended and flushed (or destroy()).
    client.once("close", () => {
      if (established) {
        if (session) this._recordSessionClose(session);
        finalize();
        if (!upstream.destroyed && !upstream.writableEnded) upstream.destroy();
      } else {
        finalize();
        if (!upstream.destroyed) upstream.destroy();
      }
    });
    upstream.once("close", () => {
      if (!established) finalize();
      else {
        if (session) this._recordSessionClose(session);
        finalize();
        // Only destroy client if it has not already finished its writable side (avoid truncating final bytes).
        if (!client.destroyed && !client.writableEnded) client.end();
      }
    });

    upstream.once("connect", () => {
      if (finalized) return;
      established = true;
      upstream.setTimeout(0); // No idle timeout on established connections (WebSocket/Jupyter stay alive).
      this.acceptedTotal += 1;
      const id = ++this.nextSessionId;
      session = {
        id,
        client: clientLabel,
        listenPort: client.localPort ?? this.boundPort ?? this.requestedPort,
        targetHost,
        targetPort,
        target: targetLabel,
        openedAt: Date.now(),
        bytesUp: 0,
        bytesDown: 0,
        recorded: false,
      };
      this.sessions.set(id, session);

      client.on("data", (chunk: Buffer) => {
        if (session) session.bytesUp += chunk.length;
      });
      upstream.on("data", (chunk: Buffer) => {
        if (session) session.bytesDown += chunk.length;
      });

      // Propagate half-closes in both directions (HTTP/1.0, raw TCP shutdown).
      client.pipe(upstream);
      upstream.pipe(client);
    });

    upstream.on("timeout", () => {
      if (!established) {
        failBeforeConnect({ code: "ETIMEDOUT", message: "Connect timed out" });
      }
    });
  }

  /** Plain-JSON status snapshot safe to send over RPC or return from tools. */
  snapshot(): ProxySnapshot {
    const listenHost = this.boundHost ?? this.requestedHost;
    const listenPort = this.boundPort ?? this.requestedPort;
    const sessions = [...this.sessions.values()]
      .sort((a, b) => a.id - b.id)
      .slice(0, MAX_TRACKED_SESSIONS_SNAPSHOT)
      .map((s): SessionInfo => ({
        id: s.id,
        client: s.client,
        listenPort: s.listenPort,
        target: s.target,
        targetHost: s.targetHost,
        targetPort: s.targetPort,
        openedAt: s.openedAt,
        bytesUp: s.bytesUp,
        bytesDown: s.bytesDown,
      }));
    let bytesUp = this.closedBytesUp;
    let bytesDown = this.closedBytesDown;
    for (const s of this.sessions.values()) {
      bytesUp += s.bytesUp;
      bytesDown += s.bytesDown;
    }
    return {
      running: this.running,
      requestedHost: this.requestedHost,
      requestedPort: this.requestedPort,
      boundHost: this.boundHost,
      boundPort: this.boundPort,
      listenHost,
      listenPort,
      listenEndpoint: formatEndpoint(listenHost, listenPort),
      targetHost: this.targetHost,
      targetPort: this.targetPort,
      targetEndpoint: formatEndpoint(this.targetHost, this.targetPort),
      startedAt: this.startedAt,
      activeConnections: this.sessions.size,
      pendingConnections: Math.max(0, this.clientSockets.size - this.sessions.size),
      acceptedTotal: this.acceptedTotal,
      failedTotal: this.failedTotal,
      bytesUp,
      bytesDown,
      sessions,
    };
  }
}
