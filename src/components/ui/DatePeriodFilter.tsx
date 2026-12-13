"use client";

import React, { useRef } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";

export type DateFilterMode = "day" | "month" | "all";

export interface DatePeriodValue {
  mode: DateFilterMode;
  /** Local date string formatted as YYYY-MM-DD */
  dateStr: string;
}

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createTodayPeriod(): DatePeriodValue {
  return { mode: "day", dateStr: getTodayDateStr() };
}

function parseLocalDate(dateStr: string): Date {
  const parts = dateStr.split("-").map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
  }
  return new Date();
}

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatPeriodLabel(period: DatePeriodValue): string {
  if (period.mode === "all") return "Semua Tanggal";
  const d = parseLocalDate(period.dateStr);
  if (period.mode === "month") {
    return new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric",
    }).format(d);
  }
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/**
 * Checks whether an ISO timestamp falls inside the selected Day, Month, or All period.
 */
export function matchesDatePeriod(
  iso: string | null | undefined,
  period: DatePeriodValue,
): boolean {
  if (period.mode === "all") return true;
  if (!iso) return false;
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return false;

  const ref = parseLocalDate(period.dateStr);
  if (period.mode === "month") {
    return (
      target.getFullYear() === ref.getFullYear() &&
      target.getMonth() === ref.getMonth()
    );
  }

  return (
    target.getFullYear() === ref.getFullYear() &&
    target.getMonth() === ref.getMonth() &&
    target.getDate() === ref.getDate()
  );
}

interface DatePeriodFilterProps {
  value: DatePeriodValue;
  onChange: (next: DatePeriodValue) => void;
  allowAll?: boolean;
}

export function DatePeriodFilter({
  value,
  onChange,
  allowAll = true,
}: DatePeriodFilterProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const todayStr = getTodayDateStr();
  const isToday = value.mode === "day" && value.dateStr === todayStr;

  const handleStep = (delta: -1 | 1) => {
    const base = parseLocalDate(value.dateStr);
    if (value.mode === "month") {
      base.setDate(1);
      base.setMonth(base.getMonth() + delta);
    } else {
      base.setDate(base.getDate() + delta);
    }
    onChange({
      mode: value.mode === "all" ? "day" : value.mode,
      dateStr: toDateStr(base),
    });
  };

  const handleOpenPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === "function") {
        el.showPicker();
      } else {
        el.click();
      }
    } catch {
      el.focus();
    }
  };

  const monthValue = value.dateStr.slice(0, 7);

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-white p-1 text-xs">
      <div className="inline-flex items-center rounded-lg bg-[#F4F7F6] p-0.5">
        <button
          type="button"
          onClick={() => onChange({ mode: "day", dateStr: value.dateStr })}
          className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
            value.mode === "day"
              ? "bg-[#0E2A2E] text-white"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Hari
        </button>
        <button
          type="button"
          onClick={() => onChange({ mode: "month", dateStr: value.dateStr })}
          className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
            value.mode === "month"
              ? "bg-[#0E2A2E] text-white"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Bulan
        </button>
        {allowAll && (
          <button
            type="button"
            onClick={() => onChange({ mode: "all", dateStr: value.dateStr })}
            className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
              value.mode === "all"
                ? "bg-[#0E2A2E] text-white"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Semua
          </button>
        )}
      </div>

      {value.mode !== "all" ? (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            title={value.mode === "month" ? "Bulan sebelumnya" : "Hari sebelumnya"}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition hover:bg-[#F4F7F6] hover:text-foreground"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <div className="relative inline-flex items-center">
            <button
              type="button"
              onClick={handleOpenPicker}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-foreground transition hover:bg-[#F4F7F6]"
              title="Pilih tanggal atau bulan"
            >
              <Calendar className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              <span>{formatPeriodLabel(value)}</span>
            </button>
            <input
              ref={inputRef}
              type={value.mode === "month" ? "month" : "date"}
              value={value.mode === "month" ? monthValue : value.dateStr}
              onChange={(e) => {
                const raw = e.target.value;
                if (!raw) return;
                onChange({
                  mode: value.mode,
                  dateStr: value.mode === "month" ? `${raw}-01` : raw,
                });
              }}
              aria-label="Pilih tanggal filter"
              className="pointer-events-none absolute inset-0 h-0 w-0 opacity-0"
            />
          </div>

          <button
            type="button"
            onClick={() => handleStep(1)}
            title={value.mode === "month" ? "Bulan berikutnya" : "Hari berikutnya"}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition hover:bg-[#F4F7F6] hover:text-foreground"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-muted-foreground">
          <Calendar className="h-3.5 w-3.5" aria-hidden />
          Semua Periode
        </span>
      )}

      {!isToday && (
        <button
          type="button"
          onClick={() => onChange(createTodayPeriod())}
          className="cursor-pointer rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-[#0E2A2E] transition hover:bg-[#F4F7F6]"
        >
          Hari Ini
        </button>
      )}
    </div>
  );
}
