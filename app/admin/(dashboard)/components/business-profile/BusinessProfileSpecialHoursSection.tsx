"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, RefreshCw } from "lucide-react";
import {
  AdminActionButton,
  AdminActionLink,
  AdminPill,
  AdminSurface,
} from "@/components/admin/AdminChrome";
import { adminMutateJson } from "@/lib/admin-fetch";
import {
  KAKAO_BUSINESS_URL,
  NAVER_SMARTPLACE_URL,
  type SpecialHoursSyncPreview,
  type SpecialHoursSyncResult,
} from "@/lib/business-profile-special-hours-shared";
import { useAdminApi } from "../useAdminApi";
import { useCopyFeedback } from "../shared";

const SOURCE_LABELS = {
  kasi: "한국천문연구원 특일 API",
  "google-ics": "Google 공식 공휴일",
  static: "내장 정적 테이블(폴백)",
} as const;

const ACTION_LABELS = {
  add: "추가",
  update: "변경",
  remove: "삭제",
} as const;

function formatChecklistText(preview: SpecialHoursSyncPreview): string {
  const desiredItems = preview.desiredItems ?? [];
  if (desiredItems.length === 0) {
    return `${preview.today} ~ ${preview.horizonEnd} 기간 내 등록된 휴진·변경 일정이 없습니다.`;
  }
  return desiredItems
    .map((item) => {
      const status = item.closed ? "휴진" : `${item.openTime} - ${item.closeTime}`;
      return `${item.date} (${item.label}): ${status}`;
    })
    .join("\n");
}

