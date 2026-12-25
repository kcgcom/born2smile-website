"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Eye, Settings, X } from "lucide-react";
import { useAdminAuth } from "@/components/admin/AdminAuthProvider";
import {
  SEASON_THEME_SCHEDULES,
  THEME_PREVIEW_PARAM,
  isSeasonThemeId,
  resolveActiveSeasonTheme,
  type SeasonThemeId,
  type SiteThemeConfig,
} from "./season-schedules";

const subscribeNoop = () => () => {};

function isInternalPath(pathname: string): boolean {
  return pathname.startsWith("/admin") || pathname === "/staff" || pathname.startsWith("/staff/");
}

function applyDocumentSeasonTheme(themeId: SeasonThemeId | null) {
  if (typeof document === "undefined") return;
  if (!themeId || themeId === "default") {
    delete document.documentElement.dataset.seasonTheme;
  } else {
    document.documentElement.dataset.seasonTheme = themeId;
  }
}

export function SeasonThemeSync({ config }: { config: SiteThemeConfig }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const isAdmin = useAdminAuth();
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [collapsed, setCollapsed] = useState(false);

  const internal = isInternalPath(pathname);
  const rawPreview = hydrated && !internal && isAdmin ? searchParams.get(THEME_PREVIEW_PARAM) : null;
  const previewTheme: SeasonThemeId | null = isSeasonThemeId(rawPreview) ? rawPreview : null;

  useEffect(() => {
    if (internal) {
      applyDocumentSeasonTheme(null);
      return;
    }
    const nextTheme = previewTheme ?? resolveActiveSeasonTheme(config);
    applyDocumentSeasonTheme(nextTheme);
  }, [config, internal, previewTheme]);

  if (!hydrated || internal || !previewTheme) {
    return null;
  }

  const updatePreview = (nextTheme: SeasonThemeId | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextTheme) {
      params.set(THEME_PREVIEW_PARAM, nextTheme);
    } else {
      params.delete(THEME_PREVIEW_PARAM);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const activeLabel =
    previewTheme === "default"
      ? "기본 테마 (평상시)"
      : SEASON_THEME_SCHEDULES.find((item) => item.id === previewTheme)?.label ?? previewTheme;

  const focusClass =
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300";

  if (collapsed) {
    return (
      <aside
        aria-label="시즌 테마 미리보기"
        className="fixed bottom-20 left-3 z-50 md:bottom-4 md:left-4"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label={`시즌 테마 미리보기 펼치기 (${activeLabel})`}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-950/88 px-3 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-md transition-colors hover:bg-slate-900 md:min-h-9 md:px-3 md:py-1.5 ${focusClass}`}
        >
          <Eye className="size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
          <span className="max-w-28 truncate">{activeLabel}</span>
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="시즌 테마 미리보기"
      className="fixed bottom-20 left-3 right-3 z-50 flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-950/90 px-2.5 py-1.5 text-xs text-white shadow-xl backdrop-blur-md sm:right-auto sm:w-auto md:bottom-4 md:left-4"
    >
      <Eye className="ml-1 size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
      <span className="sr-only">미리보기: {activeLabel}</span>

      <select
        aria-label="미리보기 테마 선택"
        value={previewTheme}
        onChange={(event) => {
          const next = event.target.value;
          if (isSeasonThemeId(next)) {
            updatePreview(next);
          }
        }}
        className={`min-h-11 min-w-0 flex-1 cursor-pointer rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/18 sm:flex-none md:min-h-8 md:px-2.5 md:py-1 ${focusClass}`}
      >
        <option value="default" className="bg-slate-900 text-white">
          기본 테마 (평상시)
        </option>
        {SEASON_THEME_SCHEDULES.map((item) => (
          <option key={item.id} value={item.id} className="bg-slate-900 text-white">
            {item.label}
          </option>
        ))}
      </select>

      <Link
        href="/admin/operations/settings/theme"
        aria-label="시즌 테마 설정 열기"
        title="시즌 테마 설정"
        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-200 transition-colors hover:bg-white/20 md:min-h-8 md:min-w-8 ${focusClass}`}
      >
        <Settings className="size-3.5" aria-hidden="true" />
      </Link>

      <button
        type="button"
        onClick={() => setCollapsed(true)}
        aria-label="미리보기 바 접기"
        title="미리보기 바 접기"
        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-200 transition-colors hover:bg-white/20 md:min-h-8 md:min-w-8 ${focusClass}`}
      >
        <ChevronDown className="size-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => updatePreview(null)}
        aria-label="테마 미리보기 종료"
        title="미리보기 종료"
        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-200 transition-colors hover:bg-white/20 md:min-h-8 md:min-w-8 ${focusClass}`}
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </aside>
  );
}
