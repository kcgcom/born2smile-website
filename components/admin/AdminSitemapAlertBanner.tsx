"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, X } from "lucide-react";
import { adminFetch, adminMutateJson } from "@/lib/admin-fetch";
import { SITEMAP_ENDPOINT, SITEMAP_PATH } from "@/lib/admin-navigation";
import type { SitemapSyncHealth } from "@/lib/sitemap-sync-cache";

type BannerFeedback =
  | { pathname: string; kind: "resolved" }
  | { pathname: string; kind: "still_mismatched" }
  | { pathname: string; kind: "error"; message: string };

function isSitemapSyncHealth(value: unknown): value is SitemapSyncHealth {
  return (
    typeof value === "object"
    && value !== null
    && typeof (value as SitemapSyncHealth).alert === "boolean"
    && typeof (value as SitemapSyncHealth).status === "string"
  );
}

export function AdminSitemapAlertBanner() {
  const pathname = usePathname();
  const isSitemapPage = pathname === SITEMAP_PATH;
  const [health, setHealth] = useState<SitemapSyncHealth | null>(null);
  const [revalidating, setRevalidating] = useState(false);
  const [feedback, setFeedback] = useState<BannerFeedback | null>(null);

  useEffect(() => {
    if (isSitemapPage) return;

    const controller = new AbortController();
    let cancelled = false;

    async function checkHealth() {
      try {
        const response = await adminFetch(`${SITEMAP_ENDPOINT}?view=health`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok || cancelled) return;
        const json = (await response.json()) as { data?: unknown };
        if (!cancelled && isSitemapSyncHealth(json?.data)) {
          setHealth(json.data);
        }
      } catch {
        // Silent background check: never block admin pages on health check failure.
      }
    }

    void checkHealth();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isSitemapPage]);

  if (isSitemapPage) return null;

  const activeFeedback = feedback?.pathname === pathname ? feedback : null;

  const handleRevalidate = async () => {
    if (revalidating) return;
    setRevalidating(true);
    setFeedback(null);

    try {
      await adminMutateJson(
        "/api/admin/revalidate",
        "POST",
        { target: "sitemap" },
        "사이트맵 캐시를 갱신하지 못했습니다.",
      );

      const response = await adminFetch(`${SITEMAP_ENDPOINT}?view=health&refresh=1`, {
        cache: "no-store",
      });
      if (!response.ok) {
        const err = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(err?.message ?? "사이트맵 상태를 다시 확인하지 못했습니다.");
      }

      const json = (await response.json()) as { data?: unknown };
      if (!isSitemapSyncHealth(json?.data)) {
        throw new Error("사이트맵 상태를 다시 확인하지 못했습니다.");
      }

      const nextHealth = json.data;
      setHealth(nextHealth);
      setFeedback(
        nextHealth.alert === false
          ? { pathname, kind: "resolved" }
          : { pathname, kind: "still_mismatched" },
      );
    } catch (error) {
      setFeedback({
        pathname,
        kind: "error",
        message: error instanceof Error ? error.message : "사이트맵 캐시를 갱신하지 못했습니다.",
      });
    } finally {
      setRevalidating(false);
    }
  };

  if (activeFeedback?.kind === "resolved") {
    return (
      <div
        role="status"
        className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] leading-5 text-emerald-950 sm:mb-5 sm:px-4 sm:text-sm"
      >
        <div className="flex min-w-0 items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <p className="min-w-0 break-keep font-medium">
            사이트맵 캐시를 갱신해 정상 일치를 확인했습니다.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFeedback(null)}
          aria-label="완료 안내 닫기"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:min-h-8"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>닫기</span>
        </button>
      </div>
    );
  }

  if (!health?.alert) return null;

  const warningText = health.status === "sitemap_unavailable"
    ? "공개 사이트맵(/sitemap.xml)을 조회하지 못했습니다"
    : `사이트맵 불일치 감지 (누락 ${health.missingCount} · 초과 ${health.extraCount})`;

  return (
    <div
      role="alert"
      className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] leading-5 text-amber-950 sm:mb-5 sm:px-4 sm:text-sm"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2 sm:items-center">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:mt-0" aria-hidden="true" />
          <p className="min-w-0 break-keep font-medium">{warningText}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={revalidating}
            onClick={handleRevalidate}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-950 shadow-2xs transition-colors hover:bg-amber-100/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 disabled:opacity-60 sm:min-h-8"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 shrink-0 ${revalidating ? "animate-spin motion-reduce:animate-none" : ""}`}
              aria-hidden="true"
            />
            {revalidating ? "갱신 중…" : "사이트맵 캐시 갱신"}
          </button>
          <Link
            href={SITEMAP_PATH}
            className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold text-amber-900 underline-offset-2 hover:bg-amber-100/70 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 sm:min-h-8"
          >
            사이트맵 점검 →
          </Link>
        </div>
      </div>

      {activeFeedback?.kind === "still_mismatched" && (
        <p className="mt-2 border-t border-amber-200/80 pt-2 text-xs leading-5 text-amber-900 break-keep">
          캐시를 갱신했지만 아직 불일치가 남아 있습니다. 잠시 후 다시 확인하거나 사이트맵 점검에서 확인해 주세요.
        </p>
      )}
      {activeFeedback?.kind === "error" && (
        <p className="mt-2 border-t border-amber-200/80 pt-2 text-xs leading-5 font-medium text-red-800 break-keep">
          {activeFeedback.message}
        </p>
      )}
    </div>
  );
}
