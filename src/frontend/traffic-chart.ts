/** Pure geometry helpers for the traffic-rate chart (no React or DOM dependencies). */

import {
  TRAFFIC_HISTORY_CAPACITY,
  TRAFFIC_SAMPLE_INTERVAL_MS,
  type TrafficSample,
} from "../protocol/types.ts";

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
const WINDOW_MS = MAX_TRAFFIC_POINTS * TRAFFIC_SAMPLE_INTERVAL_MS;
const GAP_MS = 2 * TRAFFIC_SAMPLE_INTERVAL_MS;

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
    const startsSegment = index === 0 || point.time - points[index - 1].time > GAP_MS;
    const command = startsSegment ? "M" : "L";
    const prefix = index === 0 ? "" : " ";
    path += `${prefix}${command} ${formatCoordinate(point.x)} ${formatCoordinate(pickY(point))}`;
    // A lone sample between gaps needs a round cap to stay visible.
    if (
      startsSegment &&
      points.length > 1 &&
      (!points[index + 1] || points[index + 1].time - point.time > GAP_MS)
    )
      path += " l 0 0";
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

/** Use the same timestamp positions for drawing and hover, leaving gaps inactive. */
export function sampleIndexAtX(x: number, geometry: TrafficChartGeometry): number | null {
  const { points, width, padX } = geometry;
  if (!Number.isFinite(x) || !points.length) return null;
  const radius = (width - 2 * padX) / (MAX_TRAFFIC_POINTS - 1) / 2;
  if (x < points[0].x - radius) return points[0].x <= padX ? 0 : null;
  for (let i = 1; i < points.length; i++) {
    const right = points[i];
    if (x > right.x) continue;
    const left = points[i - 1];
    const distanceLeft = x - left.x;
    const distanceRight = right.x - x;
    if (right.time - left.time > GAP_MS && Math.min(distanceLeft, distanceRight) > radius)
      return null;
    return distanceLeft <= distanceRight ? i - 1 : i;
  }
  return points.length - 1;
}

/** Align the latest sample to the right and preserve elapsed time across missed ticks. */
export function buildChartGeometry(
  samples: readonly TrafficSample[] | undefined,
  width: number = CHART_WIDTH,
  height: number = CHART_HEIGHT,
  padY: number = CHART_PAD_Y,
): TrafficChartGeometry {
  const sorted = sanitizeSamples(samples);
  const latestTime = sorted.at(-1)?.time ?? 0;
  const list = sorted.filter((sample) => latestTime - sample.time < WINDOW_MS);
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
  const count = list.length;
  const span = Math.max(
    (MAX_TRAFFIC_POINTS - 1) * TRAFFIC_SAMPLE_INTERVAL_MS,
    latestTime - (list[0]?.time ?? 0),
  );
  const toY = (rate: number): number => {
    const raw = h - pad - (Math.max(0, rate) / scaleMax) * innerHeight;
    return Math.min(h - pad, Math.max(pad, raw));
  };
  const points: TrafficChartPoint[] = list.map((sample) => ({
    time: sample.time,
    up: sample.up,
    down: sample.down,
    x: Math.max(padX, w - padX - ((latestTime - sample.time) * innerWidth) / span),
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
