/** Best-effort cross-platform lookup of local TCP client process owners (bounded and cached). */

import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { promisify } from "node:util";
import { isLoopbackHost } from "../protocol/endpoints.ts";
import { MAX_TRACKED_SESSIONS_SNAPSHOT } from "../protocol/types.ts";
import { decodeProcAddress, resolveProcOwners } from "./discovery.ts";

const execFileAsync = promisify(execFile);

export interface ResolvedProcess {
  pid: number | null;
  process: string | null;
}

export interface ClientLookupTarget {
  /** Caller-defined opaque key returned in the result map. */
  key: string;
  /** Client-side local IP address (the peer address observed by the proxy). */
  host: string;
  /** Client-side local ephemeral port. */
  port: number;
  /** Destination IP of the client socket, as observed at accept time. */
  remoteHost?: string;
  /** Proxy-side local listening port for this connection. */
  remotePort?: number;
}

interface SocketTuple {
  localHost: string;
  localPort: number;
  remoteHost: string | null;
  remotePort: number | null;
}

export interface SocketOwnerRow extends SocketTuple {
  pid: number | null;
  command: string;
}

interface ProcConnection extends SocketTuple {
  remoteHost: string;
  remotePort: number;
  inode: string;
}

const MAX_BATCH_TARGETS = 48;
const POSITIVE_TTL_MS = 30_000;
const NEGATIVE_TTL_MS = 10_000;
const MIN_ATTEMPT_INTERVAL_MS = 1500;

/** Canonical IP/address text for comparisons (unwraps IPv4-mapped IPv6 and brackets). */
export function normalizeAddressText(host: string): string {
  let h = host.trim().toLowerCase();
  if (h.startsWith("[") && h.endsWith("]")) h = h.slice(1, -1);
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(h);
  if (mapped) return mapped[1]!;
  return h;
}

export function clientLookupKey(
  host: string,
  port: number,
  localPort?: number,
  localHost?: string,
): string {
  return `${normalizeAddressText(host)}|${port}|${normalizeAddressText(localHost ?? "")}|${localPort ?? 0}`;
}

/** Parse host:port or [v6]:port without throwing on malformed OS output. */
export function parseAddressPort(text: string): { host: string; port: number } | null {
  const raw = text.trim();
  const colon = raw.lastIndexOf(":");
  if (colon <= 0 || colon === raw.length - 1) return null;
  let host = raw.slice(0, colon);
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  const port = Number(raw.slice(colon + 1));
  if (!host || !Number.isInteger(port) || port < 0 || port > 65535) return null;
  return { host: normalizeAddressText(host), port };
}

/** Turn lsof's command field into a concise app/process label. */
export function cleanProcessName(raw: string): string | null {
  const trimmed = String(raw || "")
    .replace(/\.exe$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!trimmed || trimmed === "—") return null;
  const helper = /^(.*\S)\s+Helper(?:\s+\([^)]*\))?$/.exec(trimmed);
  const cleaned = (helper && helper[1] ? helper[1] : trimmed).slice(0, 64);
  return cleaned || null;
}

/** Parse `lsof -Fpcnt` rows (handles multiple file descriptors per process and IPv6 brackets). */
export function parseLsofTcpOwners(text: string): SocketOwnerRow[] {
  const rows: SocketOwnerRow[] = [];
  let pid: number | null = null;
  let command = "";
  for (const line of String(text || "").split("\n")) {
    if (line.length < 2) continue;
    const tag = line[0];
    const value = line.slice(1);
    if (tag === "p") {
      pid = /^\d+$/.test(value) ? Number(value) : null;
      command = "";
    } else if (tag === "c") {
      command = value;
    } else if (tag === "n") {
      const arrow = value.indexOf("->");
      const localPart = arrow === -1 ? value : value.slice(0, arrow);
      const remotePart = arrow === -1 ? null : value.slice(arrow + 2);
      const local = parseAddressPort(localPart);
      if (!local) continue;
      const remote = remotePart ? parseAddressPort(remotePart) : null;
      rows.push({
        pid,
        command,
        localHost: local.host,
        localPort: local.port,
        remoteHost: remote ? remote.host : null,
        remotePort: remote ? remote.port : null,
      });
    }
  }
  return rows;
}

