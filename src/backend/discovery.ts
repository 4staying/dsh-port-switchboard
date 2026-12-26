/** Local TCP listener discovery using /proc, lsof, or netstat without native addons. */

import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { promisify } from "node:util";
import { connectHost } from "../protocol/endpoints.ts";

const execFileAsync = promisify(execFile);
const LISTEN_STATE = "0A";

/** Well-known local development ports mapped to a short hint key (UI localizes). */
export const KNOWN_PORT_HINTS = new Map<number, string>([
  [3000, "frontend"],
  [3001, "frontend"],
  [4200, "angular"],
  [5173, "vite"],
  [5174, "vite"],
  [8000, "backend"],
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
  [27017, "mongodb"],
]);

interface RawListener {
  host: string;
  port: number;
  pid: number | null;
  process: string;
}

export interface ScannedListener extends RawListener {
  connectHost: string;
  hint: string | null;
}

export interface ScanResult {
  listeners: ScannedListener[];
  source: string;
  error: string | null;
  scannedAt: number;
}

function hostRank(host: string): number {
  if (host === "127.0.0.1" || host === "::1") return 0;
  if (host === "0.0.0.0" || host === "::") return 1;
  return 2;
}

/** Decode a hex IP address from /proc/net/tcp (little-endian IPv4 and per-word IPv6). */
export function decodeProcAddress(hex: string, isV6: boolean): string {
  if (!isV6 && hex.length === 8) {
    const b = [6, 4, 2, 0].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return `${b[0]}.${b[1]}.${b[2]}.${b[3]}`;
  }
  if (isV6 && hex.length === 32) {
    const bytes: number[] = [];
    for (let i = 0; i < 32; i += 8) {
      bytes.push(
        parseInt(hex.slice(i + 6, i + 8), 16),
        parseInt(hex.slice(i + 4, i + 6), 16),
        parseInt(hex.slice(i + 2, i + 4), 16),
        parseInt(hex.slice(i, i + 2), 16),
      );
    }
    const mapped =
      bytes.slice(0, 10).every((b) => b === 0) && bytes[10] === 0xff && bytes[11] === 0xff;
    if (mapped) return `${bytes[12]}.${bytes[13]}.${bytes[14]}.${bytes[15]}`;
    const groups: string[] = [];
    for (let i = 0; i < 16; i += 2) groups.push(((bytes[i] << 8) | bytes[i + 1]).toString(16));
    return compressIPv6(groups);
  }
  return "";
}

