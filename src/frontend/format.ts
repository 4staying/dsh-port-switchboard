/** Pure formatting and error-localization helpers for the Switchboard panel. */

import {
  SwitchboardError,
  formatEndpoint,
  isLoopbackHost,
  type ErrorInfo,
} from "../protocol/index.ts";
import type { LocaleKey, Translator } from "./i18n.ts";

export { formatEndpoint, isLoopbackHost };

export function frontBrowserUrl(host: string, port: number): string {
  const mapped = host === "0.0.0.0" || host === "*" ? "127.0.0.1" : host === "::" ? "::1" : host;
  return `http://${formatEndpoint(mapped, port)}/`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.floor(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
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
  const raw =
    error instanceof SwitchboardError
      ? error
      : new SwitchboardError(
          (error as Partial<ErrorInfo> | null)?.code || "UNKNOWN",
          error instanceof Error ? error.message : String(error),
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
      if (raw instanceof Error && (raw.name === "TimeoutError" || raw.name === "AbortError")) {
        return t("errTimeout");
      }
      return raw.message || t("errGeneric");
  }
}
