"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import { AdminActionButton, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";

interface ToolbarStatus {
  label: string;
  tone: "amber" | "sky" | "slate";
}

export function InlineEditToolbarShell({
  title,
  pillLabel = "관리자",
  pillDesktopLabel,
  topClass = "top-[76px]",
  maxWidthClass = "max-w-7xl",
  status,
  actions,
  belowBar,
  resizeKey,
}: {
  title: string;
  pillLabel?: string;
  pillDesktopLabel?: string;
  topClass?: string;
  maxWidthClass?: string;
  status?: ToolbarStatus;
  actions: ReactNode;
  belowBar?: ReactNode;
  resizeKey?: string | number | boolean;
}) {
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const [toolbarHeight, setToolbarHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    const element = toolbarRef.current;
    if (!element) return;

    const syncToolbarHeight = () => {
      setToolbarHeight(Math.ceil(element.getBoundingClientRect().height));
    };

    syncToolbarHeight();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(syncToolbarHeight);
      observer.observe(element);
      window.addEventListener("resize", syncToolbarHeight);
      return () => {
        observer.disconnect();
        window.removeEventListener("resize", syncToolbarHeight);
      };
    }

    window.addEventListener("resize", syncToolbarHeight);
    return () => window.removeEventListener("resize", syncToolbarHeight);
  }, [resizeKey]);

  return (
    <>
      <AdminSurface
        tone="dark"
        className={`fixed ${topClass} right-0 left-0 z-40`}
        ref={toolbarRef}
      >
        <div className="px-4 py-2">
          <div className={`mx-auto flex ${maxWidthClass} items-center gap-2`}>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <AdminPill tone="amber" className="shrink-0 tracking-[0.02em]">
                {pillDesktopLabel ? (
                  <>
                    <span className="hidden sm:inline">{pillDesktopLabel}</span>
                    <span className="sm:hidden">{pillLabel}</span>
                  </>
                ) : (
                  pillLabel
                )}
              </AdminPill>
              <p className="hidden truncate text-sm font-medium text-slate-100 md:block">
                {title}
              </p>
              {status && (
                <span
                  className={`hidden shrink-0 items-center rounded-md border px-2 py-0.5 text-xs font-semibold leading-4 lg:inline-flex ${
                    status.tone === "amber"
                      ? "border-amber-300/25 bg-amber-400/10 text-amber-100"
                      : status.tone === "sky"
                        ? "border-sky-300/25 bg-sky-400/10 text-sky-100"
                        : "border-white/10 bg-white/6 text-slate-200"
                  }`}
                >
                  {status.label}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">{actions}</div>
          </div>
        </div>
        {belowBar}
      </AdminSurface>
      <div
        aria-hidden="true"
        className="h-[52px]"
        style={toolbarHeight ? { height: `${toolbarHeight}px` } : undefined}
      />
    </>
  );
}

export function InlineMetaSectionHeader({
  title,
  subtitle,
  badge,
  collapsed,
  onToggleCollapsed,
  onReset,
  resetLabel = "되돌리기",
  resetDisabled = false,
  toggleDisabled = false,
}: {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onReset: () => void;
  resetLabel?: string;
  resetDisabled?: boolean;
  toggleDisabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="text-sm font-semibold text-slate-900">{title}</p>
        {subtitle && <p className="mt-1 text-xs font-medium text-slate-400">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2 self-start">
        {badge}
        <AdminActionButton
          type="button"
          onClick={onToggleCollapsed}
          disabled={toggleDisabled}
          tone="dark"
          className="px-3 py-2 text-xs"
        >
          {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
          {collapsed ? "펼치기" : "접기"}
        </AdminActionButton>
        <AdminActionButton
          type="button"
          onClick={onReset}
          disabled={resetDisabled}
          tone="dark"
          className="px-3 py-2 text-xs"
        >
          <RotateCcw size={13} />
          {resetLabel}
        </AdminActionButton>
      </div>
    </div>
  );
}