/** Parse Linux /proc/net/tcp{,6} non-LISTEN rows. */
export function parseProcTcpConnections(text: string, isV6: boolean): ProcConnection[] {
  const out: ProcConnection[] = [];
  const lines = String(text || "").split("\n");
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i]!.trim().split(/\s+/);
    if (cols.length < 10 || cols[3] === "0A" || !/^[1-9]\d*$/.test(cols[9])) continue;
    const lsep = cols[1]!.lastIndexOf(":");
    const rsep = cols[2]!.lastIndexOf(":");
    if (lsep === -1 || rsep === -1) continue;
    const localHost = decodeProcAddress(cols[1]!.slice(0, lsep), isV6);
    const remoteHost = decodeProcAddress(cols[2]!.slice(0, rsep), isV6);
    const localPort = parseInt(cols[1]!.slice(lsep + 1), 16);
    const remotePort = parseInt(cols[2]!.slice(rsep + 1), 16);
    if (!localHost || !remoteHost || localPort <= 0) continue;
    out.push({
      localHost: normalizeAddressText(localHost),
      localPort,
      remoteHost: normalizeAddressText(remoteHost),
      remotePort,
      inode: cols[9]!,
    });
  }
  return out;
}

/** Parse Windows `netstat -ano -p tcp` output (all TCP states). */
export function parseNetstatTcpRows(text: string): SocketOwnerRow[] {
  const rows: SocketOwnerRow[] = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!/^TCP\s+/i.test(trimmed)) continue;
    const cols = trimmed.split(/\s+/);
    if (cols.length < 5) continue;
    const local = parseAddressPort(cols[1]!);
    const remote = parseAddressPort(cols[2]!);
    const pid = /^\d+$/.test(cols[4]!) ? Number(cols[4]) : null;
    if (!local) continue;
    rows.push({
      pid,
      command: "",
      localHost: local.host,
      localPort: local.port,
      remoteHost: remote ? remote.host : null,
      remotePort: remote ? remote.port : null,
    });
  }
  return rows;
}

function matchSockets<Row extends SocketTuple, Value>(
  targets: ClientLookupTarget[],
  rows: Row[],
  select: (row: Row) => Value | null,
): Map<string, Value> {
  const bySocket = new Map<string, ClientLookupTarget[]>();
  for (const t of targets) {
    const k = `${normalizeAddressText(t.host)}|${t.port}`;
    const list = bySocket.get(k);
    if (list) list.push(t);
    else bySocket.set(k, [t]);
  }
  const out = new Map<string, Value>();
  for (const row of rows) {
    const candidates = bySocket.get(`${normalizeAddressText(row.localHost)}|${row.localPort}`);
    if (!candidates) continue;
    const value = select(row);
    if (value === null) continue;
    for (const t of candidates) {
      if (out.has(t.key)) continue;
      if (t.remotePort !== undefined && row.remotePort !== t.remotePort) continue;
      if (
        t.remoteHost !== undefined &&
        normalizeAddressText(row.remoteHost ?? "") !== normalizeAddressText(t.remoteHost)
      )
        continue;
      out.set(t.key, value);
    }
  }
  return out;
}

export function matchClientOwnerRows(targets: ClientLookupTarget[], rows: SocketOwnerRow[]) {
  return matchSockets(targets, rows, ({ pid, command }) =>
    pid !== null && pid > 0 ? { pid, command } : null,
  );
}

function parseTasklistNames(text: string): Map<number, string> {
  const names = new Map<number, string>();
  for (const line of String(text || "").split(/\r?\n/)) {
    const m = /^"([^"]+)","(\d+)"/.exec(line.trim());
    if (m) names.set(Number(m[2]), m[1]!);
  }
  return names;
}

