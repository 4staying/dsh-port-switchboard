// src/host/service.ts
import os from "node:os";
import path2 from "node:path";

// src/host/discovery.ts
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { promisify } from "node:util";

// src/host/validate.ts
var DEFAULT_FRONT_HOST = "127.0.0.1";
var DEFAULT_FRONT_PORT = 12480;
var DEFAULT_TARGET_HOST = "127.0.0.1";
var DEFAULT_TARGET_PORT = 3e3;
var SwitchboardError = class extends Error {
  code;
  details;
  constructor(code, message, details = {}) {
    super(message);
    this.name = "SwitchboardError";
    this.code = code;
    this.details = details;
  }
};
function validatePort(port, { allowZero = false } = {}) {
  const value = typeof port === "string" && /^\d+$/.test(port.trim()) ? Number(port.trim()) : port;
  const min = allowZero ? 0 : 1;
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > 65535) {
    throw new SwitchboardError(
      "INVALID_PORT",
      `Port must be an integer between ${min} and 65535 (got ${JSON.stringify(port ?? null)}).`,
      { port: String(port ?? "") }
    );
  }
  return value;
}
function normalizeHost(host) {
  if (typeof host !== "string") {
    throw new SwitchboardError("INVALID_HOST", "Host must be a string such as 127.0.0.1 or localhost.");
  }
  let value = host.trim();
  if (value.startsWith("[") && value.endsWith("]")) value = value.slice(1, -1);
  if (!value) {
    throw new SwitchboardError("INVALID_HOST", "Host cannot be empty.");
  }
  if (value.length > 253 || /\s/.test(value) || value.includes("/") || value.includes("://")) {
    throw new SwitchboardError("INVALID_HOST", `Host must be a hostname or IP address, got ${JSON.stringify(host)}.`, { host });
  }
  return value;
}
function connectHost(host) {
  const value = normalizeHost(host);
  if (value === "0.0.0.0" || value === "*") return "127.0.0.1";
  if (value === "::") return "::1";
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(value);
  if (mapped) return mapped[1];
  return value;
}
function formatEndpoint(host, port) {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]:${port}` : `${host}:${port}`;
}
function parseEndpoint(input, defaultHost = DEFAULT_TARGET_HOST) {
  if (typeof input === "number") {
    return { host: connectHost(defaultHost), port: validatePort(input) };
  }
  if (input && typeof input === "object") {
    const obj = input;
    if (obj.host !== void 0 || obj.port !== void 0) {
      return {
        host: connectHost(typeof obj.host === "string" && obj.host.trim() ? obj.host : defaultHost),
        port: validatePort(obj.port)
      };
    }
    if (typeof obj.target === "string" || typeof obj.target === "number") {
      return parseEndpoint(obj.target, defaultHost);
    }
  }
  if (typeof input !== "string") {
    throw new SwitchboardError("INVALID_ENDPOINT", "Target must be a port like 3000 or an address like 127.0.0.1:3000.");
  }
  const text = input.trim();
  if (!text) {
    throw new SwitchboardError("INVALID_ENDPOINT", "Target endpoint cannot be empty.");
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    let url;
    try {
      url = new URL(text);
    } catch {
      throw new SwitchboardError("INVALID_ENDPOINT", `Invalid URL target: ${JSON.stringify(text)}.`, { input: text });
    }
    if (!url.port) {
      throw new SwitchboardError(
        "INVALID_ENDPOINT",
        "Include an explicit port in the target URL (for example http://127.0.0.1:3000).",
        { input: text }
      );
    }
    return { host: connectHost(url.hostname), port: validatePort(Number(url.port)) };
  }
  if (/^\d+$/.test(text)) {
    return { host: connectHost(defaultHost), port: validatePort(Number(text)) };
  }
  let host;
  let portText;
  if (text.startsWith("[")) {
    const end = text.indexOf("]");
    if (end === -1 || text[end + 1] !== ":") {
      throw new SwitchboardError("INVALID_ENDPOINT", "Use [IPv6]:PORT syntax for IPv6 targets, e.g. [::1]:8888.", { input: text });
    }
    host = text.slice(1, end);
    portText = text.slice(end + 2);
  } else if (text.split(":").length === 2) {
    const idx = text.lastIndexOf(":");
    host = text.slice(0, idx);
    portText = text.slice(idx + 1);
  } else {
    throw new SwitchboardError(
      "INVALID_ENDPOINT",
      `Use PORT, HOST:PORT, or [IPv6]:PORT (got ${JSON.stringify(input)}).`,
      { input: String(input) }
    );
  }
  return {
    host: connectHost(host || defaultHost),
    port: validatePort(/^\d+$/.test(portText.trim()) ? Number(portText.trim()) : portText)
  };
}
function assertNoSelfLoop(listenPort, targetPort) {
  if (listenPort && listenPort === targetPort) {
    throw new SwitchboardError(
      "SELF_LOOP",
      `Front door and target cannot both use port ${targetPort} (that would loop back into itself).`,
      { port: targetPort }
    );
  }
}

// src/host/discovery.ts
var execFileAsync = promisify(execFile);
var LISTEN_STATE = "0A";
var KNOWN_PORT_HINTS = /* @__PURE__ */ new Map([
  [3e3, "frontend"],
  [3001, "frontend"],
  [4200, "angular"],
  [5173, "vite"],
  [5174, "vite"],
  [8e3, "backend"],
  [8008, "backend"],
  [8080, "backend"],
  [8081, "backend"],
  [8888, "jupyter"],
  [8889, "jupyter"],
  [7860, "gradio"],
  [8188, "comfyui"],
  [11434, "ollama"],
  [1234, "lmstudio"],
  [3306, "mysql"],
  [5432, "postgres"],
  [6379, "redis"],
  [27017, "mongodb"]
]);
function hostRank(host) {
  if (host === "127.0.0.1" || host === "::1") return 0;
  if (host === "0.0.0.0" || host === "::") return 1;
  return 2;
}
function decodeProcAddress(hex, isV6) {
  if (!isV6 && hex.length === 8) {
    const b = [6, 4, 2, 0].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return `${b[0]}.${b[1]}.${b[2]}.${b[3]}`;
  }
  if (isV6 && hex.length === 32) {
    const bytes = [];
    for (let i = 0; i < 32; i += 8) {
      bytes.push(
        parseInt(hex.slice(i + 6, i + 8), 16),
        parseInt(hex.slice(i + 4, i + 6), 16),
        parseInt(hex.slice(i + 2, i + 4), 16),
        parseInt(hex.slice(i, i + 2), 16)
      );
    }
    const mapped = bytes.slice(0, 10).every((b) => b === 0) && bytes[10] === 255 && bytes[11] === 255;
    if (mapped) return `${bytes[12]}.${bytes[13]}.${bytes[14]}.${bytes[15]}`;
    const groups = [];
    for (let i = 0; i < 16; i += 2) groups.push((bytes[i] << 8 | bytes[i + 1]).toString(16));
    return compressIPv6(groups);
  }
  return "";
}
function compressIPv6(groups) {
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < groups.length; i++) {
    if (groups[i] === "0") {
      if (curStart === -1) curStart = i;
      curLen++;
      if (curLen > bestLen) {
        bestLen = curLen;
        bestStart = curStart;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen < 2) return groups.join(":");
  const left = groups.slice(0, bestStart).join(":");
  const right = groups.slice(bestStart + bestLen).join(":");
  return `${left}::${right}`;
}
function parseProcNetTcp(text, isV6) {
  const out = [];
  const lines = String(text || "").split("\n");
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].trim().split(/\s+/);
    if (cols.length < 10 || cols[3] !== LISTEN_STATE) continue;
    const sep = cols[1].lastIndexOf(":");
    if (sep === -1) continue;
    const host = decodeProcAddress(cols[1].slice(0, sep), isV6);
    const port = parseInt(cols[1].slice(sep + 1), 16);
    if (!host || !Number.isInteger(port) || port <= 0) continue;
    out.push({ host, port, inode: cols[9] });
  }
  return out;
}
async function resolveProcOwners(wantedInodes) {
  const owners = /* @__PURE__ */ new Map();
  if (!wantedInodes.size) return owners;
  let entries;
  try {
    entries = await fs.readdir("/proc");
  } catch {
    return owners;
  }
  const pids = entries.filter((e) => /^\d+$/.test(e));
  let cursor = 0;
  const worker = async () => {
    while (cursor < pids.length) {
      const pidText = pids[cursor++];
      const pid = Number(pidText);
      let fds;
      try {
        fds = await fs.readdir(`/proc/${pidText}/fd`);
      } catch {
        continue;
      }
      const matched = [];
      for (const fd of fds) {
        try {
          const target = await fs.readlink(`/proc/${pidText}/fd/${fd}`);
          const m = /^socket:\[(\d+)\]$/.exec(target);
          if (m && wantedInodes.has(m[1])) matched.push(m[1]);
        } catch {
        }
      }
      if (matched.length > 0) {
        let name = "\u2014";
        try {
          name = (await fs.readFile(`/proc/${pidText}/comm`, "utf8")).trim() || "\u2014";
        } catch {
          try {
            const cmd = (await fs.readFile(`/proc/${pidText}/cmdline`, "utf8")).split("\0")[0];
            name = cmd ? cmd.split("/").pop() || "\u2014" : "\u2014";
          } catch {
          }
        }
        for (const inode of matched) {
          if (!owners.has(inode)) owners.set(inode, { pid, process: name });
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(32, pids.length) }, () => worker()));
  return owners;
}
function parseLsofFieldOutput(text) {
  const rows = [];
  let pid = null;
  let process2 = "\u2014";
  for (const line of String(text || "").split("\n")) {
    if (!line) continue;
    const tag = line[0];
    const value = line.slice(1);
    if (tag === "p") pid = /^\d+$/.test(value) ? Number(value) : null;
    else if (tag === "c") process2 = value.replace(/\.exe$/i, "") || "\u2014";
    else if (tag === "n") {
      const raw = value.trim();
      const colon = raw.lastIndexOf(":");
      if (colon === -1) continue;
      let host = raw.slice(0, colon);
      const port = Number(raw.slice(colon + 1));
      if (!Number.isInteger(port) || port <= 0 || port > 65535) continue;
      if (host === "*") host = "0.0.0.0";
      else if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
      rows.push({ host, port, pid, process: process2 });
    }
  }
  return rows;
}
function parseNetstatWindows(text) {
  const rows = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!/^TCP\s+/i.test(trimmed)) continue;
    const cols = trimmed.split(/\s+/);
    if (cols.length < 5 || cols[3].toUpperCase() !== "LISTENING") continue;
    const local = cols[1];
    const colon = local.lastIndexOf(":");
    if (colon === -1) continue;
    const host = local.slice(0, colon).replace(/^\[|\]$/g, "");
    const port = Number(local.slice(colon + 1));
    const pid = /^\d+$/.test(cols[4]) ? Number(cols[4]) : null;
    if (!Number.isInteger(port) || port <= 0 || port > 65535) continue;
    rows.push({ host, port, pid, process: "\u2014" });
  }
  return rows;
}
async function readProcListeners() {
  const [tcp, tcp6] = await Promise.all([
    fs.readFile("/proc/net/tcp", "utf8").catch(() => ""),
    fs.readFile("/proc/net/tcp6", "utf8").catch(() => "")
  ]);
  const raw = [...parseProcNetTcp(tcp, false), ...parseProcNetTcp(tcp6, true)];
  if (!raw.length && !tcp && !tcp6) return null;
  const inodes = new Set(raw.map((r) => r.inode));
  const owners = await resolveProcOwners(inodes);
  return raw.map((r) => {
    const owner = owners.get(r.inode);
    return { host: r.host, port: r.port, pid: owner?.pid ?? null, process: owner?.process || "\u2014" };
  });
}
async function readLsofListeners() {
  const { stdout } = await execFileAsync("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fpcn"], {
    timeout: 5e3,
    maxBuffer: 8 * 1024 * 1024
  });
  return parseLsofFieldOutput(stdout);
}
async function readNetstatListeners() {
  const { stdout } = await execFileAsync("netstat", ["-ano", "-p", "TCP"], {
    timeout: 5e3,
    maxBuffer: 8 * 1024 * 1024
  });
  const rows = parseNetstatWindows(stdout);
  try {
    const { stdout: tasks } = await execFileAsync("tasklist", ["/FO", "CSV", "/NH"], {
      timeout: 5e3,
      maxBuffer: 8 * 1024 * 1024
    });
    const names = /* @__PURE__ */ new Map();
    for (const line of tasks.split(/\r?\n/)) {
      const m = /^"([^"]+)","(\d+)"/.exec(line);
      if (m) names.set(Number(m[2]), m[1].replace(/\.exe$/i, ""));
    }
    for (const row of rows) {
      if (row.pid !== null && names.has(row.pid)) row.process = names.get(row.pid) || "\u2014";
    }
  } catch {
  }
  return rows;
}
async function scanListeners(options = {}) {
  const platform = options.platform || process.platform;
  const excluded = new Set(options.excludePorts || []);
  let raw = null;
  let source = platform;
  let error = null;
  try {
    if (platform === "linux") {
      raw = await readProcListeners();
      source = "/proc/net/tcp";
    }
    if (raw === null && (platform === "darwin" || platform === "linux")) {
      try {
        raw = await readLsofListeners();
        source = "lsof";
      } catch (err) {
        if (platform === "darwin") throw err;
      }
    }
    if (raw === null && platform === "win32") {
      raw = await readNetstatListeners();
      source = "netstat";
    }
    if (raw === null) {
      try {
        raw = await readLsofListeners();
        source = "lsof";
      } catch (err) {
        error = err instanceof Error ? err.message : String(err);
        raw = [];
      }
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
    raw = [];
  }
  const chosen = /* @__PURE__ */ new Map();
  for (const item of raw) {
    if (item.port <= 0 || excluded.has(item.port)) continue;
    const processName = (item.process || "\u2014").replace(/\.exe$/i, "") || "\u2014";
    const key = item.pid !== null ? `${item.port}|pid:${item.pid}` : `${item.port}|host:${item.host}|${processName}`;
    const prev = chosen.get(key);
    if (!prev || hostRank(item.host) < hostRank(prev.host)) {
      chosen.set(key, {
        host: item.host,
        connectHost: connectHost(item.host),
        port: item.port,
        pid: item.pid,
        process: processName,
        hint: KNOWN_PORT_HINTS.get(item.port) || null
      });
    }
  }
  const listeners = [...chosen.values()].sort((a, b) => a.port - b.port || String(a.process).localeCompare(String(b.process)) || a.host.localeCompare(b.host));
  return { listeners, source, error, scannedAt: Date.now() };
}

// src/host/proxy.ts
import net from "node:net";
var MAX_TRACKED_SESSIONS_SNAPSHOT = 500;
function describeBindError(err, host, port) {
  const endpoint = formatEndpoint(host, port);
  const code = err && typeof err.code === "string" ? err.code : "BIND_FAILED";
  if (code === "EADDRINUSE") {
    return new SwitchboardError("EADDRINUSE", `${endpoint} is already in use.`, { endpoint, host, port });
  }
  if (code === "EACCES") {
    return new SwitchboardError("EACCES", `Permission denied binding ${endpoint}.`, { endpoint, host, port });
  }
  if (code === "EADDRNOTAVAIL") {
    return new SwitchboardError("EADDRNOTAVAIL", `${endpoint} is not an address on this machine.`, { endpoint, host, port });
  }
  return new SwitchboardError(code, `Could not listen on ${endpoint}: ${err?.message || String(err)}.`, { endpoint, host, port });
}
function probeTcp(host, port, timeoutMs = 800) {
  return new Promise((resolve) => {
    let settled = false;
    let socket;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      try {
        socket?.destroy();
      } catch {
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
function closeServerListener(server) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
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
var SwitchboardProxy = class {
  connectTimeoutMs;
  _onLog;
  server = null;
  requestedHost = DEFAULT_FRONT_HOST;
  requestedPort = DEFAULT_FRONT_PORT;
  boundHost = null;
  boundPort = null;
  targetHost = DEFAULT_TARGET_HOST;
  targetPort = DEFAULT_TARGET_PORT;
  startedAt = null;
  sessions = /* @__PURE__ */ new Map();
  clientSockets = /* @__PURE__ */ new Set();
  upstreamSockets = /* @__PURE__ */ new Set();
  retiredServers = /* @__PURE__ */ new Set();
  nextSessionId = 0;
  acceptedTotal = 0;
  failedTotal = 0;
  closedBytesUp = 0;
  closedBytesDown = 0;
  disposed = false;
  queue = Promise.resolve();
  constructor({ connectTimeoutMs = 4e3, onLog = () => {
  } } = {}) {
    this.connectTimeoutMs = connectTimeoutMs;
    this._onLog = onLog;
  }
  get running() {
    return this.server !== null && this.server.listening;
  }
  _enqueue(fn) {
    const run = this.queue.then(fn, fn);
    this.queue = run.then(() => void 0, () => void 0);
    return run;
  }
  /** Switch the target for new connections. Existing sessions are untouched. */
  setTarget(host, port) {
    const nextHost = connectHost(host);
    const nextPort = validatePort(port);
    assertNoSelfLoop(this.requestedPort, nextPort);
    assertNoSelfLoop(this.boundPort, nextPort);
    const changed = this.targetHost !== nextHost || this.targetPort !== nextPort;
    this.targetHost = nextHost;
    this.targetPort = nextPort;
    if (changed) {
      this._onLog("info", `Target set to ${formatEndpoint(nextHost, nextPort)} (new connections only).`);
    }
  }
  _bindServer(host, port) {
    return new Promise((resolve, reject) => {
      const server = net.createServer({ allowHalfOpen: true }, (socket) => this._onClient(socket));
      let settled = false;
      const onError = (err) => {
        if (!settled) {
          settled = true;
          try {
            server.close();
          } catch {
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
        server.on("error", (err) => this._onLog("warn", `Front door server error: ${err.message || String(err)}`));
        server.on("close", () => {
          this.retiredServers.delete(server);
        });
        resolve({ server, host: boundHost, port: boundPort });
      });
    });
  }
  /** Start listening on the configured front door address. */
  start() {
    return this._enqueue(async () => {
      if (this.disposed) throw new SwitchboardError("DISPOSED", "Switchboard is disposed.");
      if (this.running) return this.snapshot();
      assertNoSelfLoop(this.requestedPort, this.targetPort);
      const { server, host, port } = await this._bindServer(this.requestedHost, this.requestedPort);
      this.server = server;
      this.boundHost = host;
      this.boundPort = port;
      this.startedAt = Date.now();
      this._onLog("info", `Front door listening on ${formatEndpoint(host, port)} -> ${formatEndpoint(this.targetHost, this.targetPort)}.`);
      return this.snapshot();
    });
  }
  /** Stop the front door and close all active and pending sessions, preserving settings. */
  stop() {
    return this._enqueue(async () => {
      const server = this.server;
      this.server = null;
      this.boundHost = null;
      this.boundPort = null;
      this.startedAt = null;
      const closing = [];
      if (server) closing.push(closeServerListener(server));
      for (const s of this.retiredServers) closing.push(closeServerListener(s));
      this.retiredServers.clear();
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
  setFront(input) {
    return this._enqueue(async () => {
      const host = normalizeHost(input?.host ?? this.requestedHost);
      const port = validatePort(input?.port);
      assertNoSelfLoop(port, this.targetPort);
      if (!this.running || !this.server) {
        this.requestedHost = host;
        this.requestedPort = port;
        this._onLog("info", `Front door address saved as ${formatEndpoint(host, port)} (currently stopped).`);
        return this.snapshot();
      }
      if (host === this.boundHost && port === this.boundPort) return this.snapshot();
      const previousEndpoint = formatEndpoint(this.boundHost ?? host, this.boundPort ?? port);
      let bound;
      try {
        bound = await this._bindServer(host, port);
      } catch (err) {
        this._onLog("warn", `Could not move front door to ${formatEndpoint(host, port)}; still listening on ${previousEndpoint}.`);
        const e = err instanceof SwitchboardError ? err : new SwitchboardError("BIND_FAILED", err instanceof Error ? err.message : String(err));
        throw new SwitchboardError(
          e.code,
          `${e.message} Kept previous front door ${previousEndpoint}.`,
          { ...e.details, keptEndpoint: previousEndpoint }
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
          oldServer.close(() => {
          });
        } catch {
        }
      }
      this._onLog("info", `Front door moved: ${previousEndpoint} -> ${formatEndpoint(bound.host, bound.port)}.`);
      return this.snapshot();
    });
  }
  dispose() {
    this.disposed = true;
    return this.stop();
  }
  _destroyAllSockets() {
    for (const socket of this.clientSockets) {
      try {
        socket.destroy();
      } catch {
      }
    }
    for (const socket of this.upstreamSockets) {
      try {
        socket.destroy();
      } catch {
      }
    }
    this.clientSockets.clear();
    this.upstreamSockets.clear();
    for (const s of this.sessions.values()) {
      this._recordSessionClose(s);
    }
    this.sessions.clear();
  }
  _recordSessionClose(record) {
    if (record.recorded) return;
    record.recorded = true;
    this.sessions.delete(record.id);
    this.closedBytesUp += record.bytesUp;
    this.closedBytesDown += record.bytesDown;
  }
  /** Handle one accepted client connection. */
  _onClient(client) {
    client.on("error", () => {
    });
    if (this.disposed) {
      client.destroy();
      return;
    }
    client.setNoDelay(true);
    this.clientSockets.add(client);
    const peerHost = client.remoteAddress || "unknown";
    const clientLabel = formatEndpoint(peerHost, client.remotePort || 0);
    const targetHost = this.targetHost;
    const targetPort = this.targetPort;
    const targetLabel = formatEndpoint(targetHost, targetPort);
    let upstream;
    try {
      upstream = net.createConnection({ host: targetHost, port: targetPort, allowHalfOpen: true });
    } catch (err) {
      this.failedTotal += 1;
      this._onLog("warn", `Connection from ${clientLabel} could not reach ${targetLabel}: ${err instanceof Error ? err.message : String(err)}.`);
      client.destroy();
      return;
    }
    this.upstreamSockets.add(upstream);
    upstream.setNoDelay(true);
    upstream.setTimeout(this.connectTimeoutMs);
    let established = false;
    let finalized = false;
    let session = null;
    const finalize = () => {
      if (finalized) return;
      finalized = true;
      this.clientSockets.delete(client);
      this.upstreamSockets.delete(upstream);
    };
    const failBeforeConnect = (err) => {
      if (established || finalized) return;
      this.failedTotal += 1;
      this._onLog("warn", `Connection from ${clientLabel} could not reach ${targetLabel}: ${err?.code || err?.message || "connect failed"}.`);
      finalize();
      try {
        client.destroy();
      } catch {
      }
      try {
        upstream.destroy();
      } catch {
      }
    };
    client.on("error", () => {
      finalize();
      if (!upstream.destroyed) upstream.destroy();
    });
    upstream.on("error", (err) => {
      if (!established) failBeforeConnect(err);
      else {
        finalize();
        if (!client.destroyed) client.destroy();
      }
    });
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
        if (!client.destroyed && !client.writableEnded) client.end();
      }
    });
    upstream.once("connect", () => {
      if (finalized) return;
      established = true;
      upstream.setTimeout(0);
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
        recorded: false
      };
      this.sessions.set(id, session);
      client.on("data", (chunk) => {
        if (session) session.bytesUp += chunk.length;
      });
      upstream.on("data", (chunk) => {
        if (session) session.bytesDown += chunk.length;
      });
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
  snapshot() {
    const listenHost = this.boundHost ?? this.requestedHost;
    const listenPort = this.boundPort ?? this.requestedPort;
    const sessions = [...this.sessions.values()].sort((a, b) => a.id - b.id).slice(0, MAX_TRACKED_SESSIONS_SNAPSHOT).map((s) => ({
      id: s.id,
      client: s.client,
      listenPort: s.listenPort,
      target: s.target,
      targetHost: s.targetHost,
      targetPort: s.targetPort,
      openedAt: s.openedAt,
      bytesUp: s.bytesUp,
      bytesDown: s.bytesDown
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
      sessions
    };
  }
};

// src/host/store.ts
import fs2 from "node:fs/promises";
import path from "node:path";
var DEFAULT_PRESETS = Object.freeze([
  { id: "preset-3000", name: "3000", host: "127.0.0.1", port: 3e3 },
  { id: "preset-5173", name: "Vite 5173", host: "127.0.0.1", port: 5173 },
  { id: "preset-8888", name: "Jupyter 8888", host: "127.0.0.1", port: 8888 }
]);
function defaultState(defaults) {
  return {
    version: 1,
    front: { ...defaults.front },
    target: { ...defaults.target },
    autoStart: true,
    presets: DEFAULT_PRESETS.map((p) => ({ ...p })),
    recentTargets: []
  };
}
function cleanEndpoint(value, useConnectHost) {
  if (!value || typeof value !== "object") return null;
  const obj = value;
  try {
    const port = validatePort(obj.port);
    const rawHost = typeof obj.host === "string" && obj.host ? obj.host : "127.0.0.1";
    const host = useConnectHost ? connectHost(rawHost) : normalizeHost(rawHost);
    return { host, port };
  } catch {
    return null;
  }
}
function sanitizeState(raw, defaults) {
  const base = defaultState(defaults);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const obj = raw;
  const front = cleanEndpoint(obj.front, false) || defaults.front;
  const target = cleanEndpoint(obj.target, true) || defaults.target;
  let presets = base.presets;
  if (Array.isArray(obj.presets)) {
    const seen = /* @__PURE__ */ new Set();
    presets = [];
    for (const item of obj.presets.slice(0, 32)) {
      const ep = cleanEndpoint(item, true);
      if (!ep) continue;
      const nameRaw = item && typeof item === "object" ? item.name : void 0;
      const idRaw = item && typeof item === "object" ? item.id : void 0;
      const name = typeof nameRaw === "string" && nameRaw.trim() ? nameRaw.trim().slice(0, 40) : String(ep.port);
      const id = typeof idRaw === "string" && idRaw.trim() ? idRaw.slice(0, 64) : `preset-${ep.port}-${presets.length}`;
      if (seen.has(id)) continue;
      seen.add(id);
      presets.push({ id, name, host: ep.host, port: ep.port });
    }
  }
  const recentTargets = [];
  if (Array.isArray(obj.recentTargets)) {
    const seen = /* @__PURE__ */ new Set();
    for (const item of obj.recentTargets.slice(0, 12)) {
      const ep = cleanEndpoint(item, true);
      if (!ep) continue;
      const key = `${ep.host}:${ep.port}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const usedAt = item && typeof item === "object" && typeof item.usedAt === "number" ? item.usedAt : 0;
      recentTargets.push({ host: ep.host, port: ep.port, usedAt });
    }
  }
  return {
    version: 1,
    front,
    target,
    autoStart: typeof obj.autoStart === "boolean" ? obj.autoStart : true,
    presets,
    recentTargets: recentTargets.slice(0, 8)
  };
}
var StateStore = class {
  filePath;
  writeQueue = Promise.resolve();
  tempCounter = 0;
  constructor(filePath) {
    this.filePath = filePath;
  }
  /** Load state, quarantining a corrupt file and never throwing. */
  async load(defaults) {
    let text;
    try {
      text = await fs2.readFile(this.filePath, "utf8");
    } catch (err) {
      const code = err?.code;
      if (code === "ENOENT") return { state: defaultState(defaults), warning: null };
      return {
        state: defaultState(defaults),
        warning: `Could not read saved state at ${this.filePath}: ${err instanceof Error ? err.message : String(err)}. Using defaults.`
      };
    }
    try {
      return { state: sanitizeState(JSON.parse(text), defaults), warning: null };
    } catch (err) {
      let kept = false;
      try {
        await fs2.rename(this.filePath, `${this.filePath}.invalid`);
        kept = true;
      } catch {
      }
      return {
        state: defaultState(defaults),
        warning: `Saved state at ${this.filePath} was invalid (${err instanceof Error ? err.message : String(err)}). Using defaults${kept ? " and kept the old file as .invalid" : ""}.`
      };
    }
  }
  /** Persist a snapshot atomically; writes are serialized so rapid switches never interleave. */
  save(state) {
    const payload = `${JSON.stringify(state, null, 2)}
`;
    const run = this.writeQueue.then(async () => {
      const dir = path.dirname(this.filePath);
      await fs2.mkdir(dir, { recursive: true });
      const tmp = path.join(dir, `.${path.basename(this.filePath)}.${process.pid}.${++this.tempCounter}.tmp`);
      try {
        await fs2.writeFile(tmp, payload, { encoding: "utf8", mode: 384 });
        await fs2.rename(tmp, this.filePath);
      } catch (err) {
        await fs2.rm(tmp, { force: true }).catch(() => {
        });
        throw err;
      }
    });
    this.writeQueue = run.catch(() => {
    });
    return run;
  }
};

