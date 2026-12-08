"use client";

import { AdminSurface } from "@/components/admin/AdminChrome";

interface MetricCardProps {
  label: string;
  value: string | number;
  change?: number | null;
  changeUnit?: "%" | "%p";
  color?: string;
  loading?: boolean;
  invertChange?: boolean;
  variant?: "default" | "compact" | "elevated";
  className?: string;
}

export function MetricCard({
  label,
  value,
  change,
  changeUnit = "%",
  color,
  loading = false,
  invertChange = false,
  variant = "default",
  className,
}: MetricCardProps) {
  const surfaceClassName = variant === "compact"
    ? "rounded-xl border-[var(--border)] bg-[var(--background)]/80 p-3 text-center shadow-none"
    : variant === "elevated"
      ? "rounded-2xl p-4 text-center"
      : "rounded-2xl bg-[var(--background)]/85 p-4 text-center";

  return (
    <AdminSurface tone="white" className={className ? `${surfaceClassName} ${className}` : surfaceClassName}>
      {loading ? (
        <div className="mx-auto h-8 w-16 animate-pulse rounded bg-[var(--border)]" />
      ) : (
        <p className={`text-2xl font-bold tabular-nums ${color ?? "text-[var(--foreground)]"}`}>
          {value}
        </p>
      )}
      <p className="mt-0.5 text-xs text-[var(--muted)]">{label}</p>
      {change !== undefined && (
        <p className="mt-1 text-xs tabular-nums">
          {change === null ? (
            <span className="text-[var(--muted)]">—</span>
          ) : (
            <span
              className={change === 0 ? "text-slate-600" : (invertChange ? change < 0 : change > 0) ? "text-green-700" : "text-red-700"}
              aria-label={`${Math.abs(change)}${changeUnit} ${change === 0 ? "변화 없음" : change > 0 ? "증가" : "감소"}${invertChange ? " · 낮을수록 좋음" : ""}`}
            >
              {change === 0 ? "—" : change > 0 ? "▲" : "▼"} {Math.abs(change)}{changeUnit}
            </span>
          )}
        </p>
      )}
    </AdminSurface>
  );
}
