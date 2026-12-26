/** Switchboard main-area management page. */

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { PortsResult, StatusSnapshot } from '../shared/protocol'
import { writeClipboard } from './clipboard'
import { describeError, formatBytes, formatClock, formatDuration, formatEndpoint, frontBrowserUrl, hintKey } from './format'
import { IconChevron, IconCopy, IconEdit, IconExternal, IconRefresh, IconX } from './icons'
import type { SwitchboardApi, TranslateFn } from './types'

type Toast = { kind: 'success' | 'error' | 'info'; text: string }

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

export function SwitchboardPage(props: PageProps) {
  const { api, isActive } = props
  const t = props.t

  const [status, setStatus] = useState<StatusSnapshot | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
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
  const [presetFormOpen, setPresetFormOpen] = useState(false)
  const [presetName, setPresetName] = useState('')
  const [frontHostDraft, setFrontHostDraft] = useState('')
  const [frontPortDraft, setFrontPortDraft] = useState('')
  const [frontTouched, setFrontTouched] = useState(false)

  const targetInputRef = useRef<HTMLInputElement>(null)
  const filterInputRef = useRef<HTMLInputElement>(null)
  const frontPortRef = useRef<HTMLInputElement>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  // Keep front-door draft inputs synced unless the user is actively editing them.
  useEffect(() => {
    if (!status || frontTouched || frontEditorOpen) return
    setFrontHostDraft(status.front.host)
    setFrontPortDraft(String(status.front.configuredPort))
  }, [status, frontTouched, frontEditorOpen])

  // Focus and select the port digits as soon as the front-door editor opens.
  useEffect(() => {
    if (frontEditorOpen) {
      setFrontTouched(false)
      const timer = setTimeout(() => {
        frontPortRef.current?.focus()
        frontPortRef.current?.select()
      }, 0)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [frontEditorOpen])

  // Auto-dismiss success/info toasts; error toasts stay until dismissed or next action.
  useEffect(() => {
    if (!toast || toast.kind === 'error') return
    const timer = setTimeout(() => { if (mountedRef.current) setToast(null) }, 3200)
    return () => clearTimeout(timer)
  }, [toast])

  // Status polling while the panel is visible and active.
  useEffect(() => {
    let disposed = false
    let inFlight = false
    const tick = async (): Promise<void> => {
      if (disposed || inFlight || document.hidden || !isActive()) return
      inFlight = true
      try {
        const next = await api.status()
        if (!disposed) {
          setStatus(next)
          setStatusError(null)
        }
      } catch (err) {
        if (!disposed) setStatusError(describeError(err, t))
      } finally {
        inFlight = false
      }
    }
    void tick()
    const timer = setInterval(() => { void tick() }, 1000)
    const onVisibility = (): void => { if (!document.hidden) void tick() }
    document.addEventListener('visibilitychange', onVisibility)
    const unsubActive = props.subscribeActive?.(() => { void tick() })
    return () => {
      disposed = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      unsubActive?.()
    }
  }, [api, isActive, props.subscribeActive, t])

  const loadPorts = useCallback(async (force = false): Promise<void> => {
    setPortsLoading(true)
    try {
      const result = await api.ports(force)
      if (!mountedRef.current) return
      setPorts(result)
      setPortsError(null)
    } catch (err) {
      if (mountedRef.current) setPortsError(describeError(err, t))
    } finally {
      if (mountedRef.current) setPortsLoading(false)
    }
  }, [api, t])

  useEffect(() => {
    void loadPorts(false)
  }, [loadPorts])

  const refreshStatusQuiet = useCallback(async (): Promise<void> => {
    try {
      const next = await api.status()
      if (mountedRef.current) {
        setStatus(next)
        setStatusError(null)
      }
    } catch { /* next interval retries */ }
  }, [api])

  const refreshPortsQuiet = useCallback((): void => {
    api.ports(false).then((res) => { if (mountedRef.current) setPorts(res) }).catch(() => {})
  }, [api])

  const runMutation = useCallback(async (
    fn: () => Promise<StatusSnapshot>,
    opts?: { success?: (next: StatusSnapshot) => string | null; onSuccess?: (next: StatusSnapshot) => void },
  ): Promise<StatusSnapshot | null> => {
    setBusy(true)
    setToast(null)
    try {
      const next = await fn()
      if (!mountedRef.current) return next
      setStatus(next)
      setStatusError(null)
      if (next.lastError) {
        setToast({ kind: 'error', text: describeError(next.lastError, t) })
      } else {
        const msg = opts?.success?.(next)
        if (msg) setToast({ kind: 'success', text: msg })
        opts?.onSuccess?.(next)
      }
      refreshPortsQuiet()
      return next
    } catch (err) {
      if (mountedRef.current) {
        setToast({ kind: 'error', text: describeError(err, t) })
        void refreshStatusQuiet()
      }
      return null
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }, [refreshPortsQuiet, refreshStatusQuiet, t])

  const doSwitch = useCallback(async (raw: string): Promise<void> => {
    const value = raw.trim()
    if (!value) {
      targetInputRef.current?.focus()
      targetInputRef.current?.select()
      return
    }
    await runMutation(
      () => api.switchTarget(value),
      {
        success: (next) => t('switchSuccess', { front: next.front.port, target: next.target.endpoint }),
        onSuccess: () => setTargetDraft(''),
      },
    )
  }, [api, runMutation, t])

  // Global keyboard shortcuts scoped to when this panel is active.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!isActive() || document.hidden) return
      if (e.key === 'Escape') {
        if (helpOpen) { setHelpOpen(false); return }
        if (frontEditorOpen) {
          setFrontEditorOpen(false)
          setFrontTouched(false)
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
          return
        }
        if (presetFormOpen) { setPresetFormOpen(false); return }
        const active = document.activeElement
        if (active === filterInputRef.current) { setFilter(''); (active as HTMLElement).blur(); return }
        if (active === targetInputRef.current) { (active as HTMLElement).blur(); return }
        return
      }
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return

      const key = e.key.toLowerCase()
      if (key === 't') {
        e.preventDefault()
        targetInputRef.current?.focus()
        targetInputRef.current?.select()
      } else if (key === '/') {
        e.preventDefault()
        filterInputRef.current?.focus()
        filterInputRef.current?.select()
      } else if (key === 'r') {
        e.preventDefault()
        void loadPorts(true)
      } else if (e.key === '?') {
        e.preventDefault()
        setHelpOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [frontEditorOpen, helpOpen, isActive, loadPorts, presetFormOpen])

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
    setToast(ok ? { kind: 'success', text: t('copied') } : { kind: 'error', text: t('copyFailed') })
  }

  const onApplyFront = (e: FormEvent, override?: { host: string; port: number }, onDone?: () => void): void => {
    e.preventDefault()
    const host = override ? override.host : frontHostDraft.trim()
    const portNum = override ? override.port : Number(frontPortDraft.trim())
    void runMutation(
      () => api.setFront({ host, port: portNum }),
      {
        success: (next) => override
          ? t('resetDefaultSuccess', { endpoint: next.front.endpoint })
          : t('frontSaveSuccess', { endpoint: next.front.endpoint }),
        onSuccess: (next) => {
          setFrontTouched(false)
          setFrontHostDraft(next.front.host)
          setFrontPortDraft(String(next.front.configuredPort))
          onDone?.()
        },
      },
    )
  }

  const onSavePreset = (e: FormEvent): void => {
    e.preventDefault()
    if (!status || !presetName.trim()) return
    const targetStr = formatEndpoint(status.target.host, status.target.port)
    void runMutation(
      () => api.savePreset({ name: presetName.trim(), target: targetStr }),
      {
        success: () => null,
        onSuccess: () => { setPresetName(''); setPresetFormOpen(false) },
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

  return (
    <div className="psb-page">
      <div className="psb-container">
        <div className="psb-head">
          <div className="psb-head-left">
            <h1 className="psb-title">{t('title')}</h1>
            <p className="psb-subtitle">{t('subtitle')}</p>
          </div>
          <div className="psb-head-actions">
            <button type="button" className="psb-btn psb-btn-sm psb-btn-outline" onClick={() => setHelpOpen((v) => !v)} aria-expanded={helpOpen}>
              <span className="psb-kbd">?</span>
              {t('shortcuts')}
            </button>
            <div className="psb-status-toggle">
              <span className={`psb-dot ${status?.running ? 'psb-dot-ok' : 'psb-dot-idle'}`} />
              <span>{status?.running ? t('running') : t('stopped')}</span>
              <Switch
                checked={Boolean(status?.running)}
                disabled={busy || !status}
                label={status?.running ? t('stop') : t('start')}
                onChange={(next) => {
                  void runMutation(
                    () => (next ? api.start() : api.stop()),
                    { success: (s) => s.running ? `${t('running')} · ${s.front.endpoint}` : t('stopped') },
                  )
                }}
              />
            </div>
          </div>
        </div>

        {helpOpen && (
          <div className="psb-card" role="region" aria-label={t('shortcuts')}>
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
        {status?.warning && (
          <div className="psb-banner psb-banner-warn" role="status">
            <div className="psb-banner-text">{status.warning}</div>
          </div>
        )}
        {status?.lastError && (
          <div className="psb-banner psb-banner-error" role="alert">
            <div className="psb-banner-text">{describeError(status.lastError, t)}</div>
            <div className="psb-banner-actions">
              <button
                type="button"
                className="psb-btn psb-btn-sm psb-btn-outline"
                disabled={busy}
                onClick={() => void runMutation(() => api.start())}
              >
                {t('retry')}
              </button>
            </div>
          </div>
        )}
        {toast && (
          <div className={`psb-banner ${toast.kind === 'error' ? 'psb-banner-error' : toast.kind === 'success' ? 'psb-banner-success' : 'psb-banner-warn'}`} role={toast.kind === 'error' ? 'alert' : 'status'}>
            <div className="psb-banner-text">{toast.text}</div>
            <div className="psb-banner-actions">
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
                <span className="psb-tag psb-tag-info">{t('defaultEditable')}</span>
              </div>
              <div className="psb-node-addr psb-mono">{status?.front.endpoint ?? '127.0.0.1:12480'}</div>
              <div className="psb-node-sub">{t('frontDoorCaption')}</div>
              <div className="psb-node-actions">
                <button
                  type="button"
                  className="psb-btn psb-btn-sm psb-btn-primary"
                  aria-expanded={frontEditorOpen}
                  onClick={() => {
                    if (frontEditorOpen) {
                      setFrontEditorOpen(false)
                      setFrontTouched(false)
                    } else {
                      setFrontHostDraft(status?.front.host ?? '127.0.0.1')
                      setFrontPortDraft(String(status?.front.configuredPort ?? 12480))
                      setFrontTouched(false)
                      setFrontEditorOpen(true)
                    }
                  }}
                >
                  <IconEdit size={13} />{t('editFrontDoor')}
                </button>
                <button type="button" className="psb-btn psb-btn-sm psb-btn-outline" onClick={() => void onCopy(status?.front.endpoint ?? '127.0.0.1:12480')}>
                  <IconCopy size={13} />{t('copy')}
                </button>
                <button type="button" className="psb-btn psb-btn-sm psb-btn-ghost" onClick={() => void onCopy(browserUrl)}>
                  <IconCopy size={13} />{t('copyUrl')}
                </button>
                <a className="psb-btn psb-btn-sm psb-btn-ghost" href={browserUrl} target="_blank" rel="noopener noreferrer">
                  <IconExternal size={13} />{t('openBrowser')}
                </a>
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
            </div>
          </div>

          {frontEditorOpen && (
            <form onSubmit={(e) => onApplyFront(e, undefined, () => setFrontEditorOpen(false))} className="psb-section-row">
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
                      onChange={(e) => { setFrontHostDraft(e.target.value); setFrontTouched(true) }}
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
                      onChange={(e) => { setFrontPortDraft(e.target.value); setFrontTouched(true) }}
                    />
                  </div>
                </div>
                <button type="submit" className="psb-btn psb-btn-primary" disabled={busy}>{t('save')}</button>
                <button
                  type="button"
                  className="psb-btn psb-btn-ghost"
                  onClick={() => { setFrontEditorOpen(false); setFrontTouched(false) }}
                >
                  {t('cancel')}
                </button>
                {(status && (status.front.host !== '127.0.0.1' || status.front.configuredPort !== 12480)) && (
                  <button
                    type="button"
                    className="psb-btn psb-btn-ghost"
                    disabled={busy}
                    onClick={(e) => onApplyFront(e, { host: '127.0.0.1', port: 12480 }, () => setFrontEditorOpen(false))}
                  >
                    {t('resetDefaultFront')}
                  </button>
                )}
              </div>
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
                  const isCurrent = p.port === status.target.port && (p.host === status.target.host || (p.host === '127.0.0.1' && status.target.host === 'localhost'))
                  return (
                    <span key={p.id} className="psb-chip" data-active={isCurrent ? 'true' : 'false'}>
                      <button
                        type="button"
                        className="psb-chip-btn"
                        disabled={busy}
                        aria-pressed={isCurrent}
                        onClick={() => { if (!isCurrent) void doSwitch(formatEndpoint(p.host, p.port)) }}
                      >
                        <span className="psb-chip-name">{p.name}</span>
                        {p.name !== String(p.port) && <span className="psb-chip-port">{p.port}</span>}
                      </button>
                      <button
                        type="button"
                        className="psb-chip-del"
                        aria-label={`${t('deletePreset')}: ${p.name}`}
                        title={t('deletePreset')}
                        disabled={busy}
                        onClick={() => void runMutation(() => api.deletePreset(p.id))}
                      >
                        <IconX size={11} />
                      </button>
                    </span>
                  )
                })}
                <button
                  type="button"
                  className="psb-btn psb-btn-sm psb-btn-ghost"
                  onClick={() => setPresetFormOpen((v) => !v)}
                  aria-expanded={presetFormOpen}
                >
                  + {t('savePreset')}
                </button>
              </div>
              {presetFormOpen && (
                <form onSubmit={onSavePreset} className="psb-switch-row" style={{ marginTop: 4 }}>
                  <div className="psb-input-wrap">
                    <input
                      className="psb-input"
                      value={presetName}
                      placeholder={t('presetNamePlaceholder')}
                      aria-label={t('presetNameLabel')}
                      maxLength={40}
                      autoFocus
                      onChange={(e) => setPresetName(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="psb-btn psb-btn-sm psb-btn-primary" disabled={busy || !presetName.trim()}>{t('save')}</button>
                  <button type="button" className="psb-btn psb-btn-sm psb-btn-ghost" onClick={() => setPresetFormOpen(false)}>{t('cancel')}</button>
                </form>
              )}
            </div>
          )}

          {status && status.recentTargets.length > 0 && (
            <div className="psb-section-row" style={{ gap: 6 }}>
              <div className="psb-row-label"><span>{t('recent')}</span></div>
              <div className="psb-chips">
                {status.recentTargets.map((r) => {
                  const isCurrent = r.host === status.target.host && r.port === status.target.port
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
              {status && status.stats.pendingConnections > 0 ? t('statsPending', { n: status.stats.pendingConnections }) : t('running')}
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
            <div className="psb-list">
              {filteredListeners.length === 0 ? (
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
            onClick={() => setAdvancedOpen((v) => !v)}
          >
            <div className="psb-card-title-wrap" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
              <span className="psb-card-title">{t('advanced')}</span>
              <span className="psb-card-desc">{t('advancedDesc')}</span>
            </div>
            <IconChevron size={16} open={advancedOpen} />
          </button>

          {advancedOpen && (
            <>
              <div className="psb-divider" />
              <div className="psb-pref-row">
                <div className="psb-pref-text">
                  <span className="psb-pref-title psb-mono">{status?.front.endpoint ?? '127.0.0.1:12480'}</span>
                  <span className="psb-pref-desc">{t('frontEditHint')}</span>
                </div>
                <button
                  type="button"
                  className="psb-btn psb-btn-outline"
                  disabled={busy || (status?.front.host === '127.0.0.1' && status?.front.configuredPort === 12480)}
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
                  onChange={(next) => { void runMutation(() => api.setAutoStart(next)) }}
                />
              </div>

              <div className="psb-divider" />

              <div className="psb-section-row">
                <div className="psb-card-head">
                  <h3 className="psb-card-title">{t('activity')}</h3>
                  <button type="button" className="psb-btn psb-btn-sm psb-btn-ghost" onClick={() => void runMutation(() => api.clearLogs())}>{t('clearLogs')}</button>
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
            </>
          )}
        </section>

        <p className="psb-note">{t('l4Note')}</p>
      </div>
    </div>
  )
}
