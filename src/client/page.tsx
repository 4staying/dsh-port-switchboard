/** Switchboard main-area management page. */

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { Preset, PortsResult, StatusSnapshot } from '../shared/protocol'
import { ApiError } from './api'
import { writeClipboard } from './clipboard'
import {
  describeError,
  formatBytes,
  formatClock,
  formatDuration,
  formatEndpoint,
  frontBrowserUrl,
  hintKey,
  isLoopbackHost,
  sameEndpoint,
} from './format'
import { IconChevron, IconCopy, IconEdit, IconExternal, IconRefresh, IconX } from './icons'
import type { SwitchboardApi, TranslateFn } from './types'

type Toast = { kind: 'success' | 'error' | 'info'; text: string; action?: { label: string; onClick: () => void } }

export interface PageProps {
  t: TranslateFn
  api: SwitchboardApi
  isActive: () => boolean
  subscribeActive?: (fn: () => void) => () => void
}

function Switch({ checked, onChange, label, disabled, title }: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
  title?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={title ?? label}
      disabled={disabled}
      className="psb-switch"
      onClick={() => onChange(!checked)}
    >
      <span className="psb-switch-thumb" />
    </button>
  )
}

function focusEl(el: HTMLElement | null): void {
  try { el?.focus({ preventScroll: true }) } catch { /* ignore */ }
}

