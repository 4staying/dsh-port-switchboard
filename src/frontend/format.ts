/** Pure formatting and error-localization helpers for the Switchboard panel. */

import { SwitchboardError, type ErrorInfo } from "../protocol/index.ts";
import { formatEndpoint, isLoopbackHost, sameEndpoint } from "../protocol/endpoints.ts";
import type { ListenerInfo, Preset } from "../protocol/types.ts";
import type { LocaleKey, Translator } from "./i18n.ts";

export { formatEndpoint, frontBrowserUrl, isLoopbackHost } from "../protocol/endpoints.ts";

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.floor(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes;
  let idx = -1;
  do {
    value /= 1024;
    idx += 1;
  } while (value >= 1024 && idx < units.length - 1);
  let text = value >= 100 ? value.toFixed(0) : value.toFixed(1);
  // Avoid rounding values like 1023.999 KB up to "1024.0 KB" instead of "1.0 MB".
  if (Number(text) >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
    text = value >= 100 ? value.toFixed(0) : value.toFixed(1);
  }
  return `${text} ${units[idx]}`;
}

/** Format a byte-per-second throughput rate with a /s unit suffix. */
export function formatRate(bytesPerSecond: number): string {
  return `${formatBytes(bytesPerSecond)}/s`;
}

/** Whether a preset chip should still append its port separately from the name. */
export function shouldShowPresetPort(name: string, port: number): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed === String(port)) return false;
  return !new RegExp(`(^|\\D)${port}$`).test(trimmed);
}

/** Whether a formatted client socket endpoint (host:port) belongs to this machine. */
export function isLoopbackClientEndpoint(endpoint: string): boolean {
  const colon = endpoint.lastIndexOf(":");
  if (colon <= 0) return false;
  let host = endpoint.slice(0, colon).trim();
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (host.toLowerCase().startsWith("::ffff:")) host = host.slice(7);
  return isLoopbackHost(host);
}

/** Secondary preset chip text: port for loopback targets, full endpoint for remote/LAN hosts. */
export function presetPortSuffix(host: string, port: number): string {
  return isLoopbackHost(host) ? String(port) : formatEndpoint(host, port);
}

const FALLBACK_PORT_HINTS: Record<number, string> = {
  3000: "frontend",
  3001: "frontend",
  4200: "angular",
  5173: "vite",
  5174: "vite",
  8000: "backend",
  8008: "backend",
  8080: "backend",
  8888: "jupyter",
  8889: "jupyter",
  7860: "gradio",
  8188: "comfyui",
  11434: "ollama",
  1234: "lmstudio",
  3306: "mysql",
  5432: "postgres",
  6379: "redis",
  27017: "mongodb",
};

/** Best human-friendly app label for a session's pinned target endpoint. */
export function sessionTargetAppName(
  targetHost: string,
  targetPort: number,
  presets: readonly Preset[],
  listeners: readonly ListenerInfo[],
  t: Translator,
): string | null {
  const ep = { host: targetHost, port: targetPort };
  for (const p of presets) {
    if (sameEndpoint(p, ep) && p.name.trim() && p.name.trim() !== String(targetPort)) {
      return p.name.trim();
    }
  }
  const isLocalTarget = isLoopbackHost(targetHost);
  const listener =
    listeners.find((l) => l.port === targetPort && l.isTarget) ??
    (isLocalTarget
      ? (listeners.find((l) => l.port === targetPort && isLoopbackHost(l.connectHost)) ??
        listeners.find((l) => l.port === targetPort))
      : listeners.find(
          (l) => l.port === targetPort && sameEndpoint({ host: l.connectHost, port: l.port }, ep),
        ));
  if (listener) {
    const hk = hintKey(listener.hint);
    if (hk && hk !== "hintFrontend" && hk !== "hintBackend") return t(hk);
    if (listener.process && listener.process !== "—") return listener.process;
    if (hk) return t(hk);
  }
  const fallbackHint = isLocalTarget ? FALLBACK_PORT_HINTS[targetPort] : undefined;
  if (fallbackHint) {
    const hk = hintKey(fallbackHint);
    if (hk) return t(hk);
  }
  return null;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return `${hours}h ${remMinutes}m`;
}

export function formatClock(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const HINT_KEYS: Record<string, LocaleKey> = {
  frontend: "hintFrontend",
  angular: "hintAngular",
  vite: "hintVite",
  backend: "hintBackend",
  jupyter: "hintJupyter",
  gradio: "hintGradio",
  comfyui: "hintComfyui",
  ollama: "hintOllama",
  lmstudio: "hintLmstudio",
  mysql: "hintMysql",
  postgres: "hintPostgres",
  redis: "hintRedis",
  mongodb: "hintMongodb",
};

export function hintKey(hint: string | null): LocaleKey | null {
  return hint && HINT_KEYS[hint] ? HINT_KEYS[hint] : null;
}

export function describeError(error: unknown, t: Translator): string {
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return t("errTimeout");
  }
  const raw =
    error instanceof SwitchboardError
      ? error
      : new SwitchboardError(
          (error as Partial<ErrorInfo> | null)?.code || "UNKNOWN",
          (error as Partial<ErrorInfo> | null)?.message || String(error),
          ((error as Partial<ErrorInfo> | null)?.details as Record<string, unknown>) || {},
        );
  const details = raw.details || {};
  const str = (key: string, fallback = ""): string =>
    typeof details[key] === "string" ? (details[key] as string) : fallback;
  const keptSuffix = details.keptEndpoint ? t("keptNote", { kept: str("keptEndpoint") }) : "";

  switch (raw.code) {
    case "EADDRINUSE": {
      const ep = str("endpoint", "");
      if (details.keptEndpoint) {
        return t("errEADDRINUSEKept", { endpoint: ep, kept: str("keptEndpoint") });
      }
      return t("errEADDRINUSE", {
        endpoint: ep || str("host", "127.0.0.1") + ":" + String(details.port ?? ""),
      });
    }
    case "EACCES":
      return t("errEACCES", { endpoint: str("endpoint", raw.message) }) + keptSuffix;
    case "EADDRNOTAVAIL":
      return t("errEADDRNOTAVAIL", { endpoint: str("endpoint", raw.message) }) + keptSuffix;
    case "SELF_LOOP":
      return t("errSELF_LOOP", { port: String(details.port ?? "") });
    case "INVALID_PORT":
      return t("errINVALID_PORT", { port: str("port") });
    case "INVALID_HOST":
    case "INVALID_ENDPOINT":
      return t("errINVALID_ENDPOINT");
    case "INVALID_PRESET_NAME":
      return t("errINVALID_PRESET_NAME");
    case "PRESET_CONFLICT":
      return t("errPRESET_CONFLICT");
    case "TOO_MANY_PRESETS":
      return t("errTOO_MANY_PRESETS");
    case "port-switchboard/forbidden":
      return t("errForbidden");
    case "TIMEOUT":
    case "TRANSPORT_TIMEOUT":
      return t("errTimeout");
    case "TRANSPORT_ERROR":
      if (/abort|timeout/i.test(raw.message)) return t("errTimeout");
      return t("errTransport", { detail: raw.message });
    default:
      return raw.message || t("errGeneric");
  }
}
