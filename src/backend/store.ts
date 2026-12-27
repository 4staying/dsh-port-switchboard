/** Atomic JSON persistence for Switchboard state. Never throws on load. */

import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Endpoint, Preset, RecentTarget } from "../protocol/types.ts";
import { connectHost, normalizeHost, validatePort } from "../protocol/endpoints.ts";

export const DEFAULT_PRESETS: readonly Preset[] = Object.freeze([
  { id: "preset-3000", name: "3000", host: "127.0.0.1", port: 3000 },
  { id: "preset-5173", name: "Vite", host: "127.0.0.1", port: 5173 },
  { id: "preset-8888", name: "Jupyter", host: "127.0.0.1", port: 8888 },
]);

export interface PersistedState {
  version: 1;
  front: Endpoint | null;
  target: Endpoint | null;
  autoStart: boolean;
  presets: Preset[];
  recentTargets: RecentTarget[];
}

export interface StateDefaults {
  front: Endpoint;
  target: Endpoint;
  autoStart?: boolean;
}

export interface LoadResult {
  state: PersistedState;
  warning: string | null;
}

function defaultState(defaults: StateDefaults): PersistedState {
  return {
    version: 1,
    front: { ...defaults.front },
    target: { ...defaults.target },
    autoStart: defaults.autoStart ?? true,
    presets: DEFAULT_PRESETS.map((p) => ({ ...p })),
    recentTargets: [],
  };
}

function cleanEndpoint(value: unknown, useConnectHost: boolean): Endpoint | null {
  if (!value || typeof value !== "object") return null;
  const obj = value as Record<string, unknown>;
  try {
    const port = validatePort(obj.port);
    const rawHost = typeof obj.host === "string" && obj.host ? obj.host : "127.0.0.1";
    const host = useConnectHost ? connectHost(rawHost) : normalizeHost(rawHost);
    return { host, port };
  } catch {
    return null;
  }
}

/** Sanitize persisted JSON into a valid state object, dropping invalid entries. */
export function sanitizeState(raw: unknown, defaults: StateDefaults): PersistedState {
  const base = defaultState(defaults);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const obj = raw as Record<string, unknown>;
  const front = cleanEndpoint(obj.front, false) || defaults.front;
  const target = cleanEndpoint(obj.target, true) || defaults.target;

  let presets: Preset[] = base.presets;
  if (Array.isArray(obj.presets)) {
    const seen = new Set<string>();
    presets = [];
    for (const item of obj.presets.slice(0, 32)) {
      const ep = cleanEndpoint(item, true);
      if (!ep) continue;
      const nameRaw =
        item && typeof item === "object" ? (item as Record<string, unknown>).name : undefined;
      const idRaw =
        item && typeof item === "object" ? (item as Record<string, unknown>).id : undefined;
      const name =
        typeof nameRaw === "string" && nameRaw.trim()
          ? nameRaw.trim().slice(0, 40)
          : String(ep.port);
      const id =
        typeof idRaw === "string" && idRaw.trim()
          ? idRaw.slice(0, 64)
          : `preset-${ep.port}-${presets.length}`;
      if (seen.has(id)) continue;
      seen.add(id);
      // Migrate built-in presets saved by older versions whose names duplicated the port.
      const cleanName =
        (id === "preset-5173" && name === "Vite 5173") ||
        (id === "preset-8888" && name === "Jupyter 8888")
          ? id === "preset-5173"
            ? "Vite"
            : "Jupyter"
          : name;
      presets.push({ id, name: cleanName, host: ep.host, port: ep.port });
    }
  }

  const recentTargets: RecentTarget[] = [];
  if (Array.isArray(obj.recentTargets)) {
    const seen = new Set<string>();
    for (const item of obj.recentTargets.slice(0, 12)) {
      const ep = cleanEndpoint(item, true);
      if (!ep) continue;
      const key = `${ep.host}:${ep.port}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const usedAt =
        item &&
        typeof item === "object" &&
        typeof (item as Record<string, unknown>).usedAt === "number"
          ? ((item as Record<string, unknown>).usedAt as number)
          : 0;
      recentTargets.push({ host: ep.host, port: ep.port, usedAt });
    }
  }

  return {
    version: 1,
    front,
    target,
    autoStart: typeof obj.autoStart === "boolean" ? obj.autoStart : base.autoStart,
    presets,
    recentTargets: recentTargets.slice(0, 8),
  };
}

export class StateStore {
  readonly filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  /** Load state, quarantining a corrupt file and never throwing. */
  async load(defaults: StateDefaults): Promise<LoadResult> {
    let text: string;
    try {
      text = await fs.readFile(this.filePath, "utf8");
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code;
      if (code === "ENOENT") return { state: defaultState(defaults), warning: null };
      return {
        state: defaultState(defaults),
        warning: `Could not read saved state at ${this.filePath}: ${err instanceof Error ? err.message : String(err)}. Using defaults.`,
      };
    }
    try {
      return { state: sanitizeState(JSON.parse(text), defaults), warning: null };
    } catch (err) {
      let kept = false;
      try {
        await fs.rename(this.filePath, `${this.filePath}.invalid`);
        kept = true;
      } catch {
        /* keep going with defaults even if quarantine fails */
      }
      return {
        state: defaultState(defaults),
        warning: `Saved state at ${this.filePath} was invalid (${err instanceof Error ? err.message : String(err)}). Using defaults${kept ? " and kept the old file as .invalid" : ""}.`,
      };
    }
  }

  /** Persist a snapshot atomically; writes are serialized so rapid switches never interleave. */
  save(state: PersistedState): Promise<void> {
    const payload = `${JSON.stringify(state, null, 2)}\n`;
    const run = this.writeQueue.then(async () => {
      const dir = path.dirname(this.filePath);
      await fs.mkdir(dir, { recursive: true });
      // Old and new plugin instances may briefly coexist in the same process.
      const tmp = path.join(dir, `.${path.basename(this.filePath)}.${randomUUID()}.tmp`);
      try {
        await fs.writeFile(tmp, payload, { encoding: "utf8", mode: 0o600, flag: "wx" });
        await fs.rename(tmp, this.filePath);
      } catch (err) {
        await fs.rm(tmp, { force: true }).catch(() => {});
        throw err;
      }
    });
    this.writeQueue = run.catch(() => {});
    return run;
  }

  flush(): Promise<void> {
    return this.writeQueue;
  }
}
