/** Pure formatting and error-localization helpers shared by the Switchboard UI and unit tests. */

import type { ErrorInfo } from '../shared/protocol'
import { ApiError } from './api'
import type { LocaleKey, TranslateFn } from './types'

export function formatEndpoint(host: string, port: number): string {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]:${port}` : `${host}:${port}`
}

/** Browser-openable URL for a front-door bind address (wildcards map to loopback). */
export function frontBrowserUrl(host: string, port: number): string {
  const mapped = host === '0.0.0.0' || host === '*' ? '127.0.0.1' : host === '::' ? '::1' : host
  return `http://${formatEndpoint(mapped, port)}/`
}

/** True for local-only addresses (loopback IPv4/IPv6 or localhost). */
export function isLoopbackHost(host: string): boolean {
  const h = host.trim().toLowerCase()
  return h === 'localhost' || h === '::1' || h.startsWith('127.')
}

/** Canonical host key so 127.0.0.1, localhost and ::1 compare as the same target. */
export function canonicalHost(host: string): string {
  return isLoopbackHost(host) ? '127.0.0.1' : host.trim().toLowerCase()
}

export function sameEndpoint(a: { host: string; port: number }, b: { host: string; port: number }): boolean {
  return a.port === b.port && canonicalHost(a.host) === canonicalHost(b.host)
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${Math.floor(bytes)} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let idx = 0
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024
    idx++
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  if (totalSeconds < 60) return `${totalSeconds}s`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes < 60) return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const remMinutes = minutes % 60
  return `${hours}h ${remMinutes}m`
}

export function formatClock(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

const HINT_KEYS: Record<string, LocaleKey> = {
  frontend: 'hintFrontend',
  angular: 'hintAngular',
  vite: 'hintVite',
  backend: 'hintBackend',
  jupyter: 'hintJupyter',
  gradio: 'hintGradio',
  comfyui: 'hintComfyui',
  ollama: 'hintOllama',
  lmstudio: 'hintLmstudio',
  mysql: 'hintMysql',
  postgres: 'hintPostgres',
  redis: 'hintRedis',
  mongodb: 'hintMongodb',
}

export function hintKey(hint: string | null): LocaleKey | null {
  return hint && HINT_KEYS[hint] ? HINT_KEYS[hint] : null
}

/** Localize a structured Switchboard/Connection error into a concise message. */
export function describeError(error: unknown, t: TranslateFn): string {
  const err = error instanceof ApiError
    ? error
    : new ApiError(
      (error as Partial<ErrorInfo> | null)?.code || 'UNKNOWN',
      error instanceof Error ? error.message : String(error),
      (error as Partial<ErrorInfo> | null)?.details || {},
    )
  const details = err.details || {}
  const str = (key: string, fallback = ''): string => typeof details[key] === 'string' ? details[key] as string : fallback
  const keptSuffix = details.keptEndpoint ? t('keptNote', { kept: str('keptEndpoint') }) : ''

  switch (err.code) {
    case 'EADDRINUSE': {
      const ep = str('endpoint', '')
      if (details.keptEndpoint) return t('errEADDRINUSEKept', { endpoint: ep, kept: str('keptEndpoint') })
      if (ep) return t('errEADDRINUSE', { endpoint: ep })
      return t('errStartupRetryFallback')
    }
    case 'EACCES':
      return t('errEACCES', { endpoint: str('endpoint', err.message) }) + keptSuffix
    case 'EADDRNOTAVAIL':
      return t('errEADDRNOTAVAIL', { endpoint: str('endpoint', err.message) }) + keptSuffix
    case 'SELF_LOOP':
      return t('errSELF_LOOP', { port: String(details.port ?? '') })
    case 'INVALID_PORT':
      return t('errINVALID_PORT', { port: str('port') })
    case 'INVALID_HOST':
    case 'INVALID_ENDPOINT':
      return t('errINVALID_ENDPOINT')
    case 'INVALID_PRESET_NAME':
      return t('errINVALID_PRESET_NAME')
    case 'TOO_MANY_PRESETS':
      return t('errTOO_MANY_PRESETS')
    case 'port-switchboard/forbidden':
      return t('errForbidden')
    case 'TIMEOUT':
      return t('errTimeout')
    case 'TRANSPORT_ERROR':
      if (/abort|timeout/i.test(err.message)) return t('errTimeout')
      return t('errTransport', { detail: err.message })
    default:
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) return t('errTimeout')
      return err.message || t('errGeneric')
  }
}
