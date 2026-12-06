"use client";

import { useState } from "react";
import { AdminActionButton, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { formatDateTimeKST } from "@/lib/date";
import type { IndexNowHistory, IndexNowRun } from "@/lib/indexnow";
import { AdminErrorState } from "./AdminErrorState";
import { useAdminApi, useAdminMutation } from "./useAdminApi";
import type { AdminBlogPost } from "./blog/blog-helpers";

export const INDEXNOW_STATUS: Record<IndexNowRun["status"], string> = {
  accepted: "접수 완료",
  pending_validation: "키 검증 대기",
  no_urls: "대상 URL 없음",
  missing_key: "키 미설정",
  failed: "제출 실패",
  skipped_dev: "개발 환경 자동 제출 생략",
};

export const INDEXNOW_SOURCE: Record<IndexNowRun["source"], string> = {
  scheduled: "예약 발행 작업",
  post_publish: "글 발행",
  post_update: "글 수정",
  revision_apply: "리비전 적용",
  research_update: "연구 자료 수정",
  site_config_update: "병원 설정 변경",
  manual: "수동 제출",
};

function IndexNowRunDetails({ run }: { run: IndexNowRun }) {
  return (
    <>
      <p className="mt-1 font-medium text-slate-900">{INDEXNOW_STATUS[run.status]}</p>
      <p className="mt-1 text-sm text-slate-600">
        <time dateTime={run.ran_at}>{formatDateTimeKST(run.ran_at)}</time> · {INDEXNOW_SOURCE[run.source]}
      </p>
      <p className="text-sm text-slate-600">
        URL {run.url_count.toLocaleString("ko-KR")}개
        {run.http_status !== null && ` · HTTP ${run.http_status}`}
      </p>
    </>
  );
}

export function IndexNowTab() {
  const [slug, setSlug] = useState("");
  const [submitNotice, setSubmitNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const posts = useAdminApi<AdminBlogPost[]>("/api/admin/blog-posts?status=published");
  const endpoint = slug ? `/api/admin/indexnow-status?slug=${encodeURIComponent(slug)}` : "/api/admin/indexnow-status";
  const { data, loading, error, refetch } = useAdminApi<IndexNowHistory>(endpoint);
  const { mutate: submitIndexNow, loading: submitting } = useAdminMutation<{ message?: string }>();

  const handleManualPostSubmit = async () => {
    if (!slug || submitting) return;
    setSubmitNotice(null);
    const result = await submitIndexNow("/api/admin/indexnow-submit", "POST", { mode: "post", slug });
    if (result.error) {
      setSubmitNotice({ tone: "error", message: result.error });
      return;
    }
    setSubmitNotice({ tone: "success", message: result.data?.message ?? "IndexNow 제출을 완료했습니다." });
    refetch();
  };

  return (
    <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
      <h1 className="text-xl font-bold text-slate-900">IndexNow 자동 제출</h1>
      <p className="mt-1 text-sm text-slate-600">IndexNow 접수 후 실제 색인 여부는 검색엔진에서 확인할 수 있습니다.</p>
      <label className="mt-3 block w-full max-w-xl text-sm text-slate-700">
        조회할 공개 게시물
        <select
          className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
          value={slug}
          onChange={(event) => {
            setSlug(event.target.value);
            setSubmitNotice(null);
          }}
        >
          <option value="">사이트 전체</option>
          {posts.data?.map((post) => (
            <option key={post.slug} value={post.slug}>{post.title}</option>
          ))}
        </select>
      </label>
      {posts.loading && <p role="status" className="mt-2 text-sm text-slate-600">공개 게시물을 불러오는 중입니다.</p>}
      {posts.error && (
        <AdminErrorState message="공개 게시물 목록을 불러오지 못했습니다." onRetry={posts.refetch} />
      )}
      {loading && <p role="status" className="mt-3 text-sm text-slate-600">제출 기록을 불러오는 중입니다.</p>}
      {error && <AdminErrorState message={error} onRetry={refetch} />}
      {!loading && !error && data && (
        data.storageReady ? (
          slug && !data.post ? (
            <p className="mt-3 text-sm text-slate-600">공개된 게시물을 찾을 수 없습니다.</p>
          ) : <>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-3">
                <h2 className="text-sm font-medium text-slate-700">{data.post ? "게시물 제출 상태" : "최근 실행"}</h2>
                {data.post ? <>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <AdminPill tone={data.post.needsSubmission ? "warning" : "white"}>
                      {data.post.needsSubmission ? "제출 필요" : "최신 수정본 접수 완료"}
                    </AdminPill>
                    <AdminActionButton
                      type="button"
                      tone={data.post.needsSubmission ? "primary" : "dark"}
                      disabled={submitting}
                      onClick={handleManualPostSubmit}
                      className="min-h-9 px-3 py-1.5 text-xs"
                    >
                      {submitting ? "제출 중…" : data.post.needsSubmission ? "지금 제출" : "다시 제출"}
                    </AdminActionButton>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    최근 수정 <time dateTime={data.post.updatedAt}>{formatDateTimeKST(data.post.updatedAt)}</time>
                  </p>
                </> : data.latest ? <IndexNowRunDetails run={data.latest} />
                  : <p className="mt-1 text-sm text-slate-600">실행 기록이 없습니다.</p>}
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <h2 className="text-sm font-medium text-slate-700">최근 접수</h2>
                {data.latestAccepted ? <IndexNowRunDetails run={data.latestAccepted} /> : <p className="mt-1 text-sm text-slate-600">접수 기록이 없습니다.</p>}
              </div>
            </div>
            {submitNotice && (
              <AdminNotice tone={submitNotice.tone} className="mt-3">{submitNotice.message}</AdminNotice>
            )}
          </>
        ) : <p className="mt-3 text-sm text-slate-600">기록을 보려면 IndexNow 기록 테이블을 적용해야 합니다.</p>
      )}
    </AdminSurface>
  );
}
