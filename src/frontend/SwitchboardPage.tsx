import * as React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_FRONT_HOST,
  DEFAULT_FRONT_PORT,
  formatEndpoint,
  isLoopbackHost,
  sameEndpoint,
} from "../protocol/endpoints.ts";
import type {
  Preset,
  PortsResult,
  StatusSnapshot,
  SwitchboardClientApi,
} from "../protocol/types.ts";
import { ListeningPorts } from "./ListeningPorts.tsx";
import { writeClipboard } from "./clipboard.ts";
import {
  describeError,
  formatBytes,
  formatClock,
  formatDuration,
  formatRate,
  isLoopbackClientEndpoint,
  presetPortSuffix,
  sessionTargetAppName,
  shouldShowPresetPort,
} from "./format.ts";
import { IconChevron, IconCopy, IconEdit, IconExternal, IconX } from "./icons.tsx";
import { TrafficChart } from "./TrafficChart.tsx";
import type { Translator } from "./i18n.ts";
import css from "./styles.css";

const STYLE_ID = "dsh-port-switchboard-styles";
const DEFAULT_FRONT = { host: DEFAULT_FRONT_HOST, port: DEFAULT_FRONT_PORT };
let mountedStyleOwners = 0;

export const SwitchboardStyles: React.FC = React.memo(function SwitchboardStyles() {
  React.useLayoutEffect(() => {
    if (typeof document === "undefined" || !document.head) return;
    let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement("style");
      el.id = STYLE_ID;
      document.head.appendChild(el);
    }
    el.textContent = css;
    mountedStyleOwners += 1;
    return () => {
      mountedStyleOwners = Math.max(0, mountedStyleOwners - 1);
      if (mountedStyleOwners === 0 && el && el.parentNode) el.parentNode.removeChild(el);
    };
  }, []);
  return null;
});

type Toast = {
  kind: "success" | "error" | "info";
  text: string;
  action?: { label: string; onClick: () => void };
};

export interface SwitchboardPageProps {
  client: SwitchboardClientApi;
  t: Translator;
  isActive?: () => boolean;
  subscribeActive?: (fn: () => void) => () => void;
}

function Switch({
  checked,
  onChange,
  label,
  disabled,
  title,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  title?: string;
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
  );
}

function focusEl(el: HTMLElement | null): void {
  try {
    el?.focus({ preventScroll: true });
  } catch {
    // Ignore focus errors on detached nodes.
  }
}

