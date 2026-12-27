import * as React from "react";
import { useMemo, useState } from "react";
import { formatEndpoint, sameEndpoint } from "../protocol/endpoints.ts";
import type { ListenerInfo, PortsResult } from "../protocol/types.ts";
import { formatClock, hintKey } from "./format.ts";
import { IconRefresh, IconX } from "./icons.tsx";
import type { Translator } from "./i18n.ts";

interface ListeningPortsProps {
  ports: PortsResult | null;
  portsError: string | null;
  portsLoading: boolean;
  busy: boolean;
  targetHost?: string;
  targetPort?: number;
  frontPort?: number;
  frontHost?: string;
  loadPorts: (force: boolean) => Promise<void>;
  doSwitch: (address: string) => Promise<void>;
  t: Translator;
}

// Status ticks update byte counts and durations, but usually leave this list unchanged.
function listenerMatchesFront(l: ListenerInfo, frontPort: number, frontHost?: string): boolean {
  if (l.port !== frontPort) return false;
  if (!frontHost) return true;
  if (l.host === "0.0.0.0" || l.host === "::" || l.host === "*") return true;
  return sameEndpoint({ host: l.connectHost, port: l.port }, { host: frontHost, port: l.port });
}

export const ListeningPorts = React.memo(function ListeningPorts({
  ports,
  portsError,
  portsLoading,
  busy,
  targetHost,
  targetPort,
  frontPort,
  frontHost,
  loadPorts,
  doSwitch,
  t,
}: ListeningPortsProps) {
  const [filter, setFilter] = useState("");
  const filteredListeners = useMemo(() => {
    const list = ports?.items ?? [];
    const q = filter.trim().toLowerCase();
    if (!q) return list;
    return list.filter((l) => {
      const hk = hintKey(l.hint);
      const hintText = hk ? t(hk).toLowerCase() : "";
      return (
        String(l.port).includes(q) ||
        (l.pid !== null && String(l.pid).includes(q)) ||
        l.process.toLowerCase().includes(q) ||
        l.host.toLowerCase().includes(q) ||
        hintText.includes(q)
      );
    });
  }, [ports, filter, t]);

  return (
    <section className="psb-card" aria-label={t("localPorts")}>
      <div className="psb-card-head">
        <div className="psb-card-title-wrap">
          <h2 className="psb-card-title">{t("localPorts")}</h2>
          {ports && <span className="psb-tag psb-tag-neutral">{ports.total}</span>}
        </div>
        <div className="psb-card-actions">
          <button
            type="button"
            className="psb-btn psb-btn-sm psb-btn-ghost"
            disabled={portsLoading}
            onClick={() => void loadPorts(true)}
            title={t("refresh")}
          >
            <IconRefresh size={13} />
            {portsLoading ? t("scanning") : t("refresh")}
          </button>
        </div>
      </div>
      <p className="psb-card-desc">
        {t("localPortsDesc")}
        {ports?.scannedAt ? ` · ${t("scannedAt", { time: formatClock(ports.scannedAt) })}` : ""}
      </p>
      <div className="psb-input-wrap">
        <input
          className="psb-input"
          value={filter}
          placeholder={t("filterPlaceholder")}
          aria-label={t("filterPlaceholder")}
          onChange={(e) => setFilter(e.target.value)}
        />
        {filter && (
          <button
            type="button"
            className="psb-icon-btn"
            aria-label={t("filterClear")}
            onClick={() => setFilter("")}
          >
            <IconX size={12} />
          </button>
        )}
      </div>
      {portsError && (
        <div className="psb-banner psb-banner-warn" role="status">
          <div className="psb-banner-text">
            {portsError}
            {ports ? ` · ${t("portsStaleHint")}` : ""}
          </div>
        </div>
      )}
      {ports?.truncated && <p className="psb-card-desc">{t("portsTruncated")}</p>}
      <div className="psb-list">
        {!ports && portsLoading ? (
          <div className="psb-empty">
            <span>{t("scanning")}</span>
          </div>
        ) : filteredListeners.length === 0 ? (
          <div className="psb-empty">
            <span>{portsError ? t("scanFailed") : filter ? t("noPortsMatch") : t("noPorts")}</span>
            {filter && (
              <button
                type="button"
                className="psb-btn psb-btn-sm psb-btn-outline"
                onClick={() => setFilter("")}
              >
                {t("clearFilter")}
              </button>
            )}
          </div>
        ) : (
          filteredListeners.map((l) => {
            const hk = hintKey(l.hint);
            const targetEp = formatEndpoint(l.connectHost, l.port);
            const isTarget =
              targetHost !== undefined && targetPort !== undefined
                ? sameEndpoint(
                    { host: l.connectHost, port: l.port },
                    { host: targetHost, port: targetPort },
                  )
                : l.isTarget;
            const isFrontDoor =
              frontPort !== undefined
                ? listenerMatchesFront(l, frontPort, frontHost)
                : l.isFrontDoor;
            return (
              <div
                key={`${l.port}-${l.connectHost}-${l.pid ?? l.process}`}
                className="psb-port-row"
                data-target={isTarget ? "true" : "false"}
              >
                <div className="psb-port-main">
                  <div className="psb-port-line1">
                    <span className="psb-port-num psb-mono">{l.port}</span>
                    {hk && <span className="psb-tag psb-tag-info">{t(hk)}</span>}
                    {isTarget && (
                      <span className="psb-tag psb-tag-success">{t("currentTarget")}</span>
                    )}
                    {isFrontDoor && (
                      <span className="psb-tag psb-tag-neutral">{t("frontDoorBadge")}</span>
                    )}
                    {!l.loopbackOnly && (
                      <span className="psb-tag psb-tag-warning" title={l.host}>
                        {t("nonLoopbackBadge")}
                      </span>
                    )}
                  </div>
                  <span className="psb-port-proc" title={`${l.process} · ${l.host}`}>
                    {l.process}
                    {l.pid !== null ? ` · PID ${l.pid}` : ""} ·{" "}
                    <span className="psb-mono">{l.host}</span>
                  </span>
                </div>
                {isFrontDoor ? (
                  <span className="psb-tag psb-tag-outline">—</span>
                ) : (
                  <button
                    type="button"
                    className={`psb-btn psb-btn-sm ${isTarget ? "psb-btn-ghost" : "psb-btn-outline"}`}
                    disabled={busy || isTarget}
                    onClick={() => void doSwitch(targetEp)}
                  >
                    {isTarget ? t("currentTarget") : t("usePort")}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
});
