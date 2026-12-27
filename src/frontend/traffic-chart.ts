/** Pure geometry helpers for the traffic-rate chart (no React or DOM dependencies). */

import { TRAFFIC_HISTORY_CAPACITY, type TrafficSample } from "../protocol/types.ts";

/** Maximum points rendered by the chart; matches the host ring buffer capacity (120). */
export const MAX_TRAFFIC_POINTS = TRAFFIC_HISTORY_CAPACITY;

/** Fixed view-box dimensions shared by the SVG element and the pure geometry helpers. */
export const CHART_WIDTH = 600;
export const CHART_HEIGHT = 120;
export const CHART_PAD_Y = 6;
/** Horizontal inset in view-box units so edge points and line caps never clip at x=0 / width. */
export const CHART_PAD_X = 4;

/** Baseline vertical scale when there is no positive traffic yet: 1 KB/s. */
const BASELINE_SCALE = 1024;

/** One sanitized sample placed in view-box coordinates. */
export interface TrafficChartPoint {
  time: number;
  up: number;
  down: number;
  x: number;
  yUp: number;
  yDown: number;
}

/** Complete render model for one chart frame. */
export interface TrafficChartGeometry {
  upPath: string;
  downPath: string;
  scaleMax: number;
  peakRate: number;
  currentUp: number;
  currentDown: number;
  lastTime: number | null;
  firstTime: number | null;
  points: TrafficChartPoint[];
  width: number;
  height: number;
  padY: number;
  padX: number;
}

function formatCoordinate(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function buildPath(
  points: readonly TrafficChartPoint[],
  pickY: (point: TrafficChartPoint) => number,
): string {
  let path = "";
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    const command = index === 0 ? "M" : "L";
    const prefix = index === 0 ? "" : " ";
    path += `${prefix}${command} ${formatCoordinate(point.x)} ${formatCoordinate(pickY(point))}`;
  }
  return path;
}

/**
 * Normalize host-provided history into a bounded, chronological, immutable list.
 * Drops samples whose time is non-finite or negative and whose rates are non-finite,
 * clamps negative rates to zero, sorts by ascending time and keeps the newest tail.
 */
export function sanitizeSamples(
  samples: readonly TrafficSample[] | undefined,
  maxPoints: number = MAX_TRAFFIC_POINTS,
): TrafficSample[] {
  if (!samples || samples.length === 0) return [];
  const list: TrafficSample[] = [];
  for (const raw of samples as readonly (TrafficSample | null | undefined)[]) {
    if (!raw || typeof raw !== "object") continue;
    const { time, up, down } = raw;
    if (!Number.isFinite(time) || time < 0) continue;
    if (!Number.isFinite(up) || !Number.isFinite(down)) continue;
    list.push({ time, up: Math.max(0, up), down: Math.max(0, down) });
  }
  // Copies are sorted in place; the caller's array and sample objects are never mutated.
  list.sort((a, b) => a.time - b.time);
  const limit = Number.isFinite(maxPoints)
    ? Math.max(0, Math.floor(maxPoints))
    : MAX_TRAFFIC_POINTS;
  if (limit === 0) return [];
  return list.length > limit ? list.slice(list.length - limit) : list;
}

/**
 * Pick a readable vertical-axis maximum at or above `maxValue`.
 * Zero, invalid or tiny inputs clamp to the 1 KB/s baseline; larger values round up
 * to the next 1 / 2 / 5 x 10^k step. The result is always finite and positive.
 */
export function niceScaleMax(maxValue: number): number {
  if (!Number.isFinite(maxValue) || maxValue <= BASELINE_SCALE) return BASELINE_SCALE;
  const exponent = Math.floor(Math.log10(maxValue));
  const magnitude = 10 ** exponent;
  const fraction = maxValue / magnitude;
  let niceFraction = 10;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 5) niceFraction = 5;
  const rounded = Number((niceFraction * magnitude).toPrecision(12));
  return Number.isFinite(rounded) && rounded > 0 ? rounded : Number.MAX_VALUE;
}

