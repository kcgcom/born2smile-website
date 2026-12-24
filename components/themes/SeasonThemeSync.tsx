"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Eye, Settings, X } from "lucide-react";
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

  return (
    <aside
      aria-label="시즌 테마 미리보기"
      className="fixed bottom-20 left-3 right-3 z-50 flex flex-col gap-2 rounded-2xl border border-slate-700/80 bg-slate-950/92 px-3 py-2.5 text-xs text-white shadow-xl backdrop-blur-md md:bottom-5 md:left-5 md:right-auto md:max-w-2xl md:flex-row md:items-center md:gap-2.5 md:px-3.5"
    >
      <div className="flex items-center justify-between gap-2 md:contents">
        <div className="flex items-center gap-1.5 pl-0.5">
          <Eye className="size-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span className="font-semibold break-keep">미리보기</span>
          <span className="sr-only">: {activeLabel}</span>
        </div>

        <div className="flex items-center gap-1.5 md:order-3">
          <Link
            href="/admin/operations/settings/theme"
            className={`inline-flex min-h-11 items-center gap-1 rounded-lg bg-white/10 px-3 py-2 font-medium text-slate-200 break-keep transition-colors hover:bg-white/20 md:min-h-8 md:px-2.5 md:py-1 ${focusClass}`}
          >
            <Settings className="size-3.5 shrink-0" aria-hidden="true" />
            <span>설정</span>
          </Link>
          <button
            type="button"
            onClick={() => updatePreview(null)}
            aria-label="테마 미리보기 종료"
            className={`inline-flex min-h-11 items-center gap-1 rounded-lg bg-white/10 px-3 py-2 font-medium text-slate-200 break-keep transition-colors hover:bg-white/20 md:min-h-8 md:px-2.5 md:py-1 ${focusClass}`}
          >
            <X className="size-3.5 shrink-0" aria-hidden="true" />
            <span>종료</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 md:order-2">
        <button
          type="button"
          aria-pressed={previewTheme === "default"}
          onClick={() => updatePreview("default")}
          className={`inline-flex min-h-11 items-center justify-center rounded-lg px-3 py-2 font-medium break-keep transition-colors md:min-h-8 md:px-2.5 md:py-1 ${focusClass} ${
            previewTheme === "default"
              ? "bg-white text-slate-950"
              : "bg-white/10 text-slate-200 hover:bg-white/20"
          }`}
        >
          기본
        </button>
        {SEASON_THEME_SCHEDULES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={previewTheme === item.id}
            onClick={() => updatePreview(item.id)}
            className={`inline-flex min-h-11 items-center justify-center rounded-lg px-3 py-2 font-medium break-keep transition-colors md:min-h-8 md:px-2.5 md:py-1 ${focusClass} ${
              previewTheme === item.id
                ? item.id === "spring-blossom"
                  ? "bg-[#FBCFE8] text-slate-950"
                  : "bg-amber-300 text-slate-950"
                : "bg-white/10 text-slate-200 hover:bg-white/20"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </aside>
  );
}
