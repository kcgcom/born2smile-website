"use client";

import type { ClinicStatusDetail } from "@/lib/clinic-status";

type BadgeVariant = "inline" | "subtle" | "dark";
type BadgeSize = "sm" | "md";

export interface StatusTone {
  dot: string;
  ping?: string;
  onPrimaryDot: string;
  text: string;
  subtle: string;
  dark: string;
}

export function getStatusTone(detail: ClinicStatusDetail): StatusTone {
  const isAmber =
    detail.status === "closing_soon"
    || detail.status === "lunch"
    || detail.reason === "preparing";

  if (detail.status === "open") {
    return {
      dot: "bg-emerald-500",
      ping: "bg-emerald-400",
      onPrimaryDot: "bg-emerald-300",
      text: "text-emerald-700",
      subtle: "border-emerald-200/80 bg-emerald-50/90 text-emerald-800",
      dark: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
    };
  }

  if (isAmber) {
    return {
      dot: "bg-amber-500",
      onPrimaryDot: "bg-amber-300",
      text: "text-amber-800",
      subtle: "border-amber-200/90 bg-amber-50/90 text-amber-900",
      dark: "border-amber-500/30 bg-amber-500/15 text-amber-200",
    };
  }

  if (detail.status === "closed") {
    return {
      dot: "bg-rose-500",
      onPrimaryDot: "bg-rose-300",
      text: "text-rose-700",
      subtle: "border-rose-200/80 bg-rose-50/85 text-rose-800",
      dark: "border-rose-500/30 bg-rose-500/15 text-rose-300",
    };
  }

  return {
    dot: "bg-slate-400",
    onPrimaryDot: "bg-white/75",
    text: "text-[var(--muted)]",
    subtle: "border-slate-200 bg-slate-100/90 text-slate-700",
    dark: "border-gray-700 bg-gray-800 text-gray-300",
  };
}

export function ClinicStatusBadge({
  detail,
  variant = "subtle",
  size = "sm",
  className = "",
}: {
  detail: ClinicStatusDetail;
  variant?: BadgeVariant;
  size?: BadgeSize;
  className?: string;
}) {
  const tone = getStatusTone(detail);

  if (variant === "inline") {
    const textSize = size === "md" ? "text-sm" : "text-xs";
    return (
      <span
        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-semibold ${tone.text} ${textSize} ${className}`}
      >
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          {tone.ping && (
            <span
              className={`absolute inline-flex h-full w-full rounded-full opacity-60 motion-safe:animate-ping ${tone.ping}`}
            />
          )}
          <span className={`relative inline-flex h-2 w-2 rounded-full ${tone.dot}`} />
        </span>
        <span>{detail.badgeLabel}</span>
      </span>
    );
  }

  const boxTone = variant === "dark" ? tone.dark : tone.subtle;
  const sizeClass = size === "md"
    ? "gap-1.5 px-2.5 py-1 text-sm font-semibold"
    : "gap-1.5 px-2 py-0.5 text-xs font-semibold";

  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md border ${boxTone} ${sizeClass} ${className}`}
    >
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
        {tone.ping && (
          <span
            className={`absolute inline-flex h-full w-full rounded-full opacity-60 motion-safe:animate-ping ${tone.ping}`}
          />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${tone.dot}`} />
      </span>
      <span>{detail.badgeLabel}</span>
    </span>
  );
}
