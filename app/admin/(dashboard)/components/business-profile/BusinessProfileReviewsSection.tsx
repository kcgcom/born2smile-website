"use client";

import { useState } from "react";
import { ExternalLink, Star } from "lucide-react";
import { AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import type { BusinessProfileReviewsSection } from "@/lib/admin-business-profile";

const COUNT = new Intl.NumberFormat("ko-KR");
const DATE_FORMAT = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function formatReviewDate(iso: string | null) {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return DATE_FORMAT.format(parsed);
}

export function BusinessProfileReviewsSection({
  section,
  manageUrl,
}: {
  section: BusinessProfileReviewsSection;
  manageUrl?: string | null;
}) {
  const [onlyUnreplied, setOnlyUnreplied] = useState(false);

  const visibleItems = section.status === "ok"
    ? (onlyUnreplied ? section.items.filter((item) => !item.hasReply) : section.items)
    : [];

  return (
    <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[var(--foreground)]">구글 리뷰 현황</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            최근 등록·수정된 구글 리뷰와 병원 답변 여부를 확인합니다.
          </p>
        </div>
        <a
          href={manageUrl || "https://business.google.com/"}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-700 lg:min-h-9"
        >
          구글에서 관리
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {section.status === "unavailable" ? (
        <p className="mt-4 rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-600">
          {section.message}
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-600">평균 별점</p>
              <p className="mt-1 flex items-center gap-1 text-lg font-bold tabular-nums text-slate-900">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                {section.averageRating !== null ? section.averageRating.toFixed(1) : "—"}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-600">누적 리뷰</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
                {COUNT.format(section.totalReviewCount)}건
              </p>
            </div>
            <div className={`rounded-xl p-3 ${section.unrepliedCount > 0 ? "bg-amber-50" : "bg-slate-50"}`}>
              <p className={`text-xs ${section.unrepliedCount > 0 ? "text-amber-900" : "text-slate-600"}`}>
                최근 {section.recentCount}건 중 미답변
              </p>
              <p className={`mt-1 text-lg font-bold tabular-nums ${section.unrepliedCount > 0 ? "text-amber-950" : "text-slate-900"}`}>
                {COUNT.format(section.unrepliedCount)}건
              </p>
            </div>
          </div>

          {section.items.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div role="group" aria-label="리뷰 필터" className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  aria-pressed={!onlyUnreplied}
                  onClick={() => setOnlyUnreplied(false)}
                  className={`min-h-11 rounded-lg px-3 py-1.5 text-sm font-medium lg:min-h-8 ${
                    !onlyUnreplied ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                  }`}
                >
                  전체 ({section.items.length})
                </button>
                <button
                  type="button"
                  aria-pressed={onlyUnreplied}
                  onClick={() => setOnlyUnreplied(true)}
                  className={`min-h-11 rounded-lg px-3 py-1.5 text-sm font-medium lg:min-h-8 ${
                    onlyUnreplied ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                  }`}
                >
                  미답변 ({section.unrepliedCount})
                </button>
              </div>
            </div>
          )}

          {visibleItems.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
              {onlyUnreplied ? "최근 리뷰 중 미답변 리뷰가 없습니다." : "표시할 구글 리뷰가 없습니다."}
            </p>
          ) : (
            <ul className="mt-3 max-h-[28rem] space-y-2.5 overflow-y-auto pr-1">
              {visibleItems.map((review) => (
                <li key={review.id} className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{review.reviewerName}</span>
                      <span
                        aria-label={`별점 ${review.rating}점`}
                        className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-700"
                      >
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                        {review.rating}
                      </span>
                      <span className="text-xs text-slate-500">
                        {formatReviewDate(review.updateTime ?? review.createTime)}
                      </span>
                    </div>
                    <AdminPill tone={review.hasReply ? "success" : "warning"}>
                      {review.hasReply ? "답변 완료" : "미답변"}
                    </AdminPill>
                  </div>
                  {review.comment ? (
                    <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">
                      {review.comment}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">별점만 등록된 리뷰입니다.</p>
                  )}
                  {review.replyComment && (
                    <div className="mt-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                      <p className="font-semibold text-slate-800">
                        병원 답변{review.replyUpdateTime ? ` · ${formatReviewDate(review.replyUpdateTime)}` : ""}
                      </p>
                      <p className="mt-1 whitespace-pre-line break-words leading-5">{review.replyComment}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </AdminSurface>
  );
}