export function SwitchboardPage({ client, t, isActive, subscribeActive }: SwitchboardPageProps) {
  const [status, setStatus] = useState<StatusSnapshot | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [dismissedErrKey, setDismissedErrKey] = useState<string | null>(null);
  const [ports, setPorts] = useState<PortsResult | null>(null);
  const [portsError, setPortsError] = useState<string | null>(null);
  const [portsLoading, setPortsLoading] = useState(false);
  const [targetDraft, setTargetDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [frontEditorOpen, setFrontEditorOpen] = useState(false);
  const [frontEditorError, setFrontEditorError] = useState<string | null>(null);
  const [presetFormOpen, setPresetFormOpen] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [frontHostDraft, setFrontHostDraft] = useState("");
  const [frontPortDraft, setFrontPortDraft] = useState("");

  const frontPortRef = useRef<HTMLInputElement>(null);
  const frontEditBtnRef = useRef<HTMLButtonElement>(null);
  const presetBtnRef = useRef<HTMLButtonElement>(null);
  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusRef = useRef<StatusSnapshot | null>(null);
  const statusRequest = useRef<AbortController | null>(null);
  const portsRequest = useRef<AbortController | null>(null);
  const mutationRequest = useRef<AbortController | null>(null);
  const translator = useRef(t);
  translator.current = t;

  const showToast = useCallback((next: Toast, durationMs = 3600): void => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(next);
    const timeout = next.action ? 7000 : next.kind === "error" ? 10000 : durationMs;
    toastTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setToast(null);
    }, timeout);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      statusRequest.current?.abort();
      portsRequest.current?.abort();
      mutationRequest.current?.abort();
      statusRequest.current = null;
      portsRequest.current = null;
    };
  }, []);

  useEffect(() => {
    if (!frontEditorOpen) return undefined;
    const timer = setTimeout(() => {
      frontPortRef.current?.focus();
      frontPortRef.current?.select();
    }, 0);
    return () => clearTimeout(timer);
  }, [frontEditorOpen]);

  const loadPorts = useCallback(
    async (force = false, silent = false): Promise<void> => {
      if (portsRequest.current && !force) return;
      portsRequest.current?.abort();
      const request = new AbortController();
      portsRequest.current = request;
      if (!silent) setPortsLoading(true);
      try {
        const result = await client.ports(
          force,
          AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
        );
        if (request.signal.aborted) return;
        setPorts(result);
        setPortsError(result.error);
      } catch (err) {
        if (!request.signal.aborted) setPortsError(describeError(err, translator.current));
      } finally {
        if (portsRequest.current === request) {
          portsRequest.current = null;
          if (!silent) setPortsLoading(false);
        }
      }
    },
    [client],
  );

  const applyStatus = useCallback(
    (next: StatusSnapshot): void => {
      const prev = statusRef.current;
      statusRef.current = next;
      setStatus(next);
      setStatusError(null);
      if (!next.lastError) setDismissedErrKey(null);
      // Routing is derived from live status. Only listener changes require another OS scan.
      if (!prev || prev.running !== next.running || prev.front.endpoint !== next.front.endpoint) {
        void loadPorts(Boolean(prev), Boolean(prev));
      }
    },
    [loadPorts],
  );

  const refreshStatus = useCallback(async (): Promise<void> => {
    if (busyRef.current || statusRequest.current) return;
    const request = new AbortController();
    statusRequest.current = request;
    try {
      const next = await client.status(
        AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
      );
      if (!request.signal.aborted) applyStatus(next);
    } catch (err) {
      if (!request.signal.aborted) setStatusError(describeError(err, translator.current));
    } finally {
      if (statusRequest.current === request) statusRequest.current = null;
    }
  }, [applyStatus, client]);

  useEffect(() => {
    const tick = (): void => {
      if (!document.hidden && (!isActive || isActive())) void refreshStatus();
    };
    tick();
    const timer = setInterval(tick, 1000);
    const portsTimer = setInterval(() => {
      if (!document.hidden && (!isActive || isActive())) void loadPorts(false, true);
    }, 15_000);
    document.addEventListener("visibilitychange", tick);
    const unsubActive = subscribeActive?.(tick);
    return () => {
      clearInterval(timer);
      clearInterval(portsTimer);
      document.removeEventListener("visibilitychange", tick);
      unsubActive?.();
    };
  }, [loadPorts, refreshStatus, isActive, subscribeActive]);

  const runMutation = useCallback(
    async (
      fn: (signal: AbortSignal) => Promise<StatusSnapshot>,
      opts?: {
        checkLastError?: boolean;
        inlineTarget?: "front" | "none";
        formatResult?: (
          next: StatusSnapshot,
          prev: StatusSnapshot | null,
        ) => { kind: Toast["kind"]; text: string } | null;
        onSuccess?: (next: StatusSnapshot) => void;
      },
    ): Promise<StatusSnapshot | null> => {
      if (busyRef.current) return null;
      const prev = statusRef.current;
      // A delayed poll (including an error) must never overwrite this operation.
      statusRequest.current?.abort();
      statusRequest.current = null;
      busyRef.current = true;
      setBusy(true);
      setFrontEditorError(null);
      // A new attempt must be allowed to surface the same failure again if it recurs.
      setDismissedErrKey(null);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast(null);

      const controller = new AbortController();
      mutationRequest.current = controller;
      const timer = setTimeout(() => controller.abort(), 12_000);
      try {
        const next = await fn(controller.signal);
        if (!mountedRef.current) return next;
        applyStatus(next);

        const lastErr = opts?.checkLastError && next.lastError ? next.lastError : null;
        if (lastErr) {
          const msg = describeError(lastErr, t);
          if (opts?.inlineTarget === "front" && !next.startupRetrying) {
            setFrontEditorError(msg);
          } else if (!next.startupRetrying) {
            showToast({ kind: "error", text: msg });
          } else if (opts?.inlineTarget === "front") {
            opts?.onSuccess?.(next);
          }
        } else {
          const feedback = opts?.formatResult?.(next, prev);
          opts?.onSuccess?.(next);
          // Emit toasts after onSuccess so persistence warnings cannot be overwritten by callers.
          if (next.warningCode === "PERSIST_FAILED") {
            showToast(
              {
                kind: "error",
                text: feedback?.kind === "error" ? feedback.text : t("persistWarningBanner"),
              },
              7000,
            );
          } else if (feedback) {
            showToast({ kind: feedback.kind, text: feedback.text });
          }
        }

        return next;
      } catch (err) {
        if (mountedRef.current) {
          const msg = controller.signal.aborted ? t("errTimeout") : describeError(err, t);
          if (opts?.inlineTarget === "front") setFrontEditorError(msg);
          else showToast({ kind: "error", text: msg }, 6500);
          busyRef.current = false;
          void refreshStatus();
        }
        return null;
      } finally {
        clearTimeout(timer);
        mutationRequest.current = null;
        if (mountedRef.current) {
          busyRef.current = false;
          setBusy(false);
        }
      }
    },
    [applyStatus, refreshStatus, showToast, t],
  );

  const doSwitch = useCallback(
    async (raw: string): Promise<void> => {
      const value = raw.trim();
      if (!value || busyRef.current) return;
      await runMutation((signal) => client.switchTarget(value, signal), {
        checkLastError: false,
        formatResult: (next) => {
          if (next.warningCode === "PERSIST_FAILED") {
            return { kind: "error", text: t("targetAppliedPersistFailed") };
          }
          if (!next.running) {
            return {
              kind: "info",
              text: t("switchSavedWhileStopped", { target: next.target.endpoint }),
            };
          }
          return {
            kind: "success",
            text: t("switchSuccess", { front: next.front.endpoint, target: next.target.endpoint }),
          };
        },
        onSuccess: () => setTargetDraft((cur) => (cur.trim() === value ? "" : cur)),
      });
    },
    [client, runMutation, t],
  );

  const closeFrontEditor = useCallback((restoreFocus = true): void => {
    setFrontEditorOpen(false);
    setFrontEditorError(null);
    if (restoreFocus) focusEl(frontEditBtnRef.current);
  }, []);

  const closePresetForm = useCallback((restoreFocus = true): void => {
    setPresetFormOpen(false);
    setPresetName("");
    if (restoreFocus) focusEl(presetBtnRef.current);
  }, []);

  const onCopy = async (text: string): Promise<void> => {
    const ok = await writeClipboard(text);
    showToast(
      ok ? { kind: "success", text: t("copied") } : { kind: "error", text: t("copyFailed") },
    );
  };

  const submitFrontEdit = (override?: { host: string; port: number }): void => {
    const isReset = Boolean(override);
    const host = override ? override.host : frontHostDraft.trim();
    const rawPort = override ? String(override.port) : frontPortDraft.trim();
    const portNum = override ? override.port : Number(rawPort);
    if (!/^\d+$/.test(rawPort) || !Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      setFrontEditorError(t("errINVALID_PORT", { port: rawPort }));
      focusEl(frontPortRef.current);
      return;
    }
    if (!host) {
      setFrontEditorError(t("errINVALID_ENDPOINT"));
      return;
    }
    const wasRunning = Boolean(statusRef.current?.running);
    void runMutation(
      async (signal) => {
        const saved = await client.setFront({ host, port: portNum }, signal);
        if (!wasRunning || !saved.running) return client.start(signal);
        return saved;
      },
      {
        checkLastError: true,
        inlineTarget: frontEditorOpen ? "front" : "none",
        formatResult: (next, prev) => {
          if (next.warningCode === "PERSIST_FAILED") {
            return {
              kind: "error",
              text: t("frontSavedPersistFailed", { endpoint: next.front.endpoint }),
            };
          }
          if (next.lastError && !next.startupRetrying) return null;
          if (isReset) {
            return {
              kind: "success",
              text: t("resetDefaultSuccess", { endpoint: next.front.endpoint }),
            };
          }
          const oldEp = prev?.front.endpoint;
          if (oldEp && oldEp !== next.front.endpoint) {
            return {
              kind: "info",
              text: t("frontSaveSuccessWithOld", { endpoint: next.front.endpoint, old: oldEp }),
            };
          }
          return {
            kind: "success",
            text: t("frontSaveSuccess", { endpoint: next.front.endpoint }),
          };
        },
        onSuccess: (next) => {
          setFrontHostDraft(next.front.host);
          setFrontPortDraft(String(next.front.configuredPort));
          closeFrontEditor(true);
        },
      },
    );
  };

  const onApplyFront = (e: React.FormEvent, override?: { host: string; port: number }): void => {
    e.preventDefault();
    submitFrontEdit(override);
  };

  const onSavePreset = (e: React.FormEvent): void => {
    e.preventDefault();
    const name = presetName.trim();
    if (!status || !name || busyRef.current) return;
    const targetStr = formatEndpoint(status.target.host, status.target.port);
    void runMutation((signal) => client.savePreset({ name, target: targetStr }, signal), {
      checkLastError: false,
      formatResult: () => ({ kind: "success", text: t("presetSavedMsg", { name }) }),
      onSuccess: () => closePresetForm(true),
    });
  };

  const onDeletePreset = (preset: Preset): void => {
    void runMutation((signal) => client.deletePreset(preset.id, signal), {
      checkLastError: false,
      onSuccess: () => {
        showToast({
          kind: "info",
          text: t("deletedPresetMsg", { name: preset.name }),
          action: {
            label: t("undo"),
            onClick: () => {
              void runMutation(
                (signal) =>
                  client.savePreset(
                    {
                      id: preset.id,
                      name: preset.name,
                      target: formatEndpoint(preset.host, preset.port),
                    },
                    signal,
                  ),
                { checkLastError: false },
              );
            },
          },
        });
      },
    });
  };

  const healthTag =
    !status || !status.running ? null : status.target.health === "reachable" ? (
      <span className="psb-tag psb-tag-success">{t("healthReachable")}</span>
    ) : status.target.health === "unreachable" ? (
      <span className="psb-tag psb-tag-warning">{t("healthUnreachable")}</span>
    ) : (
      <span className="psb-tag psb-tag-neutral">{t("healthUnknown")}</span>
    );

  const browserUrl = status?.front.url ?? "";
  const isDefaultFront = Boolean(
    status &&
    status.front.host === DEFAULT_FRONT.host &&
    status.front.configuredPort === DEFAULT_FRONT.port,
  );
  const draftFrontNonLoopback = !isLoopbackHost(frontHostDraft);
  const currentErrKey = status?.lastError
    ? `${status.lastError.code}:${status.lastError.message}`
    : null;
  const trafficSamples = status?.traffic ?? [];
  const latestTraffic = trafficSamples.length
    ? trafficSamples[trafficSamples.length - 1]
    : undefined;

  return (
    <div className="psb-page">
      <SwitchboardStyles />
      <div className="psb-container">
        <div className="psb-head">
          <div className="psb-head-left">
            <h1 className="psb-title">{t("panel")}</h1>
            <p className="psb-subtitle">{t("subtitle")}</p>
          </div>
          <div className="psb-head-actions">
            <div className="psb-status-toggle">
              <span
                className={`psb-dot ${status?.running ? "psb-dot-ok" : "psb-dot-idle"}`}
                aria-hidden="true"
              />
              <span className="psb-status-name">{t("frontDoor")}</span>
              <span className="psb-status-sep" aria-hidden="true">
                ·
              </span>
              <span>
                {!status ? t("statusLoading") : status.running ? t("running") : t("stopped")}
              </span>
              <Switch
                checked={Boolean(status?.running)}
                disabled={busy || !status}
                label={t("frontDoorSwitchLabel")}
                title={status?.running ? t("stop") : t("start")}
                onChange={(next) => {
                  void runMutation(
                    (signal) => (next ? client.start(signal) : client.stop(signal)),
                    next
                      ? {
                          checkLastError: true,
                          formatResult: (s) =>
                            s.running
                              ? {
                                  kind: "success" as const,
                                  text: `${t("running")} · ${s.front.endpoint}`,
                                }
                              : null,
                        }
                      : { checkLastError: false },
                  );
                }}
              />
            </div>
          </div>
        </div>

        {statusError && (
          <div className="psb-banner psb-banner-error" role="alert">
            <div className="psb-banner-text">{statusError}</div>
            <div className="psb-banner-actions">
              <button
                type="button"
                className="psb-btn psb-btn-sm psb-btn-outline"
                onClick={() => void refreshStatus()}
              >
                {t("retry")}
              </button>
            </div>
          </div>
        )}

        {status?.lastError &&
          !status.running &&
          !(currentErrKey && currentErrKey === dismissedErrKey) &&
          (status.startupRetrying ? (
            <div className="psb-banner psb-banner-warn" role="status">
              <div className="psb-banner-text">
                {t("autoRetryHint", { port: status.front.configuredPort })}
              </div>
            </div>
          ) : (
            <div className="psb-banner psb-banner-error" role="alert">
              <div className="psb-banner-text">
                <strong>{t("frontBannerTitle")}</strong>
                {" — "}
                {describeError(status.lastError, t)}
                {status.lastError.code === "EADDRINUSE" &&
                  ` ${t("autoRetryExhausted", { endpoint: formatEndpoint(status.front.host, status.front.configuredPort) })}`}
              </div>
              <div className="psb-banner-actions">
                <button
                  type="button"
                  className="psb-btn psb-btn-sm psb-btn-outline"
                  disabled={busy}
                  onClick={() =>
                    void runMutation((signal) => client.start(signal), {
                      checkLastError: true,
                      formatResult: (s) =>
                        s.running
                          ? { kind: "success", text: `${t("running")} · ${s.front.endpoint}` }
                          : null,
                    })
                  }
                >
                  {t("retry")}
                </button>
                <button
                  type="button"
                  className="psb-icon-btn"
                  aria-label={t("dismiss")}
                  title={t("dismiss")}
                  onClick={() => {
                    if (currentErrKey) setDismissedErrKey(currentErrKey);
                  }}
                >
                  <IconX size={13} />
                </button>
              </div>
            </div>
          ))}

        {status?.warning && (
          <div className="psb-banner psb-banner-warn" role="status">
            <div className="psb-banner-text">
              {status.warningCode === "PERSIST_FAILED" ? t("persistWarningBanner") : status.warning}
            </div>
          </div>
        )}
        {status && !isLoopbackHost(status.front.boundHost ?? status.front.host) && (
          <div className="psb-banner psb-banner-warn" role="status">
            <div className="psb-banner-text">{t("frontSecurityHint")}</div>
          </div>
        )}

        <section className="psb-card" aria-label={t("panel")}>
          <div className="psb-flow">
            <div className="psb-node">
              <div className="psb-node-label">
                <span>{t("frontDoor")}</span>
                <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                  {!status && <span className="psb-tag psb-tag-outline">{t("statusLoading")}</span>}
                  {status && !status.running && (
                    <span className="psb-tag psb-tag-outline">{t("stopped")}</span>
                  )}
                  {status && !isLoopbackHost(status.front.boundHost ?? status.front.host) && (
                    <span className="psb-tag psb-tag-warning">{t("nonLoopbackFrontTag")}</span>
                  )}
                </span>
              </div>
              <div className="psb-node-addr psb-mono">{status?.front.endpoint ?? "—"}</div>
              <div className="psb-node-sub">{t("frontDoorCaption")}</div>
              <div className="psb-node-actions">
                <button
                  ref={frontEditBtnRef}
                  disabled={busy || !status}
                  type="button"
                  className="psb-btn psb-btn-sm psb-btn-outline"
                  aria-expanded={frontEditorOpen}
                  aria-controls="psb-front-editor"
                  onClick={() => {
                    if (frontEditorOpen) {
                      closeFrontEditor(true);
                    } else if (status) {
                      setFrontHostDraft(status.front.host);
                      setFrontPortDraft(String(status.front.configuredPort));
                      setFrontEditorError(null);
                      setFrontEditorOpen(true);
                    }
                  }}
                >
                  <IconEdit size={13} />
                  {t("editFrontDoor")}
                </button>
                <button
                  type="button"
                  className="psb-btn psb-btn-sm psb-btn-ghost"
                  disabled={!status}
                  onClick={() => {
                    if (status) void onCopy(status.front.endpoint);
                  }}
                >
                  <IconCopy size={13} />
                  {t("copy")}
                </button>
                <button
                  type="button"
                  className="psb-btn psb-btn-sm psb-btn-ghost"
                  disabled={!status}
                  onClick={() => void onCopy(browserUrl)}
                >
                  <IconCopy size={13} />
                  {t("copyUrl")}
                </button>
                {status?.running ? (
                  <a
                    className="psb-btn psb-btn-sm psb-btn-ghost"
                    href={browserUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <IconExternal size={13} />
                    {t("openBrowser")}
                  </a>
                ) : (
                  <button
                    type="button"
                    className="psb-btn psb-btn-sm psb-btn-ghost"
                    disabled
                    title={t("stopped")}
                  >
                    <IconExternal size={13} />
                    {t("openBrowser")}
                  </button>
                )}
              </div>
            </div>

            <div className="psb-flow-arrow" aria-hidden="true">
              <span className="psb-flow-arrow-label">{t("newConnections")}</span>
              <svg
                width="28"
                height="24"
                viewBox="0 0 28 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 12h20M17 6l6 6-6 6" />
              </svg>
            </div>

            <div className="psb-node psb-node-target">
              <div className="psb-node-label">
                <span>{t("target")}</span>
                <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                  {status && status.target.checkedAt > 0 && (
                    <span style={{ fontWeight: 400, color: "var(--dsw-alias-label-caption)" }}>
                      {t("lastProbe", { time: formatClock(status.target.checkedAt) })}
                    </span>
                  )}
                  {healthTag}
                </span>
              </div>
              <div className="psb-node-addr psb-mono">{status?.target.endpoint ?? "—"}</div>
              <div className="psb-node-sub">{t("targetCaption")}</div>
              {status && !isLoopbackHost(status.target.host) && (
                <div className="psb-node-sub">{t("nonLoopbackTargetHint")}</div>
              )}
              {status?.running && status.target.health === "unreachable" && (
                <div className="psb-node-sub">{t("targetUnreachableHint")}</div>
              )}
            </div>
          </div>

          {frontEditorOpen && (
            <form
              id="psb-front-editor"
              onSubmit={(e) => onApplyFront(e)}
              className="psb-section-row"
            >
              <div className="psb-front-form">
                <div className="psb-field" style={{ flex: "1 1 150px" }}>
                  <label className="psb-field-label" htmlFor="psb-front-host-inline">
                    {t("frontHostLabel")}
                  </label>
                  <div className="psb-input-wrap">
                    <input
                      id="psb-front-host-inline"
                      className="psb-input psb-mono"
                      value={frontHostDraft}
                      spellCheck={false}
                      autoComplete="off"
                      onChange={(e) => {
                        setFrontHostDraft(e.target.value);
                        setFrontEditorError(null);
                      }}
                    />
                  </div>
                </div>
                <div className="psb-field" style={{ flex: "0 1 130px" }}>
                  <label className="psb-field-label" htmlFor="psb-front-port-inline">
                    {t("frontPortLabel")}
                  </label>
                  <div className="psb-input-wrap">
                    <input
                      id="psb-front-port-inline"
                      ref={frontPortRef}
                      className="psb-input psb-mono"
                      value={frontPortDraft}
                      inputMode="numeric"
                      autoComplete="off"
                      onChange={(e) => {
                        setFrontPortDraft(e.target.value);
                        setFrontEditorError(null);
                      }}
                    />
                  </div>
                </div>
                <button type="submit" className="psb-btn psb-btn-primary" disabled={busy}>
                  {status?.running ? t("save") : t("saveAndStart")}
                </button>
                <button
                  type="button"
                  className="psb-btn psb-btn-ghost"
                  disabled={busy}
                  onClick={() => closeFrontEditor(true)}
                >
                  {t("cancel")}
                </button>
                {!isDefaultFront && status && (
                  <button
                    type="button"
                    className="psb-btn psb-btn-ghost"
                    disabled={busy}
                    title={formatEndpoint(DEFAULT_FRONT.host, DEFAULT_FRONT.port)}
                    onClick={(e) => onApplyFront(e, DEFAULT_FRONT)}
                  >
                    {t("resetDefaultFront")}
                  </button>
                )}
              </div>
              {draftFrontNonLoopback && (
                <div className="psb-banner psb-banner-warn" role="status">
                  <div className="psb-banner-text">{t("frontSecurityHint")}</div>
                </div>
              )}
              {frontEditorError && (
                <div className="psb-banner psb-banner-error" role="alert">
                  <div className="psb-banner-text">{frontEditorError}</div>
                </div>
              )}
              <p className="psb-card-desc">{t("frontEditHint")}</p>
            </form>
          )}

          <div className="psb-divider" />

          <form
            className="psb-section-row"
            onSubmit={(e) => {
              e.preventDefault();
              void doSwitch(targetDraft);
            }}
          >
            <label className="psb-row-label" htmlFor="psb-target-input">
              <span>{t("switchLabel")}</span>
            </label>
            <div className="psb-switch-row">
              <div className="psb-input-wrap">
                <input
                  id="psb-target-input"
                  className="psb-input psb-mono"
                  value={targetDraft}
                  placeholder={t("targetPlaceholder")}
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(e) => setTargetDraft(e.target.value)}
                />
              </div>
              <button type="submit" className="psb-btn psb-btn-primary" disabled={busy}>
                {t("switchButton")}
              </button>
            </div>
          </form>

          {status && (
            <div className="psb-section-row">
              <div className="psb-row-label">
                <span>{t("presets")}</span>
              </div>
              <div className="psb-chips">
                {status.presets.map((p) => {
                  const isCurrent = sameEndpoint(p, status.target);
                  return (
                    <span
                      key={p.id}
                      className="psb-chip"
                      data-active={isCurrent ? "true" : "false"}
                    >
                      <button
                        type="button"
                        className="psb-chip-btn"
                        disabled={busy}
                        aria-pressed={isCurrent}
                        title={formatEndpoint(p.host, p.port)}
                        onClick={() => {
                          if (!isCurrent) void doSwitch(formatEndpoint(p.host, p.port));
                        }}
                      >
                        <span className="psb-chip-name" title={formatEndpoint(p.host, p.port)}>
                          {p.name}
                        </span>
                        {shouldShowPresetPort(p.name, p.port) && (
                          <span className="psb-chip-port">{presetPortSuffix(p.host, p.port)}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        className="psb-chip-del"
                        aria-label={`${t("deletePreset")}: ${p.name}`}
                        title={t("deletePreset")}
                        disabled={busy}
                        onClick={() => onDeletePreset(p)}
                      >
                        <IconX size={11} />
                      </button>
                    </span>
                  );
                })}
                <button
                  ref={presetBtnRef}
                  type="button"
                  className="psb-btn psb-btn-sm psb-btn-ghost"
                  onClick={() => (presetFormOpen ? closePresetForm(true) : setPresetFormOpen(true))}
                  aria-expanded={presetFormOpen}
                  aria-controls="psb-preset-form"
                >
                  + {t("savePreset")}
                </button>
              </div>
              {presetFormOpen && (
                <form
                  id="psb-preset-form"
                  onSubmit={onSavePreset}
                  className="psb-switch-row"
                  style={{ marginTop: 4 }}
                >
                  <div className="psb-input-wrap">
                    <input
                      className="psb-input"
                      value={presetName}
                      placeholder={t("presetNamePlaceholder")}
                      aria-label={t("presetNameLabel")}
                      maxLength={24}
                      autoFocus
                      onChange={(e) => setPresetName(e.target.value)}
                    />
                  </div>
                  <button
                    type="submit"
                    className="psb-btn psb-btn-sm psb-btn-primary"
                    disabled={busy || !presetName.trim()}
                  >
                    {t("save")}
                  </button>
                  <button
                    type="button"
                    className="psb-btn psb-btn-sm psb-btn-ghost"
                    disabled={busy}
                    onClick={() => closePresetForm(true)}
                  >
                    {t("cancel")}
                  </button>
                </form>
              )}
            </div>
          )}

          {status && status.recentTargets.length > 0 && (
            <div className="psb-section-row" style={{ gap: 6 }}>
              <div className="psb-row-label">
                <span>{t("recent")}</span>
              </div>
              <div className="psb-chips">
                {status.recentTargets.map((r) => {
                  const isCurrent = sameEndpoint(r, status.target);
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
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <div className="psb-stats">
          <div className="psb-stat">
            <span className="psb-stat-label">{t("statsActive")}</span>
            <span className="psb-stat-value psb-mono">{status?.stats.activeConnections ?? 0}</span>
            <span className="psb-stat-sub">
              {!status
                ? t("statusLoading")
                : !status.running
                  ? t("stopped")
                  : status.stats.pendingConnections > 0
                    ? t("statsPending", { n: status.stats.pendingConnections })
                    : t("running")}
            </span>
          </div>
          <div className="psb-stat">
            <span className="psb-stat-label">{t("statsSessions")}</span>
            <span className="psb-stat-value psb-mono">{status?.stats.acceptedTotal ?? 0}</span>
            <span className="psb-stat-sub">
              {status ? t("statsFailed", { n: status.stats.failedTotal }) : t("statusLoading")}
            </span>
          </div>
          <div className="psb-stat">
            <span className="psb-stat-label">↑ {t("statsUp")}</span>
            <span className="psb-stat-value psb-mono">
              {formatBytes(status?.stats.bytesUp ?? 0)}
            </span>
            <span className="psb-stat-sub">
              {t("statsCurrentRate", { rate: formatRate(latestTraffic?.up ?? 0) })}
            </span>
          </div>
          <div className="psb-stat">
            <span className="psb-stat-label">↓ {t("statsDown")}</span>
            <span className="psb-stat-value psb-mono">
              {formatBytes(status?.stats.bytesDown ?? 0)}
            </span>
            <span className="psb-stat-sub">
              {t("statsCurrentRate", { rate: formatRate(latestTraffic?.down ?? 0) })}
            </span>
          </div>
        </div>

        <TrafficChart samples={status?.traffic} t={t} />

        <div className="psb-body-grid">
          <ListeningPorts
            ports={ports}
            portsError={portsError}
            portsLoading={portsLoading}
            busy={busy}
            targetHost={status?.target.host}
            targetPort={status?.target.port}
            frontPort={status?.running ? status.front.port : undefined}
            frontHost={status?.running ? (status.front.boundHost ?? status.front.host) : undefined}
            loadPorts={loadPorts}
            doSwitch={doSwitch}
            t={t}
          />

          <section className="psb-card" aria-label={t("connections")}>
            <div className="psb-card-head">
              <div className="psb-card-title-wrap">
                <h2 className="psb-card-title">{t("connections")}</h2>
                <span className="psb-tag psb-tag-neutral">
                  {status?.stats.activeConnections ?? 0}
                </span>
              </div>
            </div>
            <p className="psb-card-desc">{t("connectionsDesc")}</p>
            {status && status.stats.activeConnections > status.sessions.length && (
              <p className="psb-card-desc">
                {t("sessionsTruncated", { n: status.sessions.length })}
              </p>
            )}
            <div className="psb-conn-list">
              {!status || status.sessions.length === 0 ? (
                <div className="psb-empty">
                  <span>
                    {status
                      ? t("noConnections", { endpoint: status.front.endpoint })
                      : t("statusLoading")}
                  </span>
                </div>
              ) : (
                status.sessions.toReversed().map((s) => {
                  const targetPortNow = status?.target.port ?? -1;
                  const targetHostNow = status?.target.host ?? "";
                  const frontPortNow = status?.front.port ?? -1;
                  const isOldTarget =
                    s.targetPort !== targetPortNow || s.targetHost !== targetHostNow;
                  const isOldListenPort = Boolean(
                    s.listenPort && frontPortNow > 0 && s.listenPort !== frontPortNow,
                  );
                  const targetApp = sessionTargetAppName(
                    s.targetHost,
                    s.targetPort,
                    status?.presets ?? [],
                    ports?.items ?? [],
                    t,
                  );
                  const clientAppText =
                    s.clientProcess ||
                    (isLoopbackClientEndpoint(s.client)
                      ? t("clientLabelFallback")
                      : t("remoteClientLabel"));
                  const targetAppText = targetApp ?? s.target;
                  const clientTitle = s.clientProcess
                    ? `${s.clientProcess}${s.clientPid ? ` · PID ${s.clientPid}` : ""} · ${s.client}`
                    : s.client;
                  const targetTitle =
                    targetAppText !== s.target ? `${targetAppText} · ${s.target}` : s.target;
                  return (
                    <div key={s.id} className="psb-conn-row">
                      <div className="psb-conn-top">
                        <div
                          className="psb-conn-apps"
                          role="group"
                          aria-label={t("connAppsAria", {
                            client: clientAppText,
                            target: targetAppText,
                          })}
                        >
                          <span
                            className="psb-conn-app psb-conn-app-client"
                            title={clientTitle}
                            aria-hidden="true"
                          >
                            {clientAppText}
                          </span>
                          <span className="psb-conn-app-arrow" aria-hidden="true">
                            →
                          </span>
                          <span
                            className="psb-conn-app psb-conn-app-target"
                            title={targetTitle}
                            aria-hidden="true"
                          >
                            {targetAppText}
                          </span>
                        </div>
                        <span
                          className="psb-mono"
                          style={{ color: "var(--dsw-alias-label-tertiary)" }}
                        >
                          #{s.id} · {formatDuration(status.time - s.openedAt)}
                        </span>
                      </div>
                      <div className="psb-conn-route psb-mono">
                        <span>{s.client}</span>
                        <span aria-hidden="true">→</span>
                        <span style={{ color: "var(--dsw-alias-label-primary)" }}>{s.target}</span>
                        {isOldListenPort && (
                          <span className="psb-tag psb-tag-info">
                            {t("fromOldPortTag", { port: s.listenPort })}
                          </span>
                        )}
                        {isOldTarget && (
                          <span className="psb-tag psb-tag-warning">{t("pinnedTag")}</span>
                        )}
                      </div>
                      <div className="psb-conn-meta psb-mono">
                        <span>↑ {formatBytes(s.bytesUp)}</span>
                        <span>↓ {formatBytes(s.bytesDown)}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>

        <section className="psb-card">
          <button
            type="button"
            className="psb-adv-toggle"
            aria-expanded={advancedOpen}
            aria-controls="psb-advanced-body"
            onClick={() => setAdvancedOpen((v) => !v)}
          >
            <span
              className="psb-card-title-wrap"
              style={{
                display: "inline-flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: 2,
              }}
            >
              <span className="psb-card-title">{t("advanced")}</span>
              <span className="psb-card-desc">{t("advancedDesc")}</span>
            </span>
            <IconChevron size={16} open={advancedOpen} />
          </button>

          {advancedOpen && (
            <div id="psb-advanced-body" className="psb-section-row">
              <div className="psb-divider" />
              <div className="psb-pref-row">
                <div className="psb-pref-text">
                  <span className="psb-pref-title psb-mono">{status?.front.endpoint ?? "—"}</span>
                  <span className="psb-pref-desc">{t("frontEditHint")}</span>
                </div>
                <button
                  type="button"
                  className="psb-btn psb-btn-outline"
                  disabled={busy || isDefaultFront || !status}
                  title={formatEndpoint(DEFAULT_FRONT.host, DEFAULT_FRONT.port)}
                  onClick={(e) => onApplyFront(e, DEFAULT_FRONT)}
                >
                  {t("resetDefaultFront")}
                </button>
              </div>

              <div className="psb-divider" />

              <div className="psb-pref-row">
                <div className="psb-pref-text">
                  <span className="psb-pref-title">{t("autoStartLabel")}</span>
                  <span className="psb-pref-desc">{t("autoStartDesc")}</span>
                </div>
                <Switch
                  checked={status?.autoStart ?? true}
                  disabled={busy || !status}
                  label={t("autoStartLabel")}
                  onChange={(next) => {
                    void runMutation((signal) => client.setAutoStart(next, signal), {
                      checkLastError: false,
                    });
                  }}
                />
              </div>

              <div className="psb-divider" />

              <div className="psb-section-row">
                <div className="psb-card-head">
                  <h3 className="psb-card-title">{t("activity")}</h3>
                  <button
                    type="button"
                    className="psb-btn psb-btn-sm psb-btn-ghost"
                    onClick={() =>
                      void runMutation((signal) => client.clearLogs(signal), {
                        checkLastError: false,
                      })
                    }
                  >
                    {t("clearLogs")}
                  </button>
                </div>
                <div className="psb-logs psb-mono">
                  {!status || status.logs.length === 0 ? (
                    <div className="psb-empty">{t("noLogs")}</div>
                  ) : (
                    status.logs.toReversed().map((log, idx) => (
                      <div key={`${log.time}-${idx}`} className="psb-log-line">
                        <span className="psb-log-time">{formatClock(log.time)}</span>
                        <span className="psb-log-msg">{log.message}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        <p className="psb-note">{t("l4Note")}</p>

        {toast && (
          <div
            className={`psb-banner psb-toast-banner ${toast.kind === "error" ? "psb-banner-error" : toast.kind === "success" ? "psb-banner-success" : "psb-banner-info"}`}
            role={toast.kind === "error" ? "alert" : "status"}
          >
            <div className="psb-banner-text">{toast.text}</div>
            <div className="psb-banner-actions">
              {toast.action && (
                <button
                  type="button"
                  className="psb-btn psb-btn-sm psb-btn-primary"
                  onClick={() => {
                    const fn = toast.action?.onClick;
                    setToast(null);
                    fn?.();
                  }}
                >
                  {toast.action.label}
                </button>
              )}
              <button
                type="button"
                className="psb-icon-btn"
                aria-label={t("dismiss")}
                onClick={() => setToast(null)}
              >
                <IconX size={13} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
