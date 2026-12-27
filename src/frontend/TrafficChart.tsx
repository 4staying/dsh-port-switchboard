import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { TrafficSample } from "../protocol/types.ts";
import { formatClock, formatRate } from "./format.ts";
import type { Translator } from "./i18n.ts";
import {
  CHART_HEIGHT,
  CHART_PAD_Y,
  CHART_WIDTH,
  buildChartGeometry,
  sampleIndexAtX,
} from "./traffic-chart.ts";

export interface TrafficChartProps {
  samples?: readonly TrafficSample[];
  t: Translator;
}

/** Horizontal grid lines at 0%, 50%, and 100% of the plot height. */
const GRID_YS: readonly number[] = [CHART_PAD_Y, CHART_HEIGHT / 2, CHART_HEIGHT - CHART_PAD_Y];

export const TrafficChart: React.FC<TrafficChartProps> = React.memo(function TrafficChart({
  samples,
  t,
}: TrafficChartProps) {
  const geometry = useMemo(() => buildChartGeometry(samples), [samples]);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const hoverIndexRef = useRef<number | null>(null);
  const sampleCount = geometry.points.length;

  // Keep the hovered index valid as the bounded history slides and shrinks.
  useEffect(() => {
    const current = hoverIndexRef.current;
    if (current === null) return;
    if (sampleCount === 0) {
      hoverIndexRef.current = null;
      setHoverIndex(null);
    } else if (current > sampleCount - 1) {
      const next = sampleCount - 1;
      hoverIndexRef.current = next;
      setHoverIndex(next);
    }
  }, [sampleCount]);

  // Pointer handlers are React props, so unmounting removes them without manual cleanup.
  const updateHover = (next: number | null): void => {
    if (hoverIndexRef.current === next) return;
    hoverIndexRef.current = next;
    setHoverIndex(next);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (sampleCount === 0) return;
    const rect = (svgRef.current ?? event.currentTarget).getBoundingClientRect();
    if (rect.width <= 0) return;
    const viewX = ((event.clientX - rect.left) / rect.width) * CHART_WIDTH;
    updateHover(sampleIndexAtX(viewX, sampleCount, CHART_WIDTH));
  };

  const handlePointerLeave = (): void => {
    updateHover(null);
  };

  const hoverPoint =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < sampleCount
      ? geometry.points[hoverIndex]
      : null;
  const markerPoint = hoverPoint ?? (sampleCount === 1 ? geometry.points[0] : null);
  const axisSpan =
    geometry.firstTime !== null &&
    geometry.lastTime !== null &&
    geometry.lastTime > geometry.firstTime
      ? `${formatClock(geometry.firstTime)} – ${formatClock(geometry.lastTime)}`
      : "";

  return (
    <section className="psb-card psb-traffic" aria-label={t("trafficHistory")}>
      <div className="psb-traffic-head">
        <div>
          <h2 className="psb-card-title">{t("trafficHistory")}</h2>
          <p className="psb-card-desc">{t("trafficHistoryDesc")}</p>
        </div>
        <div className="psb-traffic-legend">
          <span className="psb-traffic-legend-item">
            <i className="psb-traffic-swatch psb-traffic-swatch-up" aria-hidden="true" />
            {t("trafficUpShort")}
            <strong className="psb-traffic-rate">{formatRate(geometry.currentUp)}</strong>
          </span>
          <span className="psb-traffic-legend-item">
            <i className="psb-traffic-swatch psb-traffic-swatch-down" aria-hidden="true" />
            {t("trafficDownShort")}
            <strong className="psb-traffic-rate">{formatRate(geometry.currentDown)}</strong>
          </span>
        </div>
      </div>
      <div
        className="psb-traffic-plot"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerCancel={handlePointerLeave}
      >
        <svg
          ref={svgRef}
          className="psb-traffic-svg"
          viewBox="0 0 600 120"
          preserveAspectRatio="none"
          role="img"
          aria-label={t("trafficAria", {
            up: formatRate(geometry.currentUp),
            down: formatRate(geometry.currentDown),
          })}
        >
          {GRID_YS.map((y) => (
            <line
              key={y}
              className="psb-traffic-grid"
              x1={0}
              y1={y}
              x2={CHART_WIDTH}
              y2={y}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {geometry.downPath && (
            <path
              className="psb-traffic-line psb-traffic-line-down"
              d={geometry.downPath}
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {geometry.upPath && (
            <path
              className="psb-traffic-line psb-traffic-line-up"
              d={geometry.upPath}
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {markerPoint && (
            <>
              <circle
                className="psb-traffic-dot-up"
                cx={markerPoint.x}
                cy={markerPoint.yUp}
                r={3}
                vectorEffect="non-scaling-stroke"
              />
              <circle
                className="psb-traffic-dot-down"
                cx={markerPoint.x}
                cy={markerPoint.yDown}
                r={3}
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>
        {sampleCount === 0 && <div className="psb-traffic-empty">{t("trafficEmptyHint")}</div>}
      </div>
      <div className="psb-traffic-axis">
        <span className="psb-traffic-axis-left">
          {`${t("trafficPeak", { rate: formatRate(geometry.peakRate) })} · ${t("trafficScaleMax", { rate: formatRate(geometry.scaleMax) })}`}
        </span>
        <span className="psb-traffic-axis-right">
          {hoverPoint
            ? `${formatClock(hoverPoint.time)} · ${t("trafficUpShort")} ${formatRate(hoverPoint.up)} · ${t("trafficDownShort")} ${formatRate(hoverPoint.down)}`
            : `${t("trafficWindow4m")}${axisSpan ? ` · ${axisSpan}` : ""}`}
        </span>
      </div>
    </section>
  );
});