export function SwitchboardPage(props: PageProps) {
  const { api, isActive } = props
  const t = props.t

  const [status, setStatus] = useState<StatusSnapshot | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [dismissedErrKey, setDismissedErrKey] = useState<string | null>(null)
  const [ports, setPorts] = useState<PortsResult | null>(null)
  const [portsError, setPortsError] = useState<string | null>(null)
  const [portsLoading, setPortsLoading] = useState(false)
  const [filter, setFilter] = useState('')
  const [targetDraft, setTargetDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [frontEditorOpen, setFrontEditorOpen] = useState(false)
  const [frontEditorError, setFrontEditorError] = useState<string | null>(null)
  const [presetFormOpen, setPresetFormOpen] = useState(false)
  const [presetName, setPresetName] = useState('')
  const [frontHostDraft, setFrontHostDraft] = useState('')
  const [frontPortDraft, setFrontPortDraft] = useState('')
  const [frontTouched, setFrontTouched] = useState(false)

  const targetInputRef = useRef<HTMLInputElement>(null)
  const filterInputRef = useRef<HTMLInputElement>(null)
  const frontPortRef = useRef<HTMLInputElement>(null)
  const frontEditBtnRef = useRef<HTMLButtonElement>(null)
  const presetBtnRef = useRef<HTMLButtonElement>(null)
  const mountedRef = useRef(true)
  const busyRef = useRef(false)
  const lastMutationDoneAtRef = useRef(0)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const statusRef = useRef<StatusSnapshot | null>(null)
  const portsLoadingRef = useRef(false)
  const statusSeqRef = useRef(0)
  const lastAppliedSeqRef = useRef(0)

  statusRef.current = status
  portsLoadingRef.current = portsLoading

  const showToast = useCallback((next: Toast, durationMs = 3600): void => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast(next)
    const timeout = next.action ? 7000 : next.kind === 'error' ? 10000 : durationMs
    toastTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setToast(null)
    }, timeout)
  }, [])

  const applyStatusIfFresh = useCallback((seq: number, next: StatusSnapshot): void => {
    if (seq < lastAppliedSeqRef.current) return
    lastAppliedSeqRef.current = seq
    setStatus(next)
    setStatusError(null)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  // Keep front-door draft inputs synced when user is not editing.
  useEffect(() => {
    if (!status || frontTouched || frontEditorOpen) return
    setFrontHostDraft(status.front.host)
    setFrontPortDraft(String(status.front.configuredPort))
  }, [status, frontTouched, frontEditorOpen])

  // Focus and select the port digits as soon as the front-door editor opens.
  useEffect(() => {
    if (!frontEditorOpen) return undefined
    const timer = setTimeout(() => {
      frontPortRef.current?.focus()
      frontPortRef.current?.select()
    }, 0)
    return () => clearTimeout(timer)
  }, [frontEditorOpen])

  // Status polling while the panel is visible and active; never races with in-flight mutations.
  useEffect(() => {
    let disposed = false
    let inFlight = false
    const tick = async (force = false): Promise<void> => {
      if (disposed || inFlight || document.hidden || !isActive()) return
      if (busyRef.current && !force) return
      inFlight = true
      const seq = ++statusSeqRef.current
      const startedAt = Date.now()
      try {
        const next = await api.status()
        if (!disposed && startedAt >= lastMutationDoneAtRef.current && (!busyRef.current || force)) {
          applyStatusIfFresh(seq, next)
        }
      } catch (err) {
        if (!disposed) setStatusError(describeError(err, t))
      } finally {
        inFlight = false
      }
    }
    void tick(true)
    const timer = setInterval(() => { void tick(false) }, 1000)
    const onVisibility = (): void => { if (!document.hidden) void tick(true) }
    document.addEventListener('visibilitychange', onVisibility)
    const unsubActive = props.subscribeActive?.(() => { void tick(true) })
    return () => {
      disposed = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      unsubActive?.()
    }
  }, [api, applyStatusIfFresh, isActive, props.subscribeActive, t])

  const loadPorts = useCallback(async (force = false): Promise<void> => {
    if (portsLoadingRef.current) return
    portsLoadingRef.current = true
    setPortsLoading(true)
    try {
      const result = await api.ports(force)
      if (!mountedRef.current) return
      setPorts(result)
      setPortsError(null)
    } catch (err) {
      if (mountedRef.current) setPortsError(describeError(err, t))
    } finally {
      portsLoadingRef.current = false
      if (mountedRef.current) setPortsLoading(false)
    }
  }, [api, t])

  useEffect(() => {
    void loadPorts(false)
  }, [loadPorts])

  const refreshStatusQuiet = useCallback(async (signal?: AbortSignal): Promise<void> => {
    const seq = ++statusSeqRef.current
    try {
      const next = await api.status(signal)
      if (mountedRef.current) {
        applyStatusIfFresh(seq, next)
      }
    } catch { /* next interval retries */ }
  }, [api, applyStatusIfFresh])

  /**
   * Shared mutation runner: 12s timeout, race guard with polling, structured feedback.
   * `checkLastError: true` is reserved for operations that start the listener (`start` or save+start).
   */
  const runMutation = useCallback(async (
    fn: (signal: AbortSignal) => Promise<StatusSnapshot>,
    opts?: {
      checkLastError?: boolean
      inlineTarget?: 'front' | 'none'
      formatResult?: (next: StatusSnapshot, prev: StatusSnapshot | null) => { kind: Toast['kind']; text: string } | null
      onSuccess?: (next: StatusSnapshot) => void
    },
  ): Promise<StatusSnapshot | null> => {
    if (busyRef.current) return null
    const prev = statusRef.current
    statusSeqRef.current += 1 // invalidate any in-flight poll snapshot
    busyRef.current = true
    setBusy(true)
    setFrontEditorError(null)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast(null)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12_000)
    try {
      const next = await fn(controller.signal)
      if (!mountedRef.current) return next
      applyStatusIfFresh(statusSeqRef.current, next)

      const lastErr = opts?.checkLastError && next.lastError ? next.lastError : null
      if (lastErr) {
        const msg = describeError(lastErr, t)
        if (opts?.inlineTarget === 'front' && frontEditorOpen && !next.startupRetrying) {
          setFrontEditorError(msg)
        } else if (!next.startupRetrying) {
          // When startupRetrying is true, the top amber auto-recovery banner already explains it.
          showToast({ kind: 'error', text: msg })
        } else if (opts?.inlineTarget === 'front') {
          // Front address was saved; listener is auto-retrying in background — close editor and show amber banner.
          opts.onSuccess?.(next)
        }
      } else {
        if (next.warningCode === 'PERSIST_FAILED') {
          const text = opts?.formatResult?.(next, prev)
          showToast({ kind: 'error', text: text?.text ?? t('persistWarningBanner') }, 7000)
        } else {
          const feedback = opts?.formatResult?.(next, prev)
          if (feedback) showToast({ kind: feedback.kind, text: feedback.text })
        }
        opts?.onSuccess?.(next)
      }

      // Refresh ports quietly on target/port changes.
      api.ports(false).then((res) => { if (mountedRef.current) setPorts(res) }).catch(() => {})
      return next
    } catch (err) {
      if (mountedRef.current) {
        const msg = controller.signal.aborted
          ? t('errTimeout')
          : describeError(err, t)
        if (opts?.inlineTarget === 'front') setFrontEditorError(msg)
        else showToast({ kind: 'error', text: msg }, 6500)
        void refreshStatusQuiet()
      }
      return null
    } finally {
      clearTimeout(timer)
      if (mountedRef.current) {
        lastMutationDoneAtRef.current = Date.now()
        busyRef.current = false
        setBusy(false)
      }
    }
  }, [api, applyStatusIfFresh, frontEditorOpen, refreshStatusQuiet, showToast, t])

  const doSwitch = useCallback(async (raw: string): Promise<void> => {
    const value = raw.trim()
    if (!value) {
      targetInputRef.current?.focus()
      targetInputRef.current?.select()
      return
    }
    await runMutation(
      (signal) => api.switchTarget(value, signal),
      {
        checkLastError: false,
        formatResult: (next) => {
          if (next.warningCode === 'PERSIST_FAILED') {
            return { kind: 'error', text: t('targetAppliedPersistFailed') }
          }
          if (!next.running) {
            return { kind: 'info', text: t('switchSavedWhileStopped', { target: next.target.endpoint }) }
          }
          return {
            kind: 'success',
            text: t('switchSuccess', { front: next.front.endpoint, target: next.target.endpoint }),
          }
        },
        onSuccess: () => setTargetDraft((cur) => (cur.trim() === value ? '' : cur)),
      },
    )
  }, [api, runMutation, t])

  const closeFrontEditor = useCallback((restoreFocus = true): void => {
    setFrontEditorOpen(false)
    setFrontEditorError(null)
    setFrontTouched(false)
    if (restoreFocus) focusEl(frontEditBtnRef.current)
  }, [])

  const closePresetForm = useCallback((restoreFocus = true): void => {
    setPresetFormOpen(false)
    setPresetName('')
    if (restoreFocus) focusEl(presetBtnRef.current)
  }, [])

  // Global keyboard shortcuts scoped to when this panel is active and no modal/dialog is open.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!isActive() || document.hidden || e.defaultPrevented || e.isComposing || e.keyCode === 229) return
      const el = e.target as HTMLElement | null
      if (el?.closest?.('[role="dialog"], [role="menu"]')) return

      if (e.key === 'Escape') {
        if (helpOpen) { setHelpOpen(false); focusEl(el); return }
        if (frontEditorOpen) { closeFrontEditor(true); return }
        if (presetFormOpen) { closePresetForm(true); return }
        const active = document.activeElement
        if (active === filterInputRef.current) { setFilter(''); (active as HTMLElement).blur(); return }
        if (active === targetInputRef.current) { (active as HTMLElement).blur(); return }
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (document.querySelector('[aria-modal="true"]')) return
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      // Do not steal focus away from open inline forms when focus is on one of their buttons.
      const inForm = frontEditorOpen || presetFormOpen

      const key = e.key.toLowerCase()
      if (key === 't' && !inForm) {
        e.preventDefault()
        targetInputRef.current?.focus()
        targetInputRef.current?.select()
      } else if (key === '/' && !inForm) {
        e.preventDefault()
        filterInputRef.current?.focus()
        filterInputRef.current?.select()
      } else if (key === 'r' && !inForm && !portsLoadingRef.current) {
        e.preventDefault()
        void loadPorts(true)
      } else if (e.key === '?' && !inForm) {
        e.preventDefault()
        setHelpOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closeFrontEditor, closePresetForm, frontEditorOpen, helpOpen, isActive, loadPorts, presetFormOpen])

  const filteredListeners = useMemo(() => {
    const list = ports?.items ?? []
    const q = filter.trim().toLowerCase()
    if (!q) return list
    return list.filter((l) => {
      const hk = hintKey(l.hint)
      const hintText = hk ? t(hk).toLowerCase() : ''
      return String(l.port).includes(q)
        || l.process.toLowerCase().includes(q)
        || l.host.toLowerCase().includes(q)
        || hintText.includes(q)
    })
  }, [ports, filter, t])

  const onCopy = async (text: string): Promise<void> => {
    const ok = await writeClipboard(text)
    showToast(ok ? { kind: 'success', text: t('copied') } : { kind: 'error', text: t('copyFailed') })
  }

  /** Save front door via UI; if listener is currently stopped, start it too so "applies immediately" holds. */
  const submitFrontEdit = (override?: { host: string; port: number }): void => {
    const isReset = Boolean(override)
    const host = override ? override.host : frontHostDraft.trim()
    const rawPort = override ? String(override.port) : frontPortDraft.trim()
    const portNum = override ? override.port : Number(rawPort)
    if (!/^\d+$/.test(rawPort) || !Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      setFrontEditorError(t('errINVALID_PORT', { port: rawPort }))
      focusEl(frontPortRef.current)
      return
    }
    if (!host) {
      setFrontEditorError(t('errINVALID_ENDPOINT'))
      return
    }
    const wasRunning = Boolean(statusRef.current?.running)
    void runMutation(
      async (signal) => {
        const saved = await api.setFront({ host, port: portNum }, signal)
        if (!wasRunning || !saved.running) {
          return api.start(signal)
        }
        return saved
      },
      {
        checkLastError: true,
        inlineTarget: 'front',
        formatResult: (next, prev) => {
          if (next.warningCode === 'PERSIST_FAILED') {
            return { kind: 'error', text: t('frontSavedPersistFailed', { endpoint: next.front.endpoint }) }
          }
          if (next.lastError && !next.startupRetrying) {
            return null
          }
          if (isReset) {
            return { kind: 'success', text: t('resetDefaultSuccess', { endpoint: next.front.endpoint }) }
          }
          const oldEp = prev?.front.endpoint
          if (oldEp && oldEp !== next.front.endpoint) {
            return { kind: 'info', text: t('frontSaveSuccessWithOld', { endpoint: next.front.endpoint, old: oldEp }) }
          }
          return { kind: 'success', text: t('frontSaveSuccess', { endpoint: next.front.endpoint }) }
        },
        onSuccess: (next) => {
          setFrontTouched(false)
          setFrontHostDraft(next.front.host)
          setFrontPortDraft(String(next.front.configuredPort))
          closeFrontEditor(true)
        },
      },
    )
  }

  const onApplyFront = (e: FormEvent, override?: { host: string; port: number }): void => {
    e.preventDefault()
    submitFrontEdit(override)
  }

  const onSavePreset = (e: FormEvent): void => {
    e.preventDefault()
    const name = presetName.trim()
    if (!status || !name || busyRef.current) return
    const targetStr = formatEndpoint(status.target.host, status.target.port)
    void runMutation(
      (signal) => api.savePreset({ name, target: targetStr }, signal),
      {
        checkLastError: false,
        formatResult: () => ({ kind: 'success', text: t('presetSavedMsg', { name }) }),
        onSuccess: () => closePresetForm(true),
      },
    )
  }

  const onDeletePreset = (preset: Preset): void => {
    void runMutation(
      (signal) => api.deletePreset(preset.id, signal),
      {
        checkLastError: false,
        onSuccess: () => {
          showToast({
            kind: 'info',
            text: t('deletedPresetMsg', { name: preset.name }),
            action: {
              label: t('undo'),
              onClick: () => {
                void runMutation(
                  (signal) => api.savePreset({
                    id: preset.id,
                    name: preset.name,
                    target: formatEndpoint(preset.host, preset.port),
                  }, signal),
                  { checkLastError: false },
                )
              },
            },
          })
        },
      },
    )
  }

  const healthTag = !status || !status.running
    ? null
    : status.target.health === 'reachable'
      ? <span className="psb-tag psb-tag-success">{t('healthReachable')}</span>
      : status.target.health === 'unreachable'
        ? <span className="psb-tag psb-tag-warning">{t('healthUnreachable')}</span>
        : <span className="psb-tag psb-tag-neutral">{t('healthUnknown')}</span>

  const browserUrl = status
    ? frontBrowserUrl(status.front.host, status.front.port)
    : 'http://127.0.0.1:12480/'

  const isDefaultFront = Boolean(status && status.front.host === '127.0.0.1' && status.front.configuredPort === 12480)
  const draftFrontNonLoopback = !isLoopbackHost(frontHostDraft)

  return (
    <div className="psb-page">
      <div className="psb-container">
        <div className="psb-head">
          <div className="psb-head-left">
            <h1 className="psb-title">{t('title')}</h1>
            <p className="psb-subtitle">{t('subtitle')}</p>
          </div>
          <div className="psb-head-actions">
            <button
              type="button"
              className="psb-btn psb-btn-sm psb-btn-outline"
              onClick={() => setHelpOpen((v) => !v)}
              aria-expanded={helpOpen}
              aria-controls="psb-shortcut-help"
            >
              <span className="psb-kbd" aria-hidden="true">?</span>
              {t('shortcuts')}
            </button>
            <div className="psb-status-toggle">
              <span className={`psb-dot ${status?.running ? 'psb-dot-ok' : 'psb-dot-idle'}`} aria-hidden="true" />
              <span aria-hidden="true">{!status ? t('statusLoading') : status.running ? t('running') : t('stopped')}</span>
              <Switch
                checked={Boolean(status?.running)}
                disabled={busy || !status}
                label={t('frontDoorSwitchLabel')}
                title={status?.running ? t('stop') : t('start')}
                onChange={(next) => {
                  void runMutation(
                    (signal) => (next ? api.start(signal) : api.stop(signal)),
                    {
                      checkLastError: next,
                      formatResult: next
                        ? (s) => (s.running ? { kind: 'success' as const, text: `${t('running')} · ${s.front.endpoint}` } : null)
                        : () => ({ kind: 'info' as const, text: t('stopped') }),
                    },
                  )
                }}
              />
            </div>
            {!status ? (
              <button
                type="button"
                className="psb-btn psb-btn-sm psb-btn-primary"
                disabled
              >
                {t('statusLoading')}
              </button>
            ) : !status.running && (
              <button
                type="button"
                className="psb-btn psb-btn-sm psb-btn-primary"
                disabled={busy}
                onClick={() => void runMutation((signal) => api.start(signal), {
                  checkLastError: true,
                  formatResult: (s) => (s.running ? { kind: 'success', text: `${t('running')} · ${s.front.endpoint}` } : null),
                })}
              >
                {t('start')}
              </button>
            )}
          </div>
        </div>

        {helpOpen && (
          <div className="psb-card" role="region" aria-label={t('shortcuts')} id="psb-shortcut-help">
            <div className="psb-card-head">
              <h2 className="psb-card-title">{t('shortcuts')}</h2>
              <button type="button" className="psb-btn psb-btn-sm psb-btn-ghost" onClick={() => setHelpOpen(false)}>{t('dismiss')}</button>
            </div>
            <div className="psb-kbd-grid">
              <div className="psb-kbd-item"><span className="psb-kbd">t</span><span>{t('kbdTarget')}</span></div>
              <div className="psb-kbd-item"><span className="psb-kbd">/</span><span>{t('kbdFilter')}</span></div>
              <div className="psb-kbd-item"><span className="psb-kbd">r</span><span>{t('kbdRefresh')}</span></div>
              <div className="psb-kbd-item"><span className="psb-kbd">Enter</span><span>{t('kbdEnter')}</span></div>
              <div className="psb-kbd-item"><span className="psb-kbd">Esc</span><span>{t('kbdEsc')}</span></div>
              <div className="psb-kbd-item"><span className="psb-kbd">?</span><span>{t('kbdHelp')}</span></div>
            </div>
          </div>
        )}

        {statusError && (
          <div className="psb-banner psb-banner-error" role="alert">
            <div className="psb-banner-text">{statusError}</div>
            <div className="psb-banner-actions">
              <button type="button" className="psb-btn psb-btn-sm psb-btn-outline" onClick={() => void refreshStatusQuiet()}>{t('retry')}</button>
            </div>
          </div>
        )}

        {/* Listener status banner: amber while auto-retrying, error once retry budget is exhausted or stopped. */}
        {(() => {
          const errKey = status?.lastError ? `${status.lastError.code}:${status.lastError.message}` : null
          if (!status?.lastError || status.running || (errKey && errKey === dismissedErrKey)) return null
          return status.startupRetrying ? (
            <div className="psb-banner psb-banner-warn" role="status">
              <div className="psb-banner-text">{t('autoRetryHint', { port: status.front.configuredPort })}</div>
            </div>
          ) : (
            <div className="psb-banner psb-banner-error" role="alert">
              <div className="psb-banner-text">
                <strong>{t('frontBannerTitle')}</strong>{' — '}{describeError(status.lastError, t)}
                {status.lastError.code === 'EADDRINUSE' && ` ${t('autoRetryExhausted', { endpoint: formatEndpoint(status.front.host, status.front.configuredPort) })}`}
              </div>
              <div className="psb-banner-actions">
                <button
                  type="button"
                  className="psb-btn psb-btn-sm psb-btn-outline"
                  disabled={busy}
                  onClick={() => void runMutation((signal) => api.start(signal), {
                    checkLastError: true,
                    formatResult: (s) => (s.running ? { kind: 'success', text: `${t('running')} · ${s.front.endpoint}` } : null),
                  })}
                >
                  {t('retry')}
                </button>
                <button
                  type="button"
                  className="psb-icon-btn"
                  aria-label={t('dismiss')}
                  title={t('dismiss')}
                  onClick={() => { if (errKey) setDismissedErrKey(errKey) }}
                >
                  <IconX size={13} />
                </button>
              </div>
            </div>
          )
        })()}

        {status?.warning && status.warningCode !== 'PERSIST_FAILED' && (
          <div className="psb-banner psb-banner-warn" role="status">
            <div className="psb-banner-text">{status.warning}</div>
          </div>
        )}
        {status?.warning && status.warningCode === 'PERSIST_FAILED' && (
          <div className="psb-banner psb-banner-warn" role="status">
            <div className="psb-banner-text">{t('persistWarningBanner')}</div>
          </div>
        )}
        {status && !isLoopbackHost(status.front.host) && (
          <div className="psb-banner psb-banner-warn" role="status">
            <div className="psb-banner-text">{t('frontSecurityHint')}</div>
          </div>
        )}
        {toast && (
          <div className={`psb-banner psb-toast-banner ${toast.kind === 'error' ? 'psb-banner-error' : toast.kind === 'success' ? 'psb-banner-success' : 'psb-banner-info'}`} role={toast.kind === 'error' ? 'alert' : 'status'}>
            <div className="psb-banner-text">{toast.text}</div>
            <div className="psb-banner-actions">
              {toast.action && (
                <button type="button" className="psb-btn psb-btn-sm psb-btn-primary" onClick={() => { const fn = toast.action?.onClick; setToast(null); fn?.() }}>
                  {toast.action.label}
                </button>
              )}
              <button type="button" className="psb-icon-btn" aria-label={t('dismiss')} onClick={() => setToast(null)}><IconX size={13} /></button>
            </div>
          </div>
        )}

        {/* Hero route card */}
        <section className="psb-card" aria-label={t('title')}>
          <div className="psb-flow">
            <div className="psb-node">
              <div className="psb-node-label">
                <span>{t('frontDoor')}</span>
                <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  {!status && <span className="psb-tag psb-tag-outline">{t('statusLoading')}</span>}
                  {status && !status.running && <span className="psb-tag psb-tag-outline">{t('stopped')}</span>}
                  {status && !isLoopbackHost(status.front.host) && <span className="psb-tag psb-tag-warning">{t('nonLoopbackFrontTag')}</span>}
                  <span className="psb-tag psb-tag-info">{isDefaultFront ? t('defaultEditable') : t('customizedTag')}</span>
                </span>
              </div>
              <div className="psb-node-addr psb-mono">{status?.front.endpoint ?? '—'}</div>
              <div className="psb-node-sub">{t('frontDoorCaption')}</div>
              <div className="psb-node-actions">
                <button
                  ref={frontEditBtnRef}
                  type="button"
                  className="psb-btn psb-btn-sm psb-btn-outline"
                  aria-expanded={frontEditorOpen}
                  aria-controls="psb-front-editor"
                  onClick={() => {
                    if (frontEditorOpen) {
                      closeFrontEditor(true)
                    } else {
                      setFrontHostDraft(status?.front.host ?? '127.0.0.1')
                      setFrontPortDraft(String(status?.front.configuredPort ?? 12480))
                      setFrontTouched(false)
                      setFrontEditorError(null)
                      setFrontEditorOpen(true)
                    }
                  }}
                >
                  <IconEdit size={13} />{t('editFrontDoor')}
                </button>
                <button type="button" className="psb-btn psb-btn-sm psb-btn-ghost" disabled={!status} onClick={() => { if (status) void onCopy(status.front.endpoint) }}>
                  <IconCopy size={13} />{t('copy')}
                </button>
                <button type="button" className="psb-btn psb-btn-sm psb-btn-ghost" disabled={!status} onClick={() => void onCopy(browserUrl)}>
                  <IconCopy size={13} />{t('copyUrl')}
                </button>
                {status?.running ? (
                  <a className="psb-btn psb-btn-sm psb-btn-ghost" href={browserUrl} target="_blank" rel="noopener noreferrer">
                    <IconExternal size={13} />{t('openBrowser')}
                  </a>
                ) : (
                  <button type="button" className="psb-btn psb-btn-sm psb-btn-ghost" disabled title={t('stopped')}>
                    <IconExternal size={13} />{t('openBrowser')}
                  </button>
                )}
              </div>
            </div>

            <div className="psb-flow-arrow" aria-hidden="true">
              <span className="psb-flow-arrow-label">{t('newConnections')}</span>
              <svg width="28" height="24" viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12h20M17 6l6 6-6 6" />
              </svg>
            </div>

            <div className="psb-node psb-node-target">
              <div className="psb-node-label">
                <span>{t('target')}</span>
                <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  {status && status.target.checkedAt > 0 && (
                    <span style={{ fontWeight: 400, color: 'var(--dsw-alias-label-caption)' }}>{t('lastProbe', { time: formatClock(status.target.checkedAt) })}</span>
                  )}
                  {healthTag}
                </span>
              </div>
              <div className="psb-node-addr psb-mono">{status?.target.endpoint ?? '—'}</div>
              <div className="psb-node-sub">{t('targetCaption')}</div>
              {status && !isLoopbackHost(status.target.host) && (
                <div className="psb-node-sub">{t('nonLoopbackTargetHint')}</div>
              )}
              {status?.running && status.target.health === 'unreachable' && (
                <div className="psb-node-sub">{t('targetUnreachableHint')}</div>
              )}
            </div>
          </div>

          {frontEditorOpen && (
            <form id="psb-front-editor" onSubmit={(e) => onApplyFront(e)} className="psb-section-row">
              <div className="psb-front-form">
                <div className="psb-field" style={{ flex: '1 1 150px' }}>
                  <label className="psb-field-label" htmlFor="psb-front-host-inline">{t('frontHostLabel')}</label>
                  <div className="psb-input-wrap">
                    <input
                      id="psb-front-host-inline"
                      className="psb-input psb-mono"
                      value={frontHostDraft}
                      spellCheck={false}
                      autoComplete="off"
                      onChange={(e) => { setFrontHostDraft(e.target.value); setFrontTouched(true); setFrontEditorError(null) }}
                    />
                  </div>
                </div>
                <div className="psb-field" style={{ flex: '0 1 130px' }}>
                  <label className="psb-field-label" htmlFor="psb-front-port-inline">{t('frontPortLabel')}</label>
                  <div className="psb-input-wrap">
                    <input
                      id="psb-front-port-inline"
                      ref={frontPortRef}
                      className="psb-input psb-mono"
                      value={frontPortDraft}
                      inputMode="numeric"
                      autoComplete="off"
                      onChange={(e) => { setFrontPortDraft(e.target.value); setFrontTouched(true); setFrontEditorError(null) }}
                    />
                  </div>
                </div>
                <button type="submit" className="psb-btn psb-btn-primary" disabled={busy}>
                  {status?.running ? t('save') : t('saveAndStart')}
                </button>
                <button
                  type="button"
                  className="psb-btn psb-btn-ghost"
                  disabled={busy}
                  onClick={() => closeFrontEditor(true)}
                >
                  {t('cancel')}
                </button>
                {!isDefaultFront && status && (
                  <button
                    type="button"
                    className="psb-btn psb-btn-ghost"
                    disabled={busy}
                    title="127.0.0.1:12480"
                    onClick={(e) => onApplyFront(e, { host: '127.0.0.1', port: 12480 })}
                  >
                    {t('resetDefaultFront')}
                  </button>
                )}
              </div>
              {draftFrontNonLoopback && (
                <div className="psb-banner psb-banner-warn" role="status">
                  <div className="psb-banner-text">{t('frontSecurityHint')}</div>
                </div>
              )}
              {frontEditorError && (
                <div className="psb-banner psb-banner-error" role="alert">
                  <div className="psb-banner-text">{frontEditorError}</div>
                </div>
              )}
              <p className="psb-card-desc">{t('frontEditHint')}</p>
            </form>
          )}

          <div className="psb-divider" />

          <form
            className="psb-section-row"
            onSubmit={(e) => { e.preventDefault(); void doSwitch(targetDraft) }}
          >
            <label className="psb-row-label" htmlFor="psb-target-input">
              <span>{t('switchLabel')}</span>
            </label>
            <div className="psb-switch-row">
              <div className="psb-input-wrap">
                <input
                  id="psb-target-input"
                  ref={targetInputRef}
                  className="psb-input psb-mono"
                  value={targetDraft}
                  placeholder={t('targetPlaceholder')}
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(e) => setTargetDraft(e.target.value)}
                />
                <span className="psb-kbd" aria-hidden="true">t</span>
              </div>
              <button type="submit" className="psb-btn psb-btn-primary" disabled={busy}>{t('switchButton')}</button>
            </div>
          </form>

          {status && (
            <div className="psb-section-row">
              <div className="psb-row-label">
                <span>{t('presets')}</span>
              </div>
              <div className="psb-chips">
                {status.presets.map((p) => {
                  const isCurrent = sameEndpoint(p, status.target)
                  return (
                    <span key={p.id} className="psb-chip" data-active={isCurrent ? 'true' : 'false'}>
                      <button
                        type="button"
                        className="psb-chip-btn"
                        disabled={busy}
                        aria-pressed={isCurrent}
                        title={formatEndpoint(p.host, p.port)}
                        onClick={() => { if (!isCurrent) void doSwitch(formatEndpoint(p.host, p.port)) }}
                      >
                        <span className="psb-chip-name" title={p.name}>{p.name}</span>
                        {p.name !== String(p.port) && <span className="psb-chip-port">{p.port}</span>}
                      </button>
                      <button
                        type="button"
                        className="psb-chip-del"
                        aria-label={`${t('deletePreset')}: ${p.name}`}
                        title={t('deletePreset')}
                        disabled={busy}
                        onClick={() => onDeletePreset(p)}
                      >
                        <IconX size={11} />
                      </button>
                    </span>
                  )
                })}
                <button
                  ref={presetBtnRef}
                  type="button"
                  className="psb-btn psb-btn-sm psb-btn-ghost"
                  onClick={() => (presetFormOpen ? closePresetForm(true) : setPresetFormOpen(true))}
                  aria-expanded={presetFormOpen}
                  aria-controls="psb-preset-form"
                >
                  + {t('savePreset')}
                </button>
              </div>
              {presetFormOpen && (
                <form id="psb-preset-form" onSubmit={onSavePreset} className="psb-switch-row" style={{ marginTop: 4 }}>
                  <div className="psb-input-wrap">
                    <input
                      className="psb-input"
                      value={presetName}
                      placeholder={t('presetNamePlaceholder')}
                      aria-label={t('presetNameLabel')}
                      maxLength={24}
                      autoFocus
                      onChange={(e) => setPresetName(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="psb-btn psb-btn-sm psb-btn-primary" disabled={busy || !presetName.trim()}>{t('save')}</button>
                  <button type="button" className="psb-btn psb-btn-sm psb-btn-ghost" disabled={busy} onClick={() => closePresetForm(true)}>{t('cancel')}</button>
                </form>
              )}
            </div>
          )}

          {status && status.recentTargets.length > 0 && (
            <div className="psb-section-row" style={{ gap: 6 }}>
              <div className="psb-row-label"><span>{t('recent')}</span></div>
              <div className="psb-chips">
                {status.recentTargets.map((r) => {
                  const isCurrent = sameEndpoint(r, status.target)
                  return (
                    <button
                      key={`${r.host}:${r.port}`}
                      type="button"
                      className="psb-btn psb-btn-sm psb-btn-outline psb-mono"
                      disabled={busy || isCurrent}
                      onClick={() => void doSwitch(formatEndpoint(r.host, r.port))}
                    >
                      {formatEndpoint(r.host, r.port)}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </section>

        {/* Stats strip */}
        <div className="psb-stats">
          <div className="psb-stat">
            <span className="psb-stat-label">{t('statsActive')}</span>
            <span className="psb-stat-value psb-mono">{status?.stats.activeConnections ?? 0}</span>
            <span className="psb-stat-sub">
              {!status
                ? t('statusLoading')
                : !status.running
                  ? t('stopped')
                  : status.stats.pendingConnections > 0
                    ? t('statsPending', { n: status.stats.pendingConnections })
                    : t('running')}
            </span>
          </div>
          <div className="psb-stat">
            <span className="psb-stat-label">{t('statsSessions')}</span>
            <span className="psb-stat-value psb-mono">{status?.stats.acceptedTotal ?? 0}</span>
            <span className="psb-stat-sub">{t('statsFailed', { n: status?.stats.failedTotal ?? 0 })}</span>
          </div>
          <div className="psb-stat">
            <span className="psb-stat-label">↑ {t('statsUp')}</span>
            <span className="psb-stat-value psb-mono">{formatBytes(status?.stats.bytesUp ?? 0)}</span>
          </div>
          <div className="psb-stat">
            <span className="psb-stat-label">↓ {t('statsDown')}</span>
            <span className="psb-stat-value psb-mono">{formatBytes(status?.stats.bytesDown ?? 0)}</span>
          </div>
        </div>

        {/* Ports + Connections */}
        <div className="psb-body-grid">
          <section className="psb-card" aria-label={t('localPorts')}>
            <div className="psb-card-head">
              <div className="psb-card-title-wrap">
                <h2 className="psb-card-title">{t('localPorts')}</h2>
                {ports && <span className="psb-tag psb-tag-neutral">{ports.total}</span>}
              </div>
              <div className="psb-card-actions">
                <button type="button" className="psb-btn psb-btn-sm psb-btn-ghost" disabled={portsLoading} onClick={() => void loadPorts(true)} title={t('refresh')}>
                  <IconRefresh size={13} />
                  {portsLoading ? t('scanning') : t('refresh')}
                </button>
              </div>
            </div>
            <p className="psb-card-desc">{t('localPortsDesc')}{ports?.scannedAt ? ` · ${t('scannedAt', { time: formatClock(ports.scannedAt) })}` : ''}</p>
            <div className="psb-input-wrap">
              <input
                ref={filterInputRef}
                className="psb-input"
                value={filter}
                placeholder={t('filterPlaceholder')}
                aria-label={t('filterPlaceholder')}
                onChange={(e) => setFilter(e.target.value)}
              />
              {filter && (
                <button type="button" className="psb-icon-btn" aria-label={t('filterClear')} onClick={() => setFilter('')}><IconX size={12} /></button>
              )}
              <span className="psb-kbd" aria-hidden="true">/</span>
            </div>
            {portsError && (
              <div className="psb-banner psb-banner-warn"><div className="psb-banner-text">{portsError}</div></div>
            )}
            {ports?.truncated && <p className="psb-card-desc">{t('portsTruncated')}</p>}
            <div className="psb-list">
              {!ports && portsLoading ? (
                <div className="psb-empty"><span>{t('scanning')}</span></div>
              ) : filteredListeners.length === 0 ? (
                <div className="psb-empty">
                  <span>{filter ? t('noPortsMatch') : t('noPorts')}</span>
                  {filter && <button type="button" className="psb-btn psb-btn-sm psb-btn-outline" onClick={() => setFilter('')}>{t('clearFilter')}</button>}
                </div>
              ) : filteredListeners.map((l) => {
                const hk = hintKey(l.hint)
                const targetEp = formatEndpoint(l.connectHost, l.port)
                return (
                  <div key={`${l.port}-${l.connectHost}-${l.pid ?? ''}`} className="psb-port-row" data-target={l.isTarget ? 'true' : 'false'}>
                    <div className="psb-port-main">
                      <div className="psb-port-line1">
                        <span className="psb-port-num psb-mono">{l.port}</span>
                        {hk && <span className="psb-tag psb-tag-info">{t(hk)}</span>}
                        {l.isTarget && <span className="psb-tag psb-tag-success">{t('currentTarget')}</span>}
                        {l.isFrontDoor && <span className="psb-tag psb-tag-neutral">{t('frontDoorBadge')}</span>}
                        {!l.loopbackOnly && <span className="psb-tag psb-tag-warning" title={l.host}>{t('nonLoopbackBadge')}</span>}
                      </div>
                      <span className="psb-port-proc" title={`${l.process} · ${l.host}`}>
                        {l.process}{l.pid !== null ? ` · PID ${l.pid}` : ''} · <span className="psb-mono">{l.host}</span>
                      </span>
                    </div>
                    {l.isFrontDoor ? (
                      <span className="psb-tag psb-tag-outline">—</span>
                    ) : (
                      <button
                        type="button"
                        className={`psb-btn psb-btn-sm ${l.isTarget ? 'psb-btn-ghost' : 'psb-btn-outline'}`}
                        disabled={busy || l.isTarget}
                        onClick={() => void doSwitch(targetEp)}
                      >
                        {l.isTarget ? t('currentTarget') : t('usePort')}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </section>

          <section className="psb-card" aria-label={t('connections')}>
            <div className="psb-card-head">
              <div className="psb-card-title-wrap">
                <h2 className="psb-card-title">{t('connections')}</h2>
                <span className="psb-tag psb-tag-neutral">{status?.stats.activeConnections ?? 0}</span>
              </div>
            </div>
            <p className="psb-card-desc">{t('connectionsDesc')}</p>
            <div className="psb-conn-list">
              {!status || status.sessions.length === 0 ? (
                <div className="psb-empty">
                  <span>{t('noConnections', { endpoint: status?.front.endpoint ?? '127.0.0.1:12480' })}</span>
                </div>
              ) : [...status.sessions].reverse().map((s) => {
                const isOldTarget = s.targetPort !== status.target.port || s.targetHost !== status.target.host
                const isOldListenPort = Boolean(s.listenPort && status.front.port && s.listenPort !== status.front.port)
                return (
                  <div key={s.id} className="psb-conn-row">
                    <div className="psb-conn-top">
                      <span className="psb-mono" style={{ fontWeight: 600 }}>#{s.id}</span>
                      <span style={{ color: 'var(--dsw-alias-label-tertiary)' }}>{formatDuration(Date.now() - s.openedAt)}</span>
                    </div>
                    <div className="psb-conn-route psb-mono">
                      <span>{s.client}</span>
                      <span aria-hidden="true">→</span>
                      <span style={{ color: 'var(--dsw-alias-label-primary)' }}>{s.target}</span>
                      {isOldListenPort && <span className="psb-tag psb-tag-info">{t('fromOldPortTag', { port: s.listenPort })}</span>}
                      {isOldTarget && <span className="psb-tag psb-tag-warning">{t('pinnedTag')}</span>}
                    </div>
                    <div className="psb-conn-meta psb-mono">
                      <span>↑ {formatBytes(s.bytesUp)}</span>
                      <span>↓ {formatBytes(s.bytesDown)}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        {/* Advanced settings */}
        <section className="psb-card">
          <button
            type="button"
            className="psb-adv-toggle"
            aria-expanded={advancedOpen}
            aria-controls="psb-advanced-body"
            onClick={() => setAdvancedOpen((v) => !v)}
          >
            <span className="psb-card-title-wrap" style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
              <span className="psb-card-title">{t('advanced')}</span>
              <span className="psb-card-desc">{t('advancedDesc')}</span>
            </span>
            <IconChevron size={16} open={advancedOpen} />
          </button>

          {advancedOpen && (
            <div id="psb-advanced-body" className="psb-section-row">
              <div className="psb-divider" />
              <div className="psb-pref-row">
                <div className="psb-pref-text">
                  <span className="psb-pref-title psb-mono">{status?.front.endpoint ?? '127.0.0.1:12480'}</span>
                  <span className="psb-pref-desc">{t('frontEditHint')}</span>
                </div>
                <button
                  type="button"
                  className="psb-btn psb-btn-outline"
                  disabled={busy || isDefaultFront || !status}
                  title="127.0.0.1:12480"
                  onClick={(e) => onApplyFront(e, { host: '127.0.0.1', port: 12480 })}
                >
                  {t('resetDefaultFront')}
                </button>
              </div>

              <div className="psb-divider" />

              <div className="psb-pref-row">
                <div className="psb-pref-text">
                  <span className="psb-pref-title">{t('autoStartLabel')}</span>
                  <span className="psb-pref-desc">{t('autoStartDesc')}</span>
                </div>
                <Switch
                  checked={status?.autoStart ?? true}
                  disabled={busy || !status}
                  label={t('autoStartLabel')}
                  onChange={(next) => {
                    void runMutation((signal) => api.setAutoStart(next, signal), { checkLastError: false })
                  }}
                />
              </div>

              <div className="psb-divider" />

              <div className="psb-section-row">
                <div className="psb-card-head">
                  <h3 className="psb-card-title">{t('activity')}</h3>
                  <button
                    type="button"
                    className="psb-btn psb-btn-sm psb-btn-ghost"
                    onClick={() => void runMutation((signal) => api.clearLogs(signal), { checkLastError: false })}
                  >
                    {t('clearLogs')}
                  </button>
                </div>
                <div className="psb-logs psb-mono">
                  {!status || status.logs.length === 0 ? (
                    <div className="psb-empty">{t('noLogs')}</div>
                  ) : [...status.logs].reverse().map((log, idx) => (
                    <div key={`${log.time}-${idx}`} className="psb-log-line">
                      <span className="psb-log-time">{formatClock(log.time)}</span>
                      <span className={`psb-log-msg ${log.level === 'error' ? 'psb-log-error' : log.level === 'warn' ? 'psb-log-warn' : ''}`}>{log.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        <p className="psb-note">{t('l4Note')}</p>
      </div>
    </div>
  )
}