async function lookupWithLsof(
  targets: ClientLookupTarget[],
  signal?: AbortSignal,
): Promise<Map<string, ResolvedProcess>> {
  const args = ["-nP", ...targets.flatMap((t) => ["-iTCP:" + t.port]), "-Fpcnt"];
  // GUI-launched hosts may have a minimal PATH without /usr/sbin.
  const candidates =
    process.platform === "darwin"
      ? ["/usr/sbin/lsof", "/usr/bin/lsof", "lsof"]
      : ["lsof", "/usr/sbin/lsof", "/usr/bin/lsof"];
  let stdout = "";
  let ran = false;
  for (const bin of candidates) {
    try {
      const res = await execFileAsync(bin, args, {
        timeout: 2500,
        maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
        signal,
      });
      stdout = res.stdout;
      ran = true;
      break;
    } catch (err) {
      if (signal?.aborted) return new Map();
      if ((err as NodeJS.ErrnoException | null)?.code === "ENOENT") continue;
      // lsof exits non-zero when some selectors match nothing; partial stdout is still valid.
      const partial = (err as { stdout?: unknown } | null)?.stdout;
      if (typeof partial === "string") stdout = partial;
      ran = true;
      break;
    }
  }
  if (!ran) return new Map();
  const matched = matchClientOwnerRows(targets, parseLsofTcpOwners(stdout));
  const out = new Map<string, ResolvedProcess>();
  for (const [key, hit] of matched) {
    out.set(key, { pid: hit.pid, process: cleanProcessName(hit.command) });
  }
  return out;
}

async function lookupOnLinux(
  targets: ClientLookupTarget[],
  signal?: AbortSignal,
): Promise<Map<string, ResolvedProcess> | null> {
  const [tcp, tcp6] = await Promise.all([
    fs.readFile("/proc/net/tcp", "utf8").catch(() => null),
    fs.readFile("/proc/net/tcp6", "utf8").catch(() => null),
  ]);
  if (signal?.aborted) return new Map();
  if (tcp === null && tcp6 === null) return null;
  const sockets = [
    ...(tcp ? parseProcTcpConnections(tcp, false) : []),
    ...(tcp6 ? parseProcTcpConnections(tcp6, true) : []),
  ];
  return resolveProcClients(targets, sockets, resolveProcOwners);
}

/** Linux exposes socket inodes first. Only matching inodes need a PID lookup. */
export async function resolveProcClients(
  targets: ClientLookupTarget[],
  sockets: ProcConnection[],
  resolveOwners: typeof resolveProcOwners,
): Promise<Map<string, ResolvedProcess>> {
  const matchedInodes = matchSockets(targets, sockets, (row) => row.inode);
  if (matchedInodes.size === 0) return new Map();
  const owners = await resolveOwners(new Set(matchedInodes.values()));
  const out = new Map<string, ResolvedProcess>();
  for (const [key, inode] of matchedInodes) {
    const owner = owners.get(inode);
    if (owner) out.set(key, { pid: owner.pid, process: cleanProcessName(owner.process || "") });
  }
  return out;
}

async function lookupOnWindows(
  targets: ClientLookupTarget[],
  signal?: AbortSignal,
): Promise<Map<string, ResolvedProcess>> {
  let stdout = "";
  try {
    const res = await execFileAsync("netstat", ["-ano", "-p", "tcp"], {
      timeout: 3000,
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true,
      signal,
    });
    stdout = res.stdout;
  } catch (err) {
    const partial = (err as { stdout?: unknown } | null)?.stdout;
    if (typeof partial === "string") stdout = partial;
    else return new Map();
  }
  const matched = matchClientOwnerRows(targets, parseNetstatTcpRows(stdout));
  if (matched.size === 0) return new Map();
  const names = new Map<number, string>();
  try {
    const res = await execFileAsync("tasklist", ["/FO", "CSV", "/NH"], {
      timeout: 3000,
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true,
      signal,
    });
    for (const [pid, name] of parseTasklistNames(res.stdout)) names.set(pid, name);
  } catch {
    // Keep pid-only results when tasklist is unavailable.
  }
  const out = new Map<string, ResolvedProcess>();
  for (const [key, hit] of matched) {
    out.set(key, { pid: hit.pid, process: cleanProcessName(names.get(hit.pid) || "") });
  }
  return out;
}

export type ClientOwnerLookup = (
  targets: ClientLookupTarget[],
  signal?: AbortSignal,
) => Promise<Map<string, ResolvedProcess>>;

/** Default cross-platform lookup implementation; never throws for ordinary OS errors. */
export const defaultClientOwnerLookup: ClientOwnerLookup = async (targets, signal) => {
  if (!targets.length || signal?.aborted) return new Map();
  const eligible = targets.filter((t) => isLoopbackHost(normalizeAddressText(t.host)));
  if (!eligible.length) return new Map();
  const slice = eligible.slice(0, MAX_BATCH_TARGETS);
  if (process.platform === "win32") return lookupOnWindows(slice, signal);
  if (process.platform === "linux") {
    const proc = await lookupOnLinux(slice, signal);
    if (proc !== null) return proc;
  }
  return lookupWithLsof(slice, signal);
};