// src/host/service.ts
var MAX_LOGS = 200;
function defaultStatePath(config = {}, profileName) {
  if (typeof config.statePath === "string" && config.statePath.trim()) {
    return path2.resolve(config.statePath.trim());
  }
  const dshHome = process.env.DSH_HOME || path2.join(os.homedir(), ".dsh");
  const rawProfile = profileName || process.env.DSH_PROFILE || "default";
  const profile = rawProfile.replace(/[^A-Za-z0-9._-]/g, "_");
  return path2.join(dshHome, "port-switchboard", `${profile}.json`);
}
function readRowDefaults(config) {
  const host = typeof config.host === "string" ? config.host : typeof config.listenHost === "string" ? config.listenHost : DEFAULT_FRONT_HOST;
  const portRaw = config.port !== void 0 ? config.port : config.listenPort;
  const frontPort = portRaw === void 0 ? DEFAULT_FRONT_PORT : validatePort(portRaw, { allowZero: true });
  const frontHost = normalizeHost(host);
  const explicitFront = portRaw !== void 0 || typeof config.host === "string" || typeof config.listenHost === "string";
  let target = { host: DEFAULT_TARGET_HOST, port: DEFAULT_TARGET_PORT };
  if (config.target !== void 0) target = parseEndpoint(config.target, DEFAULT_TARGET_HOST);
  else if (config.targetPort !== void 0) {
    target = {
      host: connectHost(typeof config.targetHost === "string" && config.targetHost ? config.targetHost : DEFAULT_TARGET_HOST),
      port: validatePort(config.targetPort)
    };
  }
  assertNoSelfLoop(frontPort, target.port);
  return {
    front: { host: frontHost, port: frontPort },
    target,
    autoStart: config.autoStart !== void 0 ? Boolean(config.autoStart) : true,
    explicitFront
  };
}
function formatUrlHost(host) {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}
function isLoopback(host) {
  return host === "127.0.0.1" || host === "::1" || host.startsWith("127.");
}
function normalizeError(err) {
  if (err instanceof SwitchboardError) return err;
  const code = err && typeof err.code === "string" ? err.code : "SWITCHBOARD_ERROR";
  return new SwitchboardError(code, err instanceof Error ? err.message : String(err));
}
var SwitchboardService = class {
  config;
  store;
  proxy;
  rowDefaults;
  storageWarning = null;
  lastError = null;
  logs = [];
  persisted;
  listenersCache = { listeners: [], source: "", scannedAt: 0, error: null, scanning: null };
  health = { state: "unknown", checkedAt: 0, targetKey: "", checking: false };
  closed = false;
  startRetryTimer = null;
  startRetriesLeft = 0;
  startupRetrying = false;
  warningCode = null;
  constructor({ config = {}, statePath, profileName } = {}) {
    this.config = config || {};
    const defaults = readRowDefaults(this.config);
    this.rowDefaults = defaults;
    this.store = new StateStore(statePath || defaultStatePath(this.config, profileName));
    this.persisted = {
      autoStart: defaults.autoStart,
      presets: [],
      recentTargets: []
    };
    this.proxy = new SwitchboardProxy({
      connectTimeoutMs: Number(this.config.connectTimeoutMs) > 0 ? Number(this.config.connectTimeoutMs) : 4e3,
      onLog: (level, message) => this.addLog(level, message)
    });
    this.persisted.presets = DEFAULT_PRESETS.map((p) => ({ ...p }));
  }
  addLog(level, message) {
    this.logs.push({ time: Date.now(), level, message });
    if (this.logs.length > MAX_LOGS) this.logs.splice(0, this.logs.length - MAX_LOGS);
  }
  /**
   * Load saved state and start the front door according to config.
   * A failed bind is recorded in `lastError` and surfaced in the UI — it never throws out of plugin activation.
   */
  async init() {
    const loaded = await this.store.load({ front: this.rowDefaults.front, target: this.rowDefaults.target });
    this.storageWarning = loaded.warning;
    if (loaded.warning) this.addLog("warn", loaded.warning);
    const s = loaded.state;
    this.persisted.autoStart = s.autoStart;
    this.persisted.presets = s.presets;
    this.persisted.recentTargets = s.recentTargets;
    const front = this.rowDefaults.explicitFront ? this.rowDefaults.front : s.front || this.rowDefaults.front;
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
  persistSnapshot() {
    const target = { host: this.proxy.targetHost, port: this.proxy.targetPort };
    const front = { host: this.proxy.requestedHost, port: this.proxy.requestedPort };
    return this.store.save({
      version: 1,
      front,
      target,
      autoStart: this.persisted.autoStart,
      presets: this.persisted.presets,
      recentTargets: this.persisted.recentTargets
    }).then(() => {
      this.storageWarning = null;
      this.warningCode = null;
      return true;
    }).catch((err) => {
      this.warningCode = "PERSIST_FAILED";
      this.storageWarning = `Could not save state to ${this.store.filePath}: ${err instanceof Error ? err.message : String(err)}.`;
      this.addLog("warn", this.storageWarning);
      return false;
    });
  }
  /** Trigger a background TCP reachability probe of the current target if stale (never blocks status calls). */
  triggerHealthProbe(force = false) {
    const host = this.proxy.targetHost;
    const port = this.proxy.targetPort;
    const key = `${host}:${port}`;
    const now = Date.now();
    if (this.health.checking) return;
    if (!force && this.health.targetKey === key && now - this.health.checkedAt < 3e3) return;
    if (this.health.targetKey !== key) {
      this.health = { state: "unknown", checkedAt: 0, targetKey: key, checking: true };
    } else {
      this.health.checking = true;
    }
    void probeTcp(host, port, 800).then((ok) => {
      if (this.closed) return;
      if (`${this.proxy.targetHost}:${this.proxy.targetPort}` !== key) return;
      this.health = { state: ok ? "reachable" : "unreachable", checkedAt: Date.now(), targetKey: key, checking: false };
    }).catch(() => {
      this.health.checking = false;
    });
  }
  /** Full JSON status shared by UI polling and agent `status` action. */
  getStatus(options = {}) {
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
        url: `http://${formatUrlHost(snap.listenHost)}:${snap.listenPort}/`
      },
      target: {
        host: snap.targetHost,
        port: snap.targetPort,
        endpoint: snap.targetEndpoint,
        health: healthFresh ? this.health.state : "unknown",
        checkedAt: healthFresh ? this.health.checkedAt : 0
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
        startedAt: snap.startedAt
      },
      sessions: snap.sessions,
      lastError: this.lastError ? { ...this.lastError } : null,
      warning: this.storageWarning,
      warningCode: this.warningCode,
      startupRetrying: this.startupRetrying,
      logs: this.logs.slice(-60),
      time: Date.now()
    };
  }
  /** Switch target for new connections and persist. */
  async switchTarget(targetInput) {
    const next = parseEndpoint(targetInput);
    assertNoSelfLoop(this.proxy.requestedPort, next.port);
    assertNoSelfLoop(this.proxy.boundPort, next.port);
    const prev = `${this.proxy.targetHost}:${this.proxy.targetPort}`;
    this.proxy.setTarget(next.host, next.port);
    const now = Date.now();
    this.persisted.recentTargets = [
      { host: next.host, port: next.port, usedAt: now },
      ...this.persisted.recentTargets.filter((r) => !(r.host === next.host && r.port === next.port))
    ].slice(0, 8);
    if (prev !== `${next.host}:${next.port}`) {
      await this.persistSnapshot();
    }
    this.health = { state: "unknown", checkedAt: 0, targetKey: `${next.host}:${next.port}`, checking: false };
    this.triggerHealthProbe(true);
    return this.getStatus({ probe: false });
  }
  async start() {
    return this.startWithRetry(true);
  }
  /**
   * Start the front door; when another (previous) instance is still releasing the port during
   * profile recomposition / HMR (EADDRINUSE), retry in the background for a bounded window instead
   * of staying permanently stopped after the old listener closes.
   */
  async startWithRetry(allowAutoRetry) {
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
  scheduleStartRetry() {
    if (this.closed) return;
    if (this.startRetriesLeft <= 0) {
      this.startRetriesLeft = 20;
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
      this.proxy.start().then(() => {
        if (this.closed) return;
        this.lastError = null;
        this.startRetriesLeft = 0;
        this.startupRetrying = false;
        this.addLog("info", `Front door recovered automatically on ${this.proxy.snapshot().listenEndpoint}.`);
      }).catch((err) => {
        if (this.closed) return;
        const e = normalizeError(err);
        this.lastError = { code: e.code, message: e.message, details: e.details };
        if (e.code === "EADDRINUSE" && this.startRetriesLeft > 0) {
          this.scheduleStartRetry();
        } else {
          this.startupRetrying = false;
          this.addLog("warn", `Front door auto-retry stopped after repeated bind failures on ${this.proxy.requestedPort}.`);
        }
      });
    }, 600);
    this.startRetryTimer.unref?.();
  }
  clearStartRetry() {
    if (this.startRetryTimer) {
      clearTimeout(this.startRetryTimer);
      this.startRetryTimer = null;
    }
    this.startRetriesLeft = 0;
    this.startupRetrying = false;
  }
  async stop() {
    this.clearStartRetry();
    await this.proxy.stop();
    this.lastError = null;
    return this.getStatus({ probe: false });
  }
  /** Move or save the front door host/port. On bind failure, old front door keeps running. */
  async setFront(input) {
    const host = normalizeHost(input?.host || this.proxy.requestedHost);
    const port = input?.port === void 0 ? this.proxy.requestedPort : validatePort(input.port);
    assertNoSelfLoop(port, this.proxy.targetPort);
    await this.proxy.setFront({ host, port });
    this.clearStartRetry();
    if (this.proxy.running) this.lastError = null;
    await this.persistSnapshot();
    return this.getStatus({ probe: false });
  }
  async setAutoStart(enabled) {
    this.persisted.autoStart = Boolean(enabled);
    if (!enabled) this.clearStartRetry();
    await this.persistSnapshot();
    return this.getStatus({ probe: false });
  }
  async savePreset(input) {
    const name = String(input?.name ?? "").trim().slice(0, 40);
    if (!name) throw new SwitchboardError("INVALID_PRESET_NAME", "Preset name cannot be empty.");
    const ep = parseEndpoint(input?.target);
    assertNoSelfLoop(this.proxy.requestedPort, ep.port);
    const existingIdx = this.persisted.presets.findIndex((p) => (input.id ? p.id === input.id : false) || p.host === ep.host && p.port === ep.port);
    const id = existingIdx >= 0 ? this.persisted.presets[existingIdx].id : `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const entry = { id, name, host: ep.host, port: ep.port };
    if (existingIdx >= 0) {
      this.persisted.presets.splice(existingIdx, 1, entry);
    } else {
      if (this.persisted.presets.length >= 32) {
        throw new SwitchboardError("TOO_MANY_PRESETS", "Preset limit reached (32). Remove one before adding another.");
      }
      this.persisted.presets.push(entry);
    }
    await this.persistSnapshot();
    return this.getStatus({ probe: false });
  }
  async deletePreset(id) {
    this.persisted.presets = this.persisted.presets.filter((p) => p.id !== id);
    await this.persistSnapshot();
    return this.getStatus({ probe: false });
  }
  /** Scan local TCP listeners (cached for 1.2s unless forced; concurrent callers share one scan). */
  async listPorts(options = {}) {
    const force = Boolean(options?.force);
    const now = Date.now();
    if (!force && this.listenersCache.scannedAt && now - this.listenersCache.scannedAt < 1200 && !this.listenersCache.scanning) {
      return this._portsResponse();
    }
    if (this.listenersCache.scanning) {
      await this.listenersCache.scanning;
      return this._portsResponse();
    }
    this.listenersCache.scanning = scanListeners().then((result) => {
      this.listenersCache.listeners = result.listeners;
      this.listenersCache.source = result.source;
      this.listenersCache.scannedAt = Date.now();
      this.listenersCache.error = result.error;
    }).finally(() => {
      this.listenersCache.scanning = null;
    });
    await this.listenersCache.scanning;
    return this._portsResponse();
  }
  _portsResponse() {
    const frontPort = this.proxy.boundPort ?? this.proxy.requestedPort;
    const targetPort = this.proxy.targetPort;
    const targetHost = this.proxy.targetHost;
    const localTarget = targetHost === "127.0.0.1" || targetHost === "localhost" || targetHost === "::1";
    const items = this.listenersCache.listeners.slice(0, 300).map((l) => ({
      host: l.host,
      connectHost: l.connectHost,
      port: l.port,
      pid: l.pid,
      process: l.process,
      hint: l.hint,
      isFrontDoor: l.port === frontPort,
      isTarget: l.port === targetPort && (localTarget || l.connectHost === targetHost),
      loopbackOnly: isLoopback(l.host)
    }));
    return {
      items,
      total: this.listenersCache.listeners.length,
      truncated: this.listenersCache.listeners.length > items.length,
      scannedAt: this.listenersCache.scannedAt,
      source: this.listenersCache.source,
      error: this.listenersCache.error || null
    };
  }
  clearLogs() {
    this.logs = [];
    return this.getStatus({ probe: false });
  }
  /** Close all sockets and stop background activity. */
  async dispose() {
    this.closed = true;
    this.clearStartRetry();
    await this.proxy.dispose();
  }
};

// src/shared/protocol.ts
var RPC_CHANNEL = "/port-switchboard";
var TOOL_NAME = "port_switchboard";

// src/host/rpc.ts
function rpcFailure(code, message, details = {}) {
  let safeDetails = {};
  try {
    safeDetails = JSON.parse(JSON.stringify(details));
  } catch {
    safeDetails = {};
  }
  return {
    ok: false,
    error: {
      code: String(code || "port-switchboard/error"),
      message: String(message || "Switchboard request failed."),
      details: safeDetails
    }
  };
}
function asRecord(value) {
  return value && typeof value === "object" ? value : {};
}
function createRpcHandler(service) {
  return async (method, payload, signal, peer) => {
    if (peer?.principal?.kind !== "owner") {
      return rpcFailure("port-switchboard/forbidden", "Switchboard control requires an owner connection.");
    }
    try {
      signal?.throwIfAborted();
      switch (method) {
        case "status":
          return { ok: true, value: service.getStatus({ probe: asRecord(payload).probe !== false }) };
        case "ports":
          return { ok: true, value: await service.listPorts({ force: Boolean(asRecord(payload).force) }) };
        case "switch":
          return { ok: true, value: await service.switchTarget(payload && typeof payload === "object" && "target" in payload ? asRecord(payload).target : payload) };
        case "start":
          return { ok: true, value: await service.start() };
        case "stop":
          return { ok: true, value: await service.stop() };
        case "setFront":
          return { ok: true, value: await service.setFront(asRecord(payload)) };
        case "setAutoStart":
          return { ok: true, value: await service.setAutoStart(Boolean(asRecord(payload).enabled)) };
        case "savePreset":
          return { ok: true, value: await service.savePreset(asRecord(payload)) };
        case "deletePreset":
          return { ok: true, value: await service.deletePreset(String(asRecord(payload).id ?? "")) };
        case "clearLogs":
          return { ok: true, value: service.clearLogs() };
        default:
          return rpcFailure("port-switchboard/unknown-method", `Unknown Switchboard RPC method: ${String(method)}.`);
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      if (err instanceof SwitchboardError) return rpcFailure(err.code, err.message, err.details);
      return rpcFailure("port-switchboard/error", err instanceof Error ? err.message : String(err));
    }
  };
}

// src/host/tool.ts
var ACTIONS = ["status", "switch", "set_front", "ports", "start", "stop"];
function compactStatus(status) {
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
    ...status.lastError ? { lastError: { code: status.lastError.code, message: status.lastError.message } } : {}
  };
}
function buildSwitchboardTool(service) {
  return {
    name: TOOL_NAME,
    host: "independent",
    description: "Inspect or control this Host's fixed local TCP front door from dsh-port-switchboard (default 127.0.0.1:12480). Bookmarks, scripts, IDE, and tunnels point at the front-door address and never need to change when the target moves. Use action 'switch' to route new connections to another local port (for example '3000' in the morning, '5173' later); existing TCP connections keep their original target. Use 'set_front' with 'port' (and optional 'host') to move the front-door listener itself to a new address and persist it (default is 127.0.0.1:12480); if the new port is busy, the previous front door stays active. Use 'ports' to discover listening TCP ports on this machine, and 'start'/'stop' to control the front-door listener.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: [...ACTIONS],
          description: "status: current front door, target, health and stats. switch: move target for new connections. set_front: move the front-door address itself. ports: list local TCP listeners. start/stop: control front-door listener."
        },
        target: {
          type: "string",
          description: "Required for action 'switch': a port like '5173' or an address like '127.0.0.1:5173', 'localhost:3000', '[::1]:8888'."
        },
        host: {
          type: "string",
          description: "Optional bind address for action 'set_front' (defaults to the current front-door host, typically '127.0.0.1')."
        },
        port: {
          type: "integer",
          description: "Required for action 'set_front': the new front-door TCP port (1-65535)."
        },
        query: {
          type: "string",
          description: "Optional case-insensitive filter for action 'ports' matching port number, process name, or bind host."
        }
      },
      required: ["action"],
      additionalProperties: false
    },
    output: {
      schema: { type: "object", additionalProperties: true },
      render: (_args, value) => [{ type: "text", text: JSON.stringify(value, null, 2) }]
    },
    isConcurrencySafe: (args) => args?.action === "status" || args?.action === "ports",
    async execute(args) {
      const action = args?.action;
      try {
        if (action === "status") {
          return { ok: true, ...compactStatus(service.getStatus({ probe: true })) };
        }
        if (action === "switch") {
          if (typeof args.target !== "string" && typeof args.target !== "number") {
            return { ok: false, code: "INVALID_TARGET", message: 'action "switch" requires target (for example "5173" or "127.0.0.1:5173").' };
          }
          const status = await service.switchTarget(String(args.target));
          return { ok: true, ...compactStatus(status), switched: true };
        }
        if (action === "set_front") {
          if (typeof args.port !== "number") {
            return { ok: false, code: "INVALID_PORT", message: 'action "set_front" requires a numeric port (1-65535).' };
          }
          const status = await service.setFront({ port: args.port, ...args.host ? { host: args.host } : {} });
          return { ok: true, ...compactStatus(status), frontMoved: true };
        }
        if (action === "ports") {
          const result = await service.listPorts({ force: true });
          const query = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
          const matched = result.items.filter((l) => !query || String(l.port).includes(query) || String(l.process).toLowerCase().includes(query) || String(l.host).toLowerCase().includes(query));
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
              ...l.hint ? { hint: l.hint } : {}
            }))
          };
        }
        if (action === "start") {
          const status = await service.start();
          return { ok: status.running, ...compactStatus(status) };
        }
        if (action === "stop") {
          const status = await service.stop();
          return { ok: true, ...compactStatus(status) };
        }
        return { ok: false, code: "INVALID_ACTION", message: `Unknown action ${JSON.stringify(action)}; use one of ${ACTIONS.join(", ")}.` };
      } catch (err) {
        return {
          ...compactStatus(service.getStatus({ probe: false })),
          ok: false,
          code: err?.code || "SWITCHBOARD_ERROR",
          message: err instanceof Error ? err.message : String(err)
        };
      }
    }
  };
}

// src/host/index.ts
async function apply(ctx, config = {}) {
  const rowConfig = config && typeof config === "object" ? config : {};
  const profileCtx = ctx.get("profileContext");
  const profileName = typeof profileCtx?.name === "string" && profileCtx.name ? profileCtx.name : void 0;
  const service = new SwitchboardService({ config: rowConfig, ...profileName ? { profileName } : {} });
  ctx.effect(() => async () => {
    await service.dispose();
  }, "dsh-port-switchboard: tcp proxy lifecycle");
  ctx.effect(() => ctx.provide("portSwitchboard", service), "dsh-port-switchboard: service");
  try {
    await service.init();
  } catch (err) {
    ctx.logger?.warn?.(`dsh-port-switchboard: initialization warning: ${err instanceof Error ? err.message : String(err)}`);
  }
  ctx.inject(["connection", "webServer"], (scope) => {
    scope.connection.rpc.handle(RPC_CHANNEL, createRpcHandler(service));
  });
  ctx.inject(["tools"], (scope) => {
    scope.tools.register(buildSwitchboardTool(service));
  });
}
export {
  RPC_CHANNEL,
  SwitchboardProxy,
  SwitchboardService,
  apply
};