/**
 * Map a horizontal position in view-box units to the nearest rendered sample index.
 * Samples use fixed-step right alignment, so the newest point sits on the right edge
 * and older points advance leftwards by `width / (MAX_TRAFFIC_POINTS - 1)` per sample.
 * Returns null when there is nothing to hover.
 */
export function sampleIndexAtX(
  x: number,
  sampleCount: number,
  width: number = CHART_WIDTH,
): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(sampleCount) || !Number.isFinite(width)) {
    return null;
  }
  const count = Math.floor(sampleCount);
  if (count <= 0 || width <= 0) return null;
  const padX = Math.min(CHART_PAD_X, width / 4);
  const right = width - padX;
  const step = (width - 2 * padX) / (MAX_TRAFFIC_POINTS - 1);
  const firstX = right - (Math.min(count, MAX_TRAFFIC_POINTS) - 1) * step;
  // Leave undrawn space on the left of a partially filled window non-interactive.
  if (count < MAX_TRAFFIC_POINTS && x < firstX - step / 2) return null;
  const stepsFromRight = (right - x) / step;
  const index = count - 1 - Math.round(stepsFromRight);
  return Math.min(count - 1, Math.max(0, index));
}

/**
 * Build paths and readouts for a chart frame.
 * Horizontal placement is right-aligned with a fixed step:
 * `x = width - (count - 1 - index) * (width / (MAX_TRAFFIC_POINTS - 1))`,
 * so a single sample sits at the right edge and 120 samples span the full width.
 * Vertical placement is `y = height - padY - (rate / scaleMax) * (height - 2 * padY)`,
 * clamped to `[padY, height - padY]`.
 */
export function buildChartGeometry(
  samples: readonly TrafficSample[] | undefined,
  width: number = CHART_WIDTH,
  height: number = CHART_HEIGHT,
  padY: number = CHART_PAD_Y,
): TrafficChartGeometry {
  const list = sanitizeSamples(samples);
  const w = Number.isFinite(width) && width > 0 ? width : CHART_WIDTH;
  const h = Number.isFinite(height) && height > 0 ? height : CHART_HEIGHT;
  const requestedPad = Number.isFinite(padY) && padY >= 0 ? padY : CHART_PAD_Y;
  const pad = Math.min(requestedPad, h / 2);
  const padX = Math.min(CHART_PAD_X, w / 4);
  let peakRate = 0;
  for (const sample of list) {
    peakRate = Math.max(peakRate, sample.up, sample.down);
  }
  const scaleMax = niceScaleMax(peakRate);
  const innerHeight = h - 2 * pad;
  const innerWidth = Math.max(0, w - 2 * padX);
  const step = innerWidth / (MAX_TRAFFIC_POINTS - 1);
  const count = list.length;
  const toY = (rate: number): number => {
    const raw = h - pad - (Math.max(0, rate) / scaleMax) * innerHeight;
    return Math.min(h - pad, Math.max(pad, raw));
  };
  const points: TrafficChartPoint[] = list.map((sample, index) => ({
    time: sample.time,
    up: sample.up,
    down: sample.down,
    x: w - padX - (count - 1 - index) * step,
    yUp: toY(sample.up),
    yDown: toY(sample.down),
  }));
  const firstSample = count > 0 ? list[0] : null;
  const lastSample = count > 0 ? list[count - 1] : null;
  return {
    upPath: buildPath(points, (point) => point.yUp),
    downPath: buildPath(points, (point) => point.yDown),
    scaleMax,
    peakRate,
    currentUp: lastSample ? lastSample.up : 0,
    currentDown: lastSample ? lastSample.down : 0,
    lastTime: lastSample ? lastSample.time : null,
    firstTime: firstSample ? firstSample.time : null,
    points,
    width: w,
    height: h,
    padY: pad,
    padX,
  };
}