function compressIPv6(groups: string[]): string {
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

/** Parse the contents of /proc/net/tcp or /proc/net/tcp6 for LISTEN sockets. */
export function parseProcNetTcp(
  text: string,
  isV6: boolean,
): Array<{ host: string; port: number; inode: string }> {
  const out: Array<{ host: string; port: number; inode: string }> = [];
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

/** Build inode -> { pid, process } from /proc/<pid>/fd symlinks (best effort under PID namespaces). */
export async function resolveProcOwners(
  wantedInodes: Set<string>,
): Promise<Map<string, { pid: number | null; process: string | null }>> {
  const owners = new Map<string, { pid: number | null; process: string | null }>();
  if (!wantedInodes.size) return owners;
  let entries: string[];
  try {
    entries = await fs.readdir("/proc");
  } catch {
    return owners;
  }
  const pids = entries.filter((e) => /^\d+$/.test(e));
  const remaining = new Set(wantedInodes);
  let cursor = 0;
  const worker = async (): Promise<void> => {
    while (remaining.size && cursor < pids.length) {
      const pidText = pids[cursor++];
      const pid = Number(pidText);
      let fds: string[];
      try {
        fds = await fs.readdir(`/proc/${pidText}/fd`);
      } catch {
        continue;
      }
      const matched: string[] = [];
      for (const fd of fds) {
        if (!remaining.size) break;
        try {
          const target = await fs.readlink(`/proc/${pidText}/fd/${fd}`);
          const m = /^socket:\[(\d+)\]$/.exec(target);
          if (m && remaining.delete(m[1])) matched.push(m[1]);
        } catch {
          // fd closed mid-scan or no permission.
        }
      }
      if (matched.length > 0) {
        let name = "—";
        try {
          name = (await fs.readFile(`/proc/${pidText}/comm`, "utf8")).trim() || "—";
        } catch {
          try {
            const cmd = (await fs.readFile(`/proc/${pidText}/cmdline`, "utf8")).split("\0")[0];
            name = cmd ? cmd.split("/").pop() || "—" : "—";
          } catch {
            /* keep placeholder */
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

/** Parse `lsof -Fpcnt` output. */
export function parseLsofFieldOutput(text: string): RawListener[] {
  const rows: RawListener[] = [];
  let pid: number | null = null;
  let process = "—";
  let ipv6 = false;
  for (const line of String(text || "").split("\n")) {
    if (!line) continue;
    const tag = line[0];
    const value = line.slice(1);
    if (tag === "p") pid = /^\d+$/.test(value) ? Number(value) : null;
    else if (tag === "c") process = value.replace(/\.exe$/i, "") || "—";
    else if (tag === "t") ipv6 = value === "IPv6";
    else if (tag === "n") {
      const raw = value.trim();
      const colon = raw.lastIndexOf(":");
      if (colon === -1) continue;
      let host = raw.slice(0, colon);
      const port = Number(raw.slice(colon + 1));
      if (!Number.isInteger(port) || port <= 0 || port > 65535) continue;
      if (host === "*") host = ipv6 ? "::" : "0.0.0.0";
      else if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
      rows.push({ host, port, pid, process });
    }
  }
  return rows;
}

/** Parse Windows `netstat -ano` output. */
export function parseNetstatWindows(text: string): RawListener[] {
  const rows: RawListener[] = [];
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
    rows.push({ host, port, pid, process: "—" });
  }
  return rows;
}

async function readProcListeners(): Promise<RawListener[] | null> {
  const [tcp, tcp6] = await Promise.all([
    fs.readFile("/proc/net/tcp", "utf8").catch(() => ""),
    fs.readFile("/proc/net/tcp6", "utf8").catch(() => ""),
  ]);
  const raw = [...parseProcNetTcp(tcp, false), ...parseProcNetTcp(tcp6, true)];
  if (!raw.length && !tcp && !tcp6) return null;
  const inodes = new Set(raw.map((r) => r.inode));
  const owners = await resolveProcOwners(inodes);
  return raw.map((r) => {
    const owner = owners.get(r.inode);
    return { host: r.host, port: r.port, pid: owner?.pid ?? null, process: owner?.process || "—" };
  });
}

async function readLsofListeners(): Promise<RawListener[]> {
  const { stdout } = await execFileAsync("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fpcnt"], {
    timeout: 5000,
    maxBuffer: 8 * 1024 * 1024,
  });
  return parseLsofFieldOutput(stdout);
}

async function readNetstatListeners(): Promise<RawListener[]> {
  const { stdout } = await execFileAsync("netstat", ["-ano"], {
    timeout: 5000,
    maxBuffer: 8 * 1024 * 1024,
  });
  const rows = parseNetstatWindows(stdout);
  try {
    const { stdout: tasks } = await execFileAsync("tasklist", ["/FO", "CSV", "/NH"], {
      timeout: 5000,
      maxBuffer: 8 * 1024 * 1024,
    });
    const names = new Map<number, string>();
    for (const line of tasks.split(/\r?\n/)) {
      const m = /^"([^"]+)","(\d+)"/.exec(line);
      if (m) names.set(Number(m[2]), m[1].replace(/\.exe$/i, ""));
    }
    for (const row of rows) {
      if (row.pid !== null && names.has(row.pid)) row.process = names.get(row.pid) || "—";
    }
  } catch {
    /* tasklist is best effort */
  }
  return rows;
}

/** Scan TCP listeners on this machine (deduplicated, wildcard hosts mapped to connectable loopback). */
export async function scanListeners(
  options: { excludePorts?: Iterable<number>; platform?: string } = {},
): Promise<ScanResult> {
  const platform = options.platform || process.platform;
  const excluded = new Set(options.excludePorts || []);
  let raw: RawListener[] | null = null;
  let source = platform;
  let error: string | null = null;

  try {
    if (platform === "linux") {
      raw = await readProcListeners();
      source = "/proc/net/tcp";
    }
    if (raw === null && platform === "win32") {
      source = "netstat";
      raw = await readNetstatListeners();
    }
    if (raw === null) {
      source = "lsof";
      raw = await readLsofListeners();
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
    raw = [];
  }

  const chosen = new Map<string, ScannedListener>();
  for (const item of raw) {
    if (item.port <= 0 || excluded.has(item.port)) continue;
    const processName = (item.process || "—").replace(/\.exe$/i, "") || "—";
    // One process can serve distinct applications on the same port at different addresses.
    let destination: string;
    try {
      destination = connectHost(item.host);
    } catch {
      // An incomplete OS record must not hide all other listeners.
      continue;
    }
    const key = `${item.port}|${destination}|${item.pid ?? processName}`;
    const prev = chosen.get(key);
    if (!prev || hostRank(item.host) < hostRank(prev.host)) {
      chosen.set(key, {
        host: item.host,
        connectHost: destination,
        port: item.port,
        pid: item.pid,
        process: processName,
        hint: KNOWN_PORT_HINTS.get(item.port) || null,
      });
    }
  }

  const listeners = [...chosen.values()].sort(
    (a, b) =>
      a.port - b.port ||
      String(a.process).localeCompare(String(b.process)) ||
      a.host.localeCompare(b.host),
  );

  return { listeners, source, error, scannedAt: Date.now() };
}
