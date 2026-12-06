"use client";

import React, { useMemo, useState } from "react";
import { BarChart3, TrendingUp } from "lucide-react";
import { formatRupiah } from "@/lib/utils";
import type { FinancialChartPoint, ProductPerformanceItem } from "@/lib/admin/types";

function formatCompactRupiah(val: number): string {
  if (val === 0) return "Rp 0";
  const abs = Math.abs(val);
  if (abs >= 1_000_000) {
    const jt = val / 1_000_000;
    return `Rp ${Number.isInteger(jt) ? jt : jt.toFixed(1).replace(".", ",")}jt`;
  }
  if (abs >= 1_000) {
    const rb = Math.round(val / 1_000);
    return `Rp ${rb}rb`;
  }
  return `Rp ${val}`;
}

function niceCeil(maxVal: number): number {
  if (maxVal <= 0) return 100_000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const fraction = maxVal / magnitude;
  let niceFraction = 10;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 1.5) niceFraction = 1.5;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 2.5) niceFraction = 2.5;
  else if (fraction <= 4) niceFraction = 4;
  else if (fraction <= 5) niceFraction = 5;
  else if (fraction <= 8) niceFraction = 8;
  return Math.ceil(niceFraction * magnitude);
}

interface RevenueTrendChartProps {
  data: FinancialChartPoint[];
  rangeLabel: string;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

export function RevenueTrendChart({
  data,
  rangeLabel,
  title = "Grafik Pergerakan Keuangan",
  subtitle,
  compact = false,
}: RevenueTrendChartProps) {
  const [chartType, setChartType] = useState<"BAR" | "LINE">("BAR");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const stats = useMemo(() => {
    const maxRaw = Math.max(0, ...data.map((d) => Math.max(d.grossAmount, d.netAmount)));
    const yMax = niceCeil(maxRaw);
    const totalNet = data.reduce((s, d) => s + d.netAmount, 0);
    const totalGross = data.reduce((s, d) => s + d.grossAmount, 0);
    const totalOrders = data.reduce((s, d) => s + d.ordersCount, 0);
    const activePoints = data.filter((d) => d.ordersCount > 0);
    const avgNet = activePoints.length > 0 ? Math.round(totalNet / activePoints.length) : 0;
    const peakPoint =
      data.length > 0
        ? data.reduce((best, cur) => (cur.netAmount > best.netAmount ? cur : best), data[0])
        : null;
    const hasTaxGap = data.some((d) => Math.abs(d.grossAmount - d.netAmount) > 1);

    return { yMax, totalNet, totalGross, totalOrders, avgNet, peakPoint, hasTaxGap };
  }, [data]);

  const svgWidth = 720;
  const svgHeight = compact ? 210 : 256;
  const padLeft = 62;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const n = Math.max(1, data.length);
  const stepX = plotW / n;
  const barWidth = Math.max(6, Math.min(34, stepX * 0.56));

  // X-axis label thinning so labels never overlap
  const xStep = n <= 10 ? 1 : n <= 16 ? 2 : n <= 24 ? 3 : Math.ceil(n / 8);

  const getY = (val: number) => {
    const ratio = Math.max(0, Math.min(1, val / stats.yMax));
    return padTop + plotH - ratio * plotH;
  };

  const linePathNet = useMemo(() => {
    if (data.length === 0) return "";
    return data
      .map((d, i) => {
        const cx = padLeft + stepX * i + stepX / 2;
        const cy = getY(d.netAmount);
        return `${i === 0 ? "M" : "L"} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
      })
      .join(" ");
  }, [data, stepX, stats.yMax]);

  const areaPathNet = useMemo(() => {
    if (data.length === 0) return "";
    const baseY = padTop + plotH;
    const firstX = (padLeft + stepX / 2).toFixed(1);
    const lastX = (padLeft + stepX * (data.length - 1) + stepX / 2).toFixed(1);
    return `${linePathNet} L ${lastX} ${baseY.toFixed(1)} L ${firstX} ${baseY.toFixed(1)} Z`;
  }, [linePathNet, data.length, stepX, plotH]);

  const activePoint = hoveredIdx !== null && data[hoveredIdx] ? data[hoveredIdx] : null;
  const avgY = stats.avgNet > 0 ? getY(stats.avgNet) : null;

  return (
    <div className="rounded-xl border border-[#E7E5E3] bg-white p-5 shadow-sm">
      {/* Header Row */}
      <div className="flex flex-col gap-3 border-b border-[#E7E5E3] pb-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#F16F62]" />
            <h4 className="text-sm font-bold text-[#272727]">{title}</h4>
          </div>
          <p className="mt-0.5 text-xs text-[#78716c]">
            {subtitle ??
              `Periode ${rangeLabel} · ${stats.totalOrders} transaksi lunas (${
                stats.peakPoint && stats.peakPoint.netAmount > 0
                  ? `Puncak: ${stats.peakPoint.label} — ${formatRupiah(stats.peakPoint.netAmount)}`
                  : "Belum ada transaksi"
              })`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Legend */}
          <div className="flex items-center gap-3 text-[11px] font-medium text-[#78716c]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#F16F62]" />
              Penjualan Bersih
            </span>
            {stats.hasTaxGap && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500/45 border border-emerald-600/40" />
                Bruto
              </span>
            )}
            {stats.avgNet > 0 && (
              <span className="hidden sm:inline-flex items-center gap-1.5">
                <span className="w-3 border-t border-dashed border-[#78716c]" />
                Rata-rata ({formatCompactRupiah(stats.avgNet)})
              </span>
            )}
          </div>

          {/* Toggle Mode */}
          <div className="inline-flex rounded-lg border border-[#E7E5E3] bg-[#F6F4F2] p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setChartType("BAR")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 transition cursor-pointer ${
                chartType === "BAR"
                  ? "bg-white text-[#272727] shadow-2xs"
                  : "text-[#78716c] hover:text-[#272727]"
              }`}
            >
              <BarChart3 className="h-3 w-3" />
              Batang
            </button>
            <button
              type="button"
              onClick={() => setChartType("LINE")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 transition cursor-pointer ${
                chartType === "LINE"
                  ? "bg-white text-[#272727] shadow-2xs"
                  : "text-[#78716c] hover:text-[#272727]"
              }`}
            >
              <TrendingUp className="h-3 w-3" />
              Tren
            </button>
          </div>
        </div>
      </div>

      {/* SVG Plot Area */}
      <div className="relative mt-4">
        {data.length === 0 ? (
          <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-[#E7E5E3] text-xs text-[#78716c]">
            Belum ada data keuangan pada rentang tanggal yang dipilih.
          </div>
        ) : (
          <div className="relative w-full">
            {/* Hover Readout Bar */}
            {activePoint && (
              <div className="pointer-events-none absolute right-2 top-1 z-20 rounded-lg border border-stone-700 bg-[#272727] px-3 py-2 text-[11px] text-white shadow-lg">
                <div className="flex items-center justify-between gap-4 border-b border-white/15 pb-1 mb-1">
                  <span className="font-bold">{activePoint.label}</span>
                  <span className="font-mono text-stone-300">{activePoint.ordersCount} order</span>
                </div>
                <div className="space-y-0.5 font-mono tabular-nums">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-stone-300">Bersih:</span>
                    <span className="font-bold text-[#F16F62]">{formatRupiah(activePoint.netAmount)}</span>
                  </div>
                  {stats.hasTaxGap && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-stone-300">Bruto:</span>
                      <span className="font-semibold text-emerald-400">{formatRupiah(activePoint.grossAmount)}</span>
                    </div>
                  )}
                  {activePoint.ordersCount > 0 && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-stone-300">AOV:</span>
                      <span className="text-amber-300">
                        {formatRupiah(Math.round(activePoint.netAmount / activePoint.ordersCount))}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-auto overflow-visible select-none"
              role="img"
              aria-label={title}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {/* Horizontal Gridlines & Y-Axis Ticks */}
              {yTicks.map((t) => {
                const tickVal = Math.round(stats.yMax * t);
                const yPos = getY(tickVal);
                return (
                  <g key={t}>
                    <line
                      x1={padLeft}
                      y1={yPos}
                      x2={svgWidth - padRight}
                      y2={yPos}
                      stroke={t === 0 ? "#D6D3D1" : "#ECEAE8"}
                      strokeWidth={1}
                      strokeDasharray={t === 0 ? undefined : "3 3"}
                    />
                    <text
                      x={padLeft - 8}
                      y={yPos + 3.5}
                      textAnchor="end"
                      className="fill-[#78716c] font-mono text-[10px]"
                    >
                      {formatCompactRupiah(tickVal)}
                    </text>
                  </g>
                );
              })}

              {/* Average Reference Line */}
              {avgY !== null && avgY >= padTop && avgY <= padTop + plotH && (
                <line
                  x1={padLeft}
                  y1={avgY}
                  x2={svgWidth - padRight}
                  y2={avgY}
                  stroke="#78716c"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                  opacity={0.65}
                />
              )}

              {/* Hover Vertical Crosshair */}
              {hoveredIdx !== null && (
                <line
                  x1={padLeft + stepX * hoveredIdx + stepX / 2}
                  y1={padTop}
                  x2={padLeft + stepX * hoveredIdx + stepX / 2}
                  y2={padTop + plotH}
                  stroke="#272727"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                  opacity={0.35}
                />
              )}

              {/* BAR MODE */}
              {chartType === "BAR" &&
                data.map((d, i) => {
                  const cx = padLeft + stepX * i + stepX / 2;
                  const baseY = padTop + plotH;
                  const netY = getY(d.netAmount);
                  const netH = Math.max(0, baseY - netY);
                  const grossY = getY(d.grossAmount);
                  const grossH = Math.max(0, baseY - grossY);
                  const isActive = hoveredIdx === i;

                  return (
                    <g key={d.key}>
                      {stats.hasTaxGap && grossH > 0 && (
                        <rect
                          x={cx - barWidth / 2}
                          y={grossY}
                          width={barWidth}
                          height={grossH}
                          rx={3}
                          fill="#10B981"
                          opacity={isActive ? 0.42 : 0.25}
                        />
                      )}
                      {netH > 0 ? (
                        <rect
                          x={cx - (stats.hasTaxGap ? barWidth * 0.38 : barWidth / 2)}
                          y={netY}
                          width={stats.hasTaxGap ? barWidth * 0.76 : barWidth}
                          height={netH}
                          rx={3}
                          fill="#0E2A2E"
                          opacity={hoveredIdx === null || isActive ? 1 : 0.45}
                          className="transition-opacity duration-150"
                        />
                      ) : (
                        <circle
                          cx={cx}
                          cy={baseY}
                          r={1.5}
                          fill="#D6D3D1"
                        />
                      )}
                    </g>
                  );
                })}

              {/* LINE MODE */}
              {chartType === "LINE" && (
                <g>
                  <path d={areaPathNet} fill="#0E2A2E" fillOpacity={0.1} />
                  <path
                    d={linePathNet}
                    fill="none"
                    stroke="#0E2A2E"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {data.map((d, i) => {
                    const cx = padLeft + stepX * i + stepX / 2;
                    const cy = getY(d.netAmount);
                    const isActive = hoveredIdx === i;
                    if (d.netAmount === 0 && !isActive) return null;
                    return (
                      <circle
                        key={d.key}
                        cx={cx}
                        cy={cy}
                        r={isActive ? 5 : 3}
                        fill={isActive ? "#10B981" : "#0E2A2E"}
                        stroke="#FFFFFF"
                        strokeWidth={1.75}
                      />
                    );
                  })}
                </g>
              )}

              {/* X-Axis Labels */}
              {data.map((d, i) => {
                const isLast = i === data.length - 1;
                if (i % xStep !== 0 && !isLast) return null;
                if (isLast && i % xStep !== 0 && data.length - 1 - Math.floor((data.length - 1) / xStep) * xStep < 2 && data.length > 10) {
                  return null;
                }
                const cx = padLeft + stepX * i + stepX / 2;
                return (
                  <text
                    key={`xlabel-${d.key}`}
                    x={cx}
                    y={svgHeight - 10}
                    textAnchor="middle"
                    className={`font-mono text-[10px] ${
                      hoveredIdx === i ? "fill-[#272727] font-bold" : "fill-[#78716c]"
                    }`}
                  >
                    {d.label}
                  </text>
                );
              })}

              {/* Invisible Hit Columns for Smooth Pointer Tracking */}
              {data.map((d, i) => (
                <rect
                  key={`hit-${d.key}`}
                  x={padLeft + stepX * i}
                  y={padTop}
                  width={stepX}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                />
              ))}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  count: number;
  percentage: number;
  color: string;
}

interface CompositionDonutChartProps {
  title: string;
  icon: React.ReactNode;
  slices: DonutSlice[];
  emptyMessage: string;
}

export function CompositionDonutChart({
  title,
  icon,
  slices,
  emptyMessage,
}: CompositionDonutChartProps) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const totalAmount = slices.reduce((s, x) => s + x.value, 0);
  const totalOrders = slices.reduce((s, x) => s + x.count, 0);

  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    let accumulatedPct = 0;
    return slices.map((slice) => {
      const pct = totalAmount > 0 ? (slice.value / totalAmount) * 100 : 0;
      const strokeLength = (pct / 100) * circumference;
      const offset = -((accumulatedPct / 100) * circumference);
      accumulatedPct += pct;
      return { ...slice, pct, strokeLength, offset };
    });
  }, [slices, totalAmount, circumference]);

  const activeSlice = activeId ? segments.find((s) => s.id === activeId) : null;

  return (
    <div className="rounded-xl border border-[#E7E5E3] bg-white p-5 shadow-sm">
      <h4 className="text-sm font-bold text-[#272727] flex items-center gap-2">
        {icon}
        {title}
      </h4>

      {slices.length === 0 || totalAmount === 0 ? (
        <p className="py-8 text-center text-xs text-[#78716c]">{emptyMessage}</p>
      ) : (
        <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-center">
          {/* SVG Ring */}
          <div className="relative mx-auto h-32 w-32 shrink-0 sm:mx-0">
            <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
              <circle
                cx={56}
                cy={56}
                r={radius}
                fill="none"
                stroke="#F5F5F4"
                strokeWidth={14}
              />
              {segments.map((seg) => {
                const isDimmed = activeId !== null && activeId !== seg.id;
                return (
                  <circle
                    key={seg.id}
                    cx={56}
                    cy={56}
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={activeId === seg.id ? 17 : 14}
                    strokeDasharray={`${seg.strokeLength} ${circumference}`}
                    strokeDashoffset={seg.offset}
                    opacity={isDimmed ? 0.3 : 1}
                    className="cursor-pointer transition-all duration-150"
                    onMouseEnter={() => setActiveId(seg.id)}
                    onMouseLeave={() => setActiveId(null)}
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
              {activeSlice ? (
                <>
                  <span className="font-mono text-sm font-black text-[#272727]">
                    {activeSlice.pct.toFixed(1)}%
                  </span>
                  <span className="line-clamp-1 text-[10px] font-semibold text-[#78716c]">
                    {activeSlice.count} order
                  </span>
                </>
              ) : (
                <>
                  <span className="font-mono text-sm font-black text-[#272727]">
                    {totalOrders}
                  </span>
                  <span className="text-[10px] font-semibold text-[#78716c]">Order</span>
                </>
              )}
            </div>
          </div>

          {/* Interactive Legend Rows */}
          <div className="flex-1 space-y-2.5">
            {segments.map((seg) => (
              <div
                key={seg.id}
                onMouseEnter={() => setActiveId(seg.id)}
                onMouseLeave={() => setActiveId(null)}
                className={`rounded-lg border px-3 py-2 text-xs transition cursor-pointer ${
                  activeId === seg.id
                    ? "border-[#272727]/30 bg-stone-50"
                    : "border-transparent bg-[#F6F4F2]/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold text-[#272727]">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    {seg.label}
                  </span>
                  <span className="font-mono font-bold text-[#272727]">
                    {seg.pct.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#78716c] font-mono">
                  <span>{seg.count} transaksi</span>
                  <span className="font-semibold text-[#272727]">{formatRupiah(seg.value)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function TopMenuRevenueChart({ items }: { items: ProductPerformanceItem[] }) {
  const topItems = items.slice(0, 6);
  const maxRev = Math.max(1, ...topItems.map((i) => i.totalRevenue));

  if (topItems.length === 0) return null;

  return (
    <div className="rounded-xl border border-[#E7E5E3] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between border-b border-[#E7E5E3] pb-3 mb-4">
        <div>
          <h4 className="text-sm font-bold text-[#272727]">Grafik Kontribusi Omzet Menu Terlaris</h4>
          <p className="text-xs text-[#78716c]">Perbandingan pendapatan Top {topItems.length} hidangan</p>
        </div>
        <span className="font-mono text-xs font-semibold text-[#78716c]">Satuan: Rupiah</span>
      </div>

      <div className="space-y-3">
        {topItems.map((item, idx) => {
          const widthPct = Math.max(2, Math.round((item.totalRevenue / maxRev) * 100));
          return (
            <div key={item.productId} className="space-y-1">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-semibold text-[#272727]">
                  <span className="mr-1.5 font-mono text-[#78716c]">#{idx + 1}</span>
                  {item.productName}
                </span>
                <span className="shrink-0 font-mono text-xs font-bold text-[#272727]">
                  {formatRupiah(item.totalRevenue)}{" "}
                  <span className="font-normal text-[#78716c]">({item.quantitySold} porsi)</span>
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: idx === 0 ? "#0E2A2E" : idx === 1 ? "#059669" : "#64748B",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