interface CacheEntry extends ResolvedProcess {
  expiresAt: number;
}

export interface ClientProcessResolverOptions {
  lookup?: ClientOwnerLookup;
  maxEntries?: number;
  minAttemptIntervalMs?: number;
  positiveTtlMs?: number;
  negativeTtlMs?: number;
}

/**
 * Non-blocking, single-flight cache in front of process lookup.
 * Status snapshots read `peek()` synchronously; OS queries run in the background.
 */
export class ClientProcessResolver {
  private readonly lookup: ClientOwnerLookup;
  private readonly maxEntries: number;
  private readonly minAttemptIntervalMs: number;
  private readonly positiveTtlMs: number;
  private readonly negativeTtlMs: number;
  private readonly entries = new Map<string, CacheEntry>();
  private inFlight: Promise<void> | null = null;
  private lastAttemptAt: number | null = null;
  private nextIndex = 0;
  private controller: AbortController | null = null;
  private disposed = false;

  constructor(options: ClientProcessResolverOptions = {}) {
    this.lookup = options.lookup ?? defaultClientOwnerLookup;
    this.maxEntries = Math.max(
      16,
      Math.min(2048, Math.floor(options.maxEntries ?? MAX_TRACKED_SESSIONS_SNAPSHOT)),
    );
    this.minAttemptIntervalMs = Math.max(
      0,
      options.minAttemptIntervalMs ?? MIN_ATTEMPT_INTERVAL_MS,
    );
    this.positiveTtlMs = Math.max(1000, options.positiveTtlMs ?? POSITIVE_TTL_MS);
    this.negativeTtlMs = Math.max(500, options.negativeTtlMs ?? NEGATIVE_TTL_MS);
  }

  peek(key: string): ResolvedProcess | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return { pid: entry.pid, process: entry.process };
  }

  /** Schedule background resolution for uncached loopback targets; returns immediately. */
  kick(targets: ClientLookupTarget[]): void {
    if (this.disposed || this.inFlight || !targets.length) return;
    const now = Date.now();
    if (this.lastAttemptAt !== null && now - this.lastAttemptAt < this.minAttemptIntervalMs) return;
    // Rotate through the full snapshot so expired misses cannot starve later sessions.
    const needed = new Map<string, ClientLookupTarget>();
    for (let i = 0; i < targets.length; i++) {
      const index = (this.nextIndex + i) % targets.length;
      const t = targets[index];
      if (!isLoopbackHost(normalizeAddressText(t.host))) continue;
      if (!needed.has(t.key) && !this.peek(t.key)) needed.set(t.key, t);
      if (needed.size === MAX_BATCH_TARGETS) {
        this.nextIndex = (index + 1) % targets.length;
        break;
      }
    }
    if (needed.size === 0) return;

    const batch = [...needed.values()];
    this.lastAttemptAt = now;
    const controller = new AbortController();
    this.controller = controller;
    this.inFlight = Promise.resolve()
      .then(() => this.lookup(batch, controller.signal))
      .then((found) => {
        if (this.disposed) return;
        const at = Date.now();
        for (const item of batch) {
          const hit = found.get(item.key);
          const resolved = Boolean(hit && (hit.process || hit.pid !== null));
          this.entries.set(item.key, {
            pid: hit?.pid ?? null,
            process: hit?.process ?? null,
            expiresAt: at + (resolved ? this.positiveTtlMs : this.negativeTtlMs),
          });
        }
        this.prune(at);
      })
      .catch(() => {
        if (this.disposed) return;
        const expiresAt = Date.now() + this.negativeTtlMs;
        for (const item of batch) {
          if (!this.peek(item.key)) {
            this.entries.set(item.key, { pid: null, process: null, expiresAt });
          }
        }
        this.prune(Date.now());
      })
      .finally(() => {
        this.inFlight = null;
        this.controller = null;
      });
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    this.controller?.abort();
    this.entries.clear();
    if (this.inFlight) await this.inFlight.catch(() => {});
  }

  private prune(now: number): void {
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(key);
    }
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }
}
