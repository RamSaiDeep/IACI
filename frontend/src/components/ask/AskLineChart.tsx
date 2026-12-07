"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReportSection } from "../../lib/ask/report-types";

type LinesSection = Extract<ReportSection, { kind: "lines" }>;

const SERIES_COLORS = ["#f26a21", "#103b7b", "#0d9488", "#b45309"];
const POSITIVE_FILL = "rgba(225,29,72,0.72)";
const NEGATIVE_FILL = "rgba(13,148,136,0.78)";
const POSITIVE_SWATCH = "rgba(225,29,72,0.8)";
const NEGATIVE_SWATCH = "rgba(13,148,136,0.85)";

const W_DEFAULT = 1000;
const H = 280;
const LABEL_PX = 11;
const AVG_YEARS = 5;
const AVG_MONTHS = 60;
const MONTHS_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function ymToLin(ym: number): number {
  return Math.floor(ym / 100) * 12 + ((ym % 100) - 1);
}

function linToYm(lin: number): number {
  return Math.floor(lin / 12) * 100 + (lin % 12) + 1;
}

function marginsFor(width: number) {
  const narrow = width < 420;
  return { top: 16, right: narrow ? 10 : 14, bottom: 30, left: narrow ? 32 : 46 };
}

function useMeasuredWidth(ref: React.RefObject<HTMLDivElement | null>) {
  const [width, setWidth] = useState(W_DEFAULT);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const apply = (next: number) => {
      if (next > 0) setWidth((prev) => (Math.abs(prev - next) < 1 ? prev : next));
    };

    apply(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(([entry]) => apply(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return width;
}

type BarKey = "line" | "positive" | "negative";

/**
 * Interactive chart matching the website's TrendChart design:
 * - Single-place series: rose/teal positive/negative bars + 5-year moving average (or fitted trend line)
 * - Multi-place comparisons: multi-line overlay with per-place toggles and hover readout
 */
export default function AskLineChart({ s }: { s: LinesSection }) {
  const plotRef = useRef<HTMLDivElement>(null);
  const W = useMeasuredWidth(plotRef);

  const isTrendOverlay = s.series.length === 2 && /trend/i.test(s.series[1]!.name);
  const isBarMode = s.series.length === 1 || isTrendOverlay;

  const [barVisible, setBarVisible] = useState<Record<BarKey, boolean>>({
    line: true,
    positive: true,
    negative: true,
  });
  const [lineVisible, setLineVisible] = useState<boolean[]>(() => s.series.map(() => true));
  const [hoverX, setHoverX] = useState<number | null>(null);

  const toggleBar = (key: BarKey) => {
    const next = { ...barVisible, [key]: !barVisible[key] };
    if (!next.line && !next.positive && !next.negative) {
      setBarVisible({ line: true, positive: true, negative: true });
    } else {
      setBarVisible(next);
    }
  };

  const toggleLine = (idx: number) => {
    const next = s.series.map((_, i) => (i === idx ? !(lineVisible[i] ?? true) : (lineVisible[i] ?? true)));
    if (next.every((v) => !v)) {
      setLineVisible(s.series.map(() => true));
    } else {
      setLineVisible(next);
    }
  };

  // All distinct x-coordinates sorted ascending.
  const xs = useMemo(() => {
    const set = new Set<number>();
    for (const ser of s.series) {
      for (const p of ser.points) set.add(p.x);
    }
    return [...set].sort((a, b) => a - b);
  }, [s.series]);

  const isMonthly = s.cadence === "month" || (s.cadence !== "year" && xs.length > 0 && xs[0]! >= 100000);
  const toLin = useCallback((xv: number) => (isMonthly ? ymToLin(xv) : xv), [isMonthly]);

  // For single-series bar mode, compute a trailing 5-year moving average (60 months when monthly, 5 points when yearly).
  const barSeries = useMemo(() => {
    if (!isBarMode || !s.series[0]) return [];
    const pts = [...s.series[0].points].sort((a, b) => a.x - b.x);
    const trendMap = isTrendOverlay
      ? new Map(s.series[1]!.points.map((p) => [p.x, p.y]))
      : null;

    const firstLin = pts.length > 0 ? toLin(pts[0]!.x) : 0;
    const span = isMonthly ? AVG_MONTHS : AVG_YEARS;
    const queue: { lin: number; y: number | null }[] = [];

    return pts.map((p, i) => {
      const lin = toLin(p.x);
      queue.push({ lin, y: p.y });
      const cutoff = lin - span + 1;
      while (queue.length > 0 && queue[0]!.lin < cutoff) queue.shift();
      let sum = 0;
      let count = 0;
      for (const q of queue) {
        if (q.y != null) { sum += q.y; count += 1; }
      }
      const lineVal = trendMap ? (trendMap.get(p.x) ?? null) : (count > 0 ? sum / count : null);
      return {
        x: p.x,
        value: p.y,
        line: lineVal,
        partial: !trendMap && (isMonthly ? lin - firstLin < AVG_MONTHS - 1 : i < AVG_YEARS - 1),
      };
    });
  }, [isBarMode, isTrendOverlay, s.series, isMonthly, toLin]);

  const M = useMemo(() => marginsFor(W), [W]);
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;

  const xMin = xs[0] ?? 0;
  const xMax = xs[xs.length - 1] ?? 1;
  const linMin = xs.length > 0 ? toLin(xMin) : 0;
  const linMax = xs.length > 0 ? toLin(xMax) : 1;

  const barW = useMemo(() => {
    if (!isBarMode || xs.length === 0) return 0;
    const slots = isMonthly ? Math.max(1, linMax - linMin + 1) : xs.length;
    return Math.max(1, Math.min(22, (plotW / slots) * 0.8));
  }, [isBarMode, isMonthly, linMin, linMax, plotW, xs.length]);

  const padX = isBarMode ? barW * 0.65 : 6;

  const xPos = useCallback(
    (xv: number) =>
      M.left +
      padX +
      (linMax === linMin ? (plotW - 2 * padX) / 2 : ((toLin(xv) - linMin) / (linMax - linMin)) * (plotW - 2 * padX)),
    [M.left, padX, plotW, linMin, linMax, toLin]
  );

  const { yMin, yMax, hasData } = useMemo(() => {
    const shown: number[] = [];
    if (isBarMode) {
      for (const p of barSeries) {
        if (p.value != null) {
          if (p.value >= 0 && barVisible.positive) shown.push(p.value);
          if (p.value < 0 && barVisible.negative) shown.push(p.value);
        }
        if (p.line != null && barVisible.line) shown.push(p.line);
      }
    } else {
      s.series.forEach((ser, idx) => {
        if (!(lineVisible[idx] ?? true)) return;
        for (const p of ser.points) {
          if (p.y != null) shown.push(p.y);
        }
      });
    }
    if (shown.length === 0) return { yMin: -1, yMax: 1, hasData: false };
    let lo = Math.min(0, ...shown);
    let hi = Math.max(0, ...shown);
    const pad = (hi - lo) * 0.08 || 0.1;
    lo -= pad;
    hi += pad;
    return { yMin: lo, yMax: hi, hasData: true };
  }, [isBarMode, barSeries, barVisible, s.series, lineVisible]);

  const yPos = useCallback(
    (v: number) => M.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH,
    [M.top, plotH, yMin, yMax]
  );
  const zeroY = yPos(0);

  const yTicks = useMemo(() => {
    const span = yMax - yMin;
    const step = span > 3 ? 1 : span > 1.4 ? 0.5 : span > 0.7 ? 0.25 : span > 0.3 ? 0.1 : 0.05;
    const ticks: number[] = [];
    for (let t = Math.ceil(yMin / step) * step; t <= yMax + step * 0.01; t += step) {
      ticks.push(Math.abs(t) < step / 100 ? 0 : t);
    }
    return ticks;
  }, [yMin, yMax]);

  const xTicks = useMemo(() => {
    if (xs.length === 0) return [];
    const maxLabels = Math.max(2, Math.floor(plotW / 48));
    if (!isMonthly) {
      const span = Math.max(1, xMax - xMin);
      const step = [1, 2, 5, 10, 20, 25, 50].find((st) => span / st <= maxLabels) ?? 50;
      const filtered = xs.filter((xv) => xv % step === xMin % step);
      return filtered.length >= 2 ? filtered : xs.length <= maxLabels ? xs : [xMin, Math.round((xMin + xMax) / 2), xMax];
    }
    const spanYears = Math.max(1 / 12, (linMax - linMin + 1) / 12);
    if (spanYears < 3) {
      const step = Math.max(1, Math.ceil(xs.length / maxLabels));
      return xs.filter((_, i) => i % step === 0);
    }
    const firstYear = Math.floor(xMin / 100);
    const step = [1, 2, 5, 10, 20, 25, 50].find((st) => spanYears / st <= maxLabels) ?? 50;
    const byYear = new Map<number, number>();
    for (const xv of xs) {
      const y = Math.floor(xv / 100);
      if (y % step === firstYear % step && !byYear.has(y)) byYear.set(y, xv);
    }
    const ticks = [...byYear.values()];
    return ticks.length >= 2 ? ticks : [xMin, xs[Math.floor(xs.length / 2)]!, xMax];
  }, [xs, xMin, xMax, linMin, linMax, isMonthly, plotW]);

  const formatTick = useCallback(
    (xv: number) => {
      if (!isMonthly) return String(xv);
      const spanYears = (linMax - linMin + 1) / 12;
      if (spanYears >= 3) return String(Math.floor(xv / 100));
      const mName = MONTHS_FULL[(xv % 100) - 1] ?? "";
      return `${mName.slice(0, 3)} ${String(Math.floor(xv / 100)).slice(-2)}`;
    },
    [isMonthly, linMin, linMax]
  );

  const formatHoverX = useCallback(
    (xv: number) => {
      if (!isMonthly) return String(xv);
      const mName = MONTHS_FULL[(xv % 100) - 1] ?? "";
      return `${mName} ${Math.floor(xv / 100)}`;
    },
    [isMonthly]
  );

  const { rampPath, fullPath } = useMemo(() => {
    if (!isBarMode) return { rampPath: "", fullPath: "" };
    const build = (pred: (p: (typeof barSeries)[number], i: number) => boolean) => {
      let d = "";
      let open = false;
      barSeries.forEach((p, i) => {
        if (p.line == null || !pred(p, i)) { open = false; return; }
        d += `${open ? "L" : "M"}${xPos(p.x).toFixed(2)},${yPos(p.line).toFixed(2)}`;
        open = true;
      });
      return d;
    };
    const firstFull = barSeries.findIndex((p) => !p.partial);
    return {
      rampPath: build((p) => p.partial),
      fullPath: build((p, i) => !p.partial || (firstFull > 0 && i === firstFull - 1)),
    };
  }, [isBarMode, barSeries, xPos, yPos]);

  const multiPaths = useMemo(() => {
    if (isBarMode) return [];
    return s.series.map((ser) => {
      let d = "";
      let open = false;
      for (const p of ser.points) {
        if (p.y == null) { open = false; continue; }
        d += `${open ? "L" : "M"}${xPos(p.x).toFixed(2)},${yPos(p.y).toFixed(2)}`;
        open = true;
      }
      return d;
    });
  }, [isBarMode, s.series, xPos, yPos]);

  const bars = useMemo(() => {
    if (!isBarMode) return null;
    return barSeries.map((p) => {
      if (p.value == null) return null;
      const isPositive = p.value >= 0;
      if (isPositive ? !barVisible.positive : !barVisible.negative) return null;
      const top = isPositive ? yPos(p.value) : zeroY;
      const h = Math.abs(yPos(p.value) - zeroY);
      return (
        <rect
          key={p.x}
          x={xPos(p.x) - barW / 2}
          y={top}
          width={barW}
          height={Math.max(h, 0.75)}
          rx={barW > 6 ? 1.5 : 0}
          fill={isPositive ? POSITIVE_FILL : NEGATIVE_FILL}
        />
      );
    });
  }, [isBarMode, barSeries, barVisible.positive, barVisible.negative, xPos, yPos, zeroY, barW]);

  const handlePointer = (e: React.PointerEvent<SVGRectElement>) => {
    if (xs.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * plotW + M.left;
    let best = xs[0]!;
    let bestDist = Infinity;
    for (const xv of xs) {
      const dist = Math.abs(xPos(xv) - px);
      if (dist < bestDist) { bestDist = dist; best = xv; }
    }
    setHoverX(best);
  };

  const activeBar = isBarMode && hoverX != null ? barSeries.find((p) => p.x === hoverX) ?? null : null;
  const activeMulti = !isBarMode && hoverX != null
    ? s.series.map((ser, idx) => ({
        name: ser.name,
        color: SERIES_COLORS[idx % SERIES_COLORS.length]!,
        visible: lineVisible[idx] ?? true,
        value: ser.points.find((p) => p.x === hoverX)?.y ?? null,
      }))
    : null;

  const lineLabel = isTrendOverlay ? "Straight-line trend" : "5 year moving average";

  return (
    <figure className="flex flex-col gap-3 rounded-xl border border-foreground/10 bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-foreground/55">{s.yLabel}</span>
        <div className="flex flex-wrap gap-1.5">
          {isBarMode ? (
            ([
              { key: "line", label: lineLabel, swatch: "var(--foreground)" },
              { key: "positive", label: "Positive values", swatch: POSITIVE_SWATCH },
              { key: "negative", label: "Negative values", swatch: NEGATIVE_SWATCH },
            ] as const).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => toggleBar(t.key)}
                aria-pressed={barVisible[t.key]}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  barVisible[t.key]
                    ? "border-foreground/15 bg-surface text-foreground/80"
                    : "border-foreground/8 bg-foreground/3 text-foreground/35"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 flex-shrink-0 rounded-[3px]"
                  style={{
                    background: barVisible[t.key] ? t.swatch : "transparent",
                    boxShadow: barVisible[t.key] ? "none" : "inset 0 0 0 1.5px currentColor",
                  }}
                />
                {t.label}
              </button>
            ))
          ) : (
            s.series.map((ser, idx) => {
              const on = lineVisible[idx] ?? true;
              const swatch = SERIES_COLORS[idx % SERIES_COLORS.length]!;
              return (
                <button
                  key={ser.name}
                  type="button"
                  onClick={() => toggleLine(idx)}
                  aria-pressed={on}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                    on
                      ? "border-foreground/15 bg-surface text-foreground/80"
                      : "border-foreground/8 bg-foreground/3 text-foreground/35"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 flex-shrink-0 rounded-[3px]"
                    style={{
                      background: on ? swatch : "transparent",
                      boxShadow: on ? "none" : "inset 0 0 0 1.5px currentColor",
                    }}
                  />
                  {ser.name}
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="relative" ref={plotRef}>
        {!hasData || xs.length === 0 ? (
          <div className="flex items-center justify-center rounded-xl border border-dashed border-foreground/12" style={{ height: H }}>
            <span className="text-[11px] font-semibold uppercase tracking-widest text-foreground/40">No data to draw</span>
          </div>
        ) : (
          <>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="block w-full touch-pan-y"
              style={{ height: H }}
              role="img"
              aria-label={`${s.title}: ${s.series.map((x) => x.name).join(", ")}`}
            >
              {yTicks.map((t) => (
                <g key={t}>
                  <line
                    x1={M.left}
                    x2={W - M.right}
                    y1={yPos(t)}
                    y2={yPos(t)}
                    stroke="currentColor"
                    className={t === 0 ? "text-foreground/25" : "text-foreground/8"}
                    strokeWidth={t === 0 ? 1.25 : 1}
                    vectorEffect="non-scaling-stroke"
                  />
                  <text
                    x={M.left - 8}
                    y={yPos(t)}
                    textAnchor="end"
                    dominantBaseline="middle"
                    className="fill-foreground/45"
                    style={{ fontSize: LABEL_PX }}
                  >
                    {t === 0 ? "0" : t.toFixed(Math.abs(t) < 0.1 ? 2 : 1)}
                  </text>
                </g>
              ))}

              {xTicks.map((xv) => (
                <text
                  key={xv}
                  x={xPos(xv)}
                  y={H - 10}
                  textAnchor="middle"
                  className="fill-foreground/45"
                  style={{ fontSize: LABEL_PX }}
                >
                  {formatTick(xv)}
                </text>
              ))}

              {s.marker != null && !isMonthly && s.marker >= xMin && s.marker <= xMax && (
                <line
                  x1={xPos(s.marker)}
                  x2={xPos(s.marker)}
                  y1={M.top}
                  y2={M.top + plotH}
                  stroke="var(--accent)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {s.marker != null && isMonthly && s.marker >= 100000 && s.marker >= xMin && s.marker <= xMax && (
                <line
                  x1={xPos(s.marker)}
                  x2={xPos(s.marker)}
                  y1={M.top}
                  y2={M.top + plotH}
                  stroke="var(--accent)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {s.marker != null && isMonthly && s.marker < 10000 && s.marker * 100 + 12 >= xMin && s.marker * 100 + 1 <= xMax && (() => {
                const startYm = Math.max(xMin, s.marker * 100 + 1);
                const endYm = Math.min(xMax, s.marker * 100 + 12);
                const rx = xPos(startYm) - barW / 2;
                const rw = Math.max(barW, xPos(endYm) + barW / 2 - rx);
                return (
                  <g>
                    <rect x={rx} y={M.top} width={rw} height={plotH} fill="var(--accent)" fillOpacity={0.09} />
                    <line
                      x1={xPos(startYm)}
                      x2={xPos(startYm)}
                      y1={M.top}
                      y2={M.top + plotH}
                      stroke="var(--accent)"
                      strokeWidth={1.25}
                      strokeDasharray="4 3"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                );
              })()}

              {bars}

              {hoverX != null && (
                <line
                  x1={xPos(hoverX)}
                  x2={xPos(hoverX)}
                  y1={M.top}
                  y2={M.top + plotH}
                  stroke="currentColor"
                  className="text-foreground/35"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              )}

              {isBarMode && barVisible.line && (
                <>
                  {rampPath && (
                    <path
                      d={rampPath}
                      fill="none"
                      stroke="var(--foreground)"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  {fullPath && (
                    <path
                      d={fullPath}
                      fill="none"
                      stroke="var(--foreground)"
                      strokeWidth={2.25}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </>
              )}

              {!isBarMode &&
                multiPaths.map((d, idx) =>
                  (lineVisible[idx] ?? true) && d ? (
                    <path
                      key={s.series[idx]!.name}
                      d={d}
                      fill="none"
                      stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                      strokeWidth={2.25}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : null
                )}

              {activeBar && activeBar.line != null && barVisible.line && (
                <circle cx={xPos(activeBar.x)} cy={yPos(activeBar.line)} r={3.5} fill="var(--foreground)" />
              )}

              {activeMulti &&
                activeMulti.map((m) =>
                  m.visible && m.value != null ? (
                    <circle key={m.name} cx={xPos(hoverX!)} cy={yPos(m.value)} r={3.5} fill={m.color} />
                  ) : null
                )}

              <rect
                x={M.left}
                y={M.top}
                width={plotW}
                height={plotH}
                fill="transparent"
                onPointerDown={handlePointer}
                onPointerMove={handlePointer}
                onPointerLeave={() => setHoverX(null)}
                onPointerCancel={() => setHoverX(null)}
              />
            </svg>

            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 text-[11px]">
              <span className="text-foreground/45">
                {isBarMode && !isTrendOverlay && (isMonthly ? linMax - linMin >= AVG_MONTHS - 1 : xs.length >= AVG_YEARS)
                  ? (() => {
                      const cutoff = isMonthly ? linToYm(linMin + AVG_MONTHS - 1) : xs[AVG_YEARS - 1]!;
                      const lbl = isMonthly ? `${MONTHS_FULL[(cutoff % 100) - 1]?.slice(0, 3)} ${Math.floor(cutoff / 100)}` : String(cutoff);
                      return `Dashed: fewer than ${AVG_YEARS} years of history (before ${lbl}).`;
                    })()
                  : s.xLabel}
              </span>
              {activeBar ? (
                <span className="font-semibold tabular-nums">
                  {formatHoverX(activeBar.x)} ·{" "}
                  <span className={activeBar.value != null && activeBar.value < 0 ? "text-teal-700" : "text-rose-700"}>
                    {activeBar.value == null ? "—" : activeBar.value.toFixed(2)}
                  </span>
                  <span className="text-foreground/45"> · {isTrendOverlay ? "trend" : "avg"} </span>
                  <span className="text-foreground">
                    {activeBar.line == null ? "—" : activeBar.line.toFixed(3)}
                  </span>
                </span>
              ) : activeMulti ? (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold tabular-nums">
                  <span>{hoverX != null ? formatHoverX(hoverX) : ""}</span>
                  {activeMulti
                    .filter((m) => m.visible)
                    .map((m) => (
                      <span key={m.name} className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />
                        <span className="text-foreground/65">{m.name}:</span>
                        <span>{m.value == null ? "—" : m.value.toFixed(2)}</span>
                      </span>
                    ))}
                </span>
              ) : (
                <span className="text-foreground/35">
                  <span className="hidden sm:inline">Hover</span>
                  <span className="sm:hidden">Touch</span> the chart for {isMonthly ? "monthly " : ""}values
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </figure>
  );
}