export function BusinessProfileSpecialHoursSection() {
  const { data, loading, error, refetch } = useAdminApi<SpecialHoursSyncPreview>(
    "/api/admin/business-profile/special-hours",
  );
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const { feedback: copyFeedback, copy } = useCopyFeedback<"checklist">();
  const copied = copyFeedback?.key === "checklist" && copyFeedback.status === "copied";

  const handleSyncNow = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await adminMutateJson<{ data: SpecialHoursSyncResult }>(
        "/api/admin/business-profile/special-hours",
        "POST",
      );
      const result = res.data;
      if (result.status === "synced") {
        setSyncMessage({
          tone: "ok",
          text: `구글 비즈니스 프로필에 ${result.appliedCount}건의 특별 영업시간을 반영했습니다.`,
        });
      } else if (result.status === "unchanged") {
        setSyncMessage({
          tone: "ok",
          text: "구글 비즈니스 프로필과 이미 일치해 변경할 내용이 없습니다.",
        });
      } else if (result.status === "skipped") {
        setSyncMessage({ tone: "error", text: result.message });
      }
      await refetch();
    } catch (err) {
      setSyncMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "구글 비즈니스 프로필 반영에 실패했습니다.",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyChecklist = async () => {
    if (!data) return;
    const ok = await copy(formatChecklistText(data), "checklist");
    if (!ok) {
      setSyncMessage({ tone: "error", text: "클립보드 복사에 실패했습니다." });
    }
  };

  const desiredItems = data?.desiredItems ?? [];
  const diffs = data?.diffs ?? [];

  const pill = (() => {
    if (loading || !data) return null;
    if (!data.configured) return <AdminPill tone="white">구글 미연결</AdminPill>;
    if (data.error) return <AdminPill tone="warning">조회 오류</AdminPill>;
    if (!data.holidaySyncSafe) return <AdminPill tone="warning">공휴일 폴백(보류)</AdminPill>;
    if (data.hasChanges) return <AdminPill tone="warning">반영 필요 {diffs.length}건</AdminPill>;
    return <AdminPill tone="success">구글 일치</AdminPill>;
  })();

  return (
    <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900">공휴일·임시휴진 외부 채널 동기화</h2>
            {pill}
          </div>
          {data && (
            <p className="mt-1 text-xs text-slate-600">
              기준 기간: {data.today} ~ {data.horizonEnd} (향후 180일) · 공휴일 출처:{" "}
              <span className="font-medium text-slate-800">{SOURCE_LABELS[data.holidaySource]}</span>
              {" · "}매일 새벽 자동 동기화
            </p>
          )}
        </div>
        <AdminActionLink tone="dark" href="/admin/operations/settings">
          휴진·예외 일정 편집
        </AdminActionLink>
      </div>

      {error ? (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{error}</p>
      ) : loading || !data ? (
        <p role="status" className="mt-4 text-sm text-slate-600">
          공휴일 및 구글 특별 영업시간 상태를 확인하는 중…
        </p>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">구글 비즈니스 프로필 (자동 연동)</h3>
              {data.configured && (
                <AdminActionButton
                  tone="primary"
                  onClick={handleSyncNow}
                  disabled={syncing || Boolean(data.error) || !data.holidaySyncSafe || !data.hasChanges}
                  className="min-h-9 px-3 text-xs"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} aria-hidden="true" />
                  {syncing ? "반영 중…" : "구글 프로필에 지금 반영"}
                </AdminActionButton>
              )}
            </div>

            {syncMessage && (
              <p
                role="status"
                className={`mt-2.5 rounded-lg px-3 py-2 text-xs font-medium ${
                  syncMessage.tone === "ok"
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-rose-50 text-rose-800"
                }`}
              >
                {syncMessage.text}
              </p>
            )}

            {!data.configured ? (
              <p className="mt-2.5 text-xs text-slate-600">
                Google Business Profile API 환경변수가 설정되지 않았습니다.
              </p>
            ) : data.error ? (
              <p className="mt-2.5 text-xs text-amber-800">{data.error}</p>
            ) : !data.holidaySyncSafe ? (
              <p className="mt-2.5 text-xs text-amber-800">
                공휴일 실시간 조회에 실패해 내장 정적 테이블로 폴백 중입니다. 임시공휴일 누락 방지를 위해 자동 덮어쓰기를 보류했습니다.
              </p>
            ) : data.hasChanges ? (
              <ul className="mt-3 divide-y divide-slate-200/70 rounded-lg border border-slate-200 bg-white">
                {diffs.slice(0, 8).map((diff) => (
                  <li key={diff.date} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold tabular-nums text-slate-900">{diff.date}</span>
                      <span className="ml-1.5 text-slate-600">{diff.label}</span>
                    </div>
                    <span className="shrink-0 font-medium text-amber-800">
                      [{ACTION_LABELS[diff.action]}] {diff.targetSummary}
                    </span>
                  </li>
                ))}
                {diffs.length > 8 && (
                  <li className="px-3 py-2 text-xs text-slate-500">
                    외 {diffs.length - 8}건 더 있음
                  </li>
                )}
              </ul>
            ) : (
              <p className="mt-2.5 text-xs text-slate-600">
                향후 180일 기준 {desiredItems.length}건이 구글 비즈니스 프로필과 일치합니다.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">네이버 · 카카오 수동 반영 체크</h3>
              <AdminActionButton
                tone="dark"
                onClick={handleCopyChecklist}
                disabled={desiredItems.length === 0}
                className="min-h-9 px-3 text-xs"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                {copied ? "복사됨" : "일정 복사"}
              </AdminActionButton>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              네이버 스마트플레이스와 카카오맵은 공식 수정 API가 없어 직접 입력이 필요합니다.
              네이버 예약을 쓰신다면 예약 휴무일도 함께 확인해 주세요.
            </p>

            {desiredItems.length > 0 ? (
              <ul className="mt-3 max-h-40 divide-y divide-slate-200/70 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                {desiredItems.map((item) => (
                  <li key={item.date} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold tabular-nums text-slate-900">{item.date}</span>
                      <span className="ml-1.5 text-slate-600">{item.label}</span>
                    </div>
                    <span className={`shrink-0 font-medium ${item.closed ? "text-rose-700" : "text-sky-700"}`}>
                      {item.closed ? "휴진" : `${item.openTime} - ${item.closeTime}`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-slate-500">향후 180일 내 등록된 공휴일·예외 일정이 없습니다.</p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={NAVER_SMARTPLACE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100"
              >
                네이버 스마트플레이스
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <a
                href={KAKAO_BUSINESS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100"
              >
                카카오맵 매장관리
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      )}
    </AdminSurface>
  );
}
