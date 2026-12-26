"use client";

import { useEffect, useRef, useState } from "react";
import { Check, RefreshCw } from "lucide-react";
import { AdminActionButton } from "@/components/admin/AdminChrome";

interface AdminRefreshButtonProps {
  onRefresh: () => Promise<unknown> | unknown;
  isRefreshing: boolean;
  hasError?: boolean;
  disabled?: boolean;
  tone?: "dark" | "danger";
  label?: string;
  refreshingLabel?: string;
  doneLabel?: string;
  ariaLabel?: string;
  title?: string;
  className?: string;
}

export function AdminRefreshButton({
  onRefresh,
  isRefreshing,
  hasError = false,
  disabled = false,
  tone = "dark",
  label = "새로고침",
  refreshingLabel = "조회 중…",
  doneLabel = "확인됨",
  ariaLabel,
  title,
  className = "",
}: AdminRefreshButtonProps) {
  const [justRefreshed, setJustRefreshed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = async () => {
    if (isRefreshing || disabled) return;
    setJustRefreshed(false);
    await onRefresh();
    setJustRefreshed(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setJustRefreshed(false), 2000);
  };

  const showConfirmed = justRefreshed && !isRefreshing && !hasError;

  return (
    <AdminActionButton
      tone={tone}
      className={`min-w-[5.25rem] break-keep ${className}`.trim()}
      disabled={isRefreshing || disabled}
      onClick={handleClick}
      aria-label={ariaLabel}
      title={title}
    >
      {showConfirmed ? (
        <>
          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={2.5} aria-hidden="true" />
          <span className="text-emerald-700">{doneLabel}</span>
        </>
      ) : (
        <>
          <RefreshCw
            className={`h-3.5 w-3.5 shrink-0 ${isRefreshing ? "animate-spin motion-reduce:animate-none" : ""}`}
            aria-hidden="true"
          />
          <span>{isRefreshing ? refreshingLabel : label}</span>
        </>
      )}
    </AdminActionButton>
  );
}
