/** Minimal structural types for the DSH browser context we use (no runtime DSH imports). */

import type { PortsResult, StatusSnapshot } from '../shared/protocol'
import type { en } from './locales'

export type LocaleKey = keyof typeof en

export type TranslateFn = (key: LocaleKey, params?: Record<string, unknown>) => string

export interface ClientConnectionLike {
  rpc: {
    call: (
      channel: string,
      endpoint: string,
      payload: unknown,
      signal?: AbortSignal,
    ) => Promise<{ ok: true; value: unknown } | { ok: false; error: { code: string; message: string; details?: Record<string, unknown> } }>
  }
}

export interface SwitchboardApi {
  status(signal?: AbortSignal): Promise<StatusSnapshot>
  ports(force?: boolean, signal?: AbortSignal): Promise<PortsResult>
  switchTarget(target: string, signal?: AbortSignal): Promise<StatusSnapshot>
  start(signal?: AbortSignal): Promise<StatusSnapshot>
  stop(signal?: AbortSignal): Promise<StatusSnapshot>
  setFront(input: { host?: string; port?: number | string }, signal?: AbortSignal): Promise<StatusSnapshot>
  setAutoStart(enabled: boolean, signal?: AbortSignal): Promise<StatusSnapshot>
  savePreset(input: { name: string; target: string; id?: string }, signal?: AbortSignal): Promise<StatusSnapshot>
  deletePreset(id: string, signal?: AbortSignal): Promise<StatusSnapshot>
  clearLogs(signal?: AbortSignal): Promise<StatusSnapshot>
}

export interface ClientContextLike {
  effect(callback: () => void | (() => void), label?: string): unknown
  get(name: string): unknown
  slots: {
    inject(key: string, callback: () => unknown): unknown
    register(options: Record<string, unknown>, component: unknown): () => void
  }
  locale: {
    register(ns: string, dicts: Record<string, Record<string, string>>): () => void
    bind(ns: string): (key: string, params?: Record<string, unknown>) => string
    subscribe(fn: () => void): () => void
  }
  layout?: {
    panelInfo?: {
      getSnapshot(): { activePanelId: string | null }
      subscribe(listener: () => void): () => void
    }
    selectPanel?(panelId: string | null): void
  }
}
