"use client";

import { CalendarOff, Clock, Coffee, Phone } from "lucide-react";
import type { ClinicStatusDetail } from "@/lib/clinic-status";

type BadgeVariant = "pill" | "inline" | "dark";
type BadgeSize = "sm" | "md";

interface StatusTone {
  badge: string;
  dot: string;
  ping?: string;
  icon: typeof Clock;
}

function getTone(detail: ClinicStatusDetail, dark: boolean): StatusTone {
  const isEmergencyOrExceptionClosed =
    detail.reason === "exception_closed" || detail.reason === "emergency_closed";

  if (detail.status === "open") {
    return dark
      ? {
          badge: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
          dot: "bg-emerald-400",
          ping: "bg-emerald-400",
          icon: Clock,
        }
      : {
          badge: "border-emerald-200/80 bg-emerald-50 text-emerald-800",
          dot: "bg-emerald-500",
          ping: "bg-emerald-400",
          icon: Clock,
        };
  }

  if (detail.status === "closing_soon" || detail.status === "lunch" || isEmergencyOrExceptionClosed) {
    const icon = detail.status === "lunch"
      ? Coffee
      : isEmergencyOrExceptionClosed
        ? CalendarOff
        : Clock;
    return dark
      ? {
          badge: "border-amber-500/30 bg-amber-500/15 text-amber-200",
          dot: "bg-amber-400",
          icon,
        }
      : {
          badge: "border-amber-200/90 bg-amber-50 text-amber-900",
          dot: "bg-amber-500",
          icon,
        };
  }

  if (detail.status === "unknown") {
    return dark
      ? {
          badge: "border-gray-700 bg-gray-800 text-gray-300",
          dot: "bg-gray-400",
          icon: Phone,
        }
      : {
          badge: "border-slate-200 bg-slate-100 text-slate-700",
          dot: "bg-slate-400",
          icon: Phone,
        };
  }

  return dark
    ? {
        badge: "border-gray-700 bg-gray-800 text-gray-300",
        dot: "bg-gray-400",
        icon: CalendarOff,
      }
    : {
        badge: "border-slate-200 bg-slate-100 text-slate-700",
        dot: "bg-slate-400",
        icon: detail.reason === "before_open" || detail.reason === "after_close" ? Clock : CalendarOff,
      };
}

export function getStatusDotClass(detail: ClinicStatusDetail): string {
  if (detail.status === "open") return "bg-emerald-500";
  if (
    detail.status === "closing_soon"
    || detail.status === "lunch"
    || detail.reason === "exception_closed"
    || detail.reason === "emergency_closed"
  ) {
    return "bg-amber-400";
  }
  return "bg-slate-400";
}

export function ClinicStatusBadge({
  detail,
  variant = "pill",
  size = "sm",
  showIcon = true,
  className = "",
}: {
  detail: ClinicStatusDetail;
  variant?: BadgeVariant;
  size?: BadgeSize;
  showIcon?: boolean;
  className?: string;
}) {
  const tone = getTone(detail, variant === "dark");
  const Icon = tone.icon;
  const sizeClass = size === "md"
    ? "gap-1.5 px-3 py-1 text-sm font-semibold"
    : "gap-1.5 px-2.5 py-0.5 text-xs font-semibold";

  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border ${tone.badge} ${sizeClass} ${className}`}
    >
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
        {tone.ping && (
          <span
            className={`absolute inline-flex h-full w-full rounded-full opacity-60 motion-safe:animate-ping ${tone.ping}`}
          />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${tone.dot}`} />
      </span>
      {showIcon && <Icon size={size === "md" ? 14 : 12} aria-hidden="true" className="shrink-0" />}
      <span>{detail.badgeLabel}</span>
    </span>
  );
}
