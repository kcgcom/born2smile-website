"use client";

import { AdminActionLink, AdminPill, AdminStatusRow, AdminSurface } from "@/components/admin/AdminChrome";
import { useAdminAuthState } from "@/components/admin/AdminAuthProvider";
import { shouldAlertCacheWebhookHealth, type CacheWebhookHealth } from "@/lib/admin-cache-health";
import type { SentryIssuesData } from "@/lib/admin-sentry-issues";
import type { IndexingMonitorSummaryData } from "@/lib/admin-indexing-monitor";
import type { ContentPlannerItem } from "@/lib/content-planner";
import { getTodayKST } from "@/lib/date";
import { MIN_REVIEW_RESPONSES, MIN_UNRESOLVED_RESPONSES, MIN_PREVIOUS_SEARCH_CLICKS, MIN_SEARCH_CLICK_DROP, MIN_SEARCH_DROP_PERCENT, overviewContent, type SearchAttention } from "@/lib/admin-overview";
import { BASE_URL } from "@/lib/constants";
import { getAdminPreviewUrl, getBlogPostUrl } from "@/lib/blog/category-slugs";
import { AdminErrorState } from "./AdminErrorState";
import { SentryIssuesSummary } from "./SentryIssuesSummary";
import { QuickLinksSection } from "./settings/QuickLinksSection";
import { useAdminApi } from "./useAdminApi";
import type { AdminBlogPost, BlogFeedbackData } from "./blog/blog-helpers";
import { needsWorkAttention, WORK_ATTENTION } from "./planner/work-inbox";

function ReviewListLoading({ label }: { label: string }) {
  return <div role="status" className="flex min-h-11 items-center rounded-xl bg-slate-50 px-3">
    <span className="sr-only">{label}</span>
    <span aria-hidden="true" className="h-4 w-2/3 rounded bg-slate-200 motion-safe:animate-pulse" />
  </div>;
}

export function GrowthOverviewPanel() {
  const { access } = useAdminAuthState();
  const isOwner = access?.isOwner === true;
  const tasks = useAdminApi<ContentPlannerItem[]>("/api/admin/content-planner", isOwner);
  const taskItems = !tasks.error && Array.isArray(tasks.data) ? tasks.data : null;
  const taskAttention = taskItems === null ? null : WORK_ATTENTION.map(({ id, label }) => ({
    id, label, count: taskItems.filter(item => needsWorkAttention(item, id)).length,
  }));
  const emptyAttention = taskAttention?.filter(item => item.count === 0).map(item => item.label) ?? [];
  const posts = useAdminApi<AdminBlogPost[]>("/api/admin/blog-posts", isOwner);
  const feedback = useAdminApi<BlogFeedbackData>("/api/admin/blog-feedback", isOwner);
  const indexing = useAdminApi<IndexingMonitorSummaryData>("/api/admin/indexing-status?view=summary");
  const searchAttention = useAdminApi<SearchAttention>("/api/admin/search-attention", isOwner);
  const sentry = useAdminApi<SentryIssuesData>("/api/admin/sentry-issues", isOwner);
  const cacheStatus = useAdminApi<{ webhookHealth?: CacheWebhookHealth }>("/api/admin/revalidate", isOwner);
  const webhookHealth = cacheStatus.data?.webhookHealth;
  const webhookAlert = isOwner && Boolean(webhookHealth && shouldAlertCacheWebhookHealth(webhookHealth));
  const today = getTodayKST();
  const content = overviewContent(posts.data ?? [], feedback.data?.feedback ?? {}, today);
  const indexingSummary = indexing.data?.summary;
  const failedChecks = indexingSummary?.failed;
  const needsAttention = indexingSummary?.needsAttention;
  const hasIndexingResponse = indexing.data !== null || indexing.updatedAt !== null;
  const indexingError = indexing.error ?? (hasIndexingResponse && (
    typeof failedChecks !== "number" || typeof needsAttention !== "number"
  ) ? "색인 검사 요약을 확인할 수 없습니다." : null);
  const failedRun = indexing.data?.lastRun?.status === "failed";
  const hasIndexingFailure = !indexingError && ((failedChecks ?? 0) > 0 || failedRun);
  const indexingAttentionCount = indexingError ? 0 : needsAttention ?? 0;
  const sentryIssueCount = isOwner && !sentry.loading && !sentry.error && sentry.data?.configured
    ? sentry.data.items.length : 0;
  const postCategoryBySlug = new Map((posts.data ?? []).map(post => [post.slug, post.category]));
  const postsByUrl = new Map((posts.data ?? []).filter(post => post.published && post.date && post.date <= today)
    .map(post => [`${BASE_URL}${getBlogPostUrl(post.slug, post.category)}`, post]));
  const searchReview = (searchAttention.data?.items ?? []).flatMap(item => {
    const post = postsByUrl.get(item.page);
    return post ? [{ ...item, post }] : [];
  });
  const postsReady = !posts.loading && !posts.error && Boolean(posts.data);
  const feedbackReady = postsReady && !feedback.loading && !feedback.error && Boolean(feedback.data);
  const searchReviewReady = postsReady && !searchAttention.loading && !searchAttention.error
    && searchAttention.data?.configured === true && !searchAttention.data.truncated;
  const hasDrafts = postsReady && content.drafts.length > 0;
  const hasFeedbackCandidates = feedbackReady && content.review.length > 0;
  const hasSearchCandidates = searchReviewReady && searchReview.length > 0;
  const hasNoReviewContent = feedbackReady && searchReviewReady
    && !hasDrafts && !hasFeedbackCandidates && !hasSearchCandidates;
  const sources = [
    { name: "색인 상태", ...indexing, error: indexingError },
    { name: "포스트 목록", ...posts },
    { name: "독자 응답", ...feedback },
    { name: "검색 변화", ...searchAttention },
  ];
  const issues = sources.filter(source => source.error);
  const failedSourceCount = issues.length + (isOwner && sentry.error ? 1 : 0);
  const hasHealthWarnings = sentryIssueCount > 0 || hasIndexingFailure || webhookAlert || failedSourceCount > 0;
  const taskStatus = tasks.loading ? "작업 상태를 확인하는 중…" : !taskAttention ? "작업 현황을 확인하지 못했습니다."
    : emptyAttention.length > 0 ? `${emptyAttention.join("·")} 없음` : "";

  return <div className="space-y-4">
    <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h1 className="text-xl font-bold break-keep text-slate-900">오늘 할 일</h1>
      <p className="text-sm font-medium tabular-nums text-blue-700">{today} · 한국시간</p>
    </header>

    <div className="grid items-stretch gap-4 xl:grid-cols-2">
      <AdminSurface tone="white" role="region" aria-labelledby="overview-tasks-heading" className="flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5">
        <div>
          <h2 id="overview-tasks-heading" className="text-lg font-bold text-slate-900">작업함 확인</h2>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <AdminActionLink tone="dark" href="/admin/content/revisions">검토 대기 수정안</AdminActionLink>
            {taskAttention?.filter(item => item.count > 0).map(({ id, label, count }) => (
              <AdminActionLink key={id} tone="dark" href={`/admin/content/tasks?attention=${id}`}>
                {label} {count}건
              </AdminActionLink>
            ))}
            {!tasks.loading && !taskAttention && <AdminActionLink tone="dark" href="/admin/content/tasks">작업함 열기</AdminActionLink>}
          </div>
        </div>
        {taskStatus && <p role="status" className="mt-2.5 text-sm text-slate-600">{taskStatus}</p>}
      </AdminSurface>

      <AdminSurface tone="white" role="region" aria-labelledby="overview-health-heading" className="min-w-0 rounded-2xl p-4 sm:p-5">
        <h2 id="overview-health-heading" className="text-lg font-bold text-slate-900">운영·색인 점검</h2>
        {hasHealthWarnings && (
          <ul aria-label="운영 경고 요약" className="mt-2 flex flex-wrap gap-1.5">
            {sentryIssueCount > 0 && <li><AdminPill tone="warning">최근 운영 오류 {sentryIssueCount}건</AdminPill></li>}
            {hasIndexingFailure && <li><AdminPill tone="warning">
              {failedRun ? "색인 점검 작업 실패" : `색인 검사 실패 ${failedChecks}건`}
            </AdminPill></li>}
            {webhookAlert && <li><AdminPill tone="warning">캐시 반영 경고</AdminPill></li>}
            {failedSourceCount > 0 && <li><AdminPill tone="warning">자료 조회 실패 {failedSourceCount}건</AdminPill></li>}
          </ul>
        )}
        {indexing.loading && <p role="status" className="mt-1.5 text-sm text-slate-600">색인 상태를 확인하는 중…</p>}
        {issues.map(source => <div key={source.name} className="mt-2.5"><p className="mb-1 text-sm font-semibold">{source.name} 조회 실패</p><AdminErrorState compact message={source.error!} onRetry={source.refetch} /></div>)}
        {hasIndexingFailure && <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
          <p className="text-sm font-semibold text-amber-900">{failedRun ? "최근 색인 점검 작업이 실패했습니다." : `색인 검사 ${failedChecks}건이 실패했습니다.`}</p>
          <p className="mt-1 text-sm text-amber-900">검색 미노출이 아니라 검사 미완료 상태입니다.</p>
          <AdminActionLink tone="dark" href="/admin/system/indexing" className="mt-2.5">검사 실패 확인하기</AdminActionLink>
        </div>}
        {webhookAlert && webhookHealth && <div role="alert" className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
          <p className="text-sm font-semibold text-amber-900">
            {!webhookHealth.triggersActive
              ? "DB 캐시 웹훅 트리거가 비활성 상태입니다."
              : `최근 ${webhookHealth.lookbackHours}시간 DB 캐시 웹훅 실패 ${webhookHealth.failedCount}건이 감지되었습니다.`}
          </p>
          <p className="mt-1 text-sm text-amber-900">콘텐츠 저장 뒤 공개 페이지 반영이 지연될 수 있습니다.</p>
          <AdminActionLink tone="dark" href="/admin/system/overview" className="mt-2.5">시스템 상태 확인하기</AdminActionLink>
        </div>}
        {isOwner && <SentryIssuesSummary query={sentry} />}
        {indexingAttentionCount > 0 && (
          <AdminStatusRow
            status={`색인 확인 필요 ${indexingAttentionCount}개`}
            href="/admin/system/indexing"
            linkLabel="색인 상세 보기"
          />
        )}
      </AdminSurface>
    </div>

    <AdminSurface tone="white" role="region" aria-labelledby="overview-review-heading" className="min-w-0 rounded-2xl p-4 sm:p-5">
      <h2 id="overview-review-heading" className="text-lg font-bold text-slate-900">검토할 콘텐츠</h2>
      {hasNoReviewContent ? (
        <p className="mt-1.5 text-sm text-slate-600">현재 검토할 콘텐츠가 없습니다.</p>
      ) : (
        <div className="mt-3 grid gap-5 xl:grid-cols-3 xl:gap-0 xl:divide-x xl:divide-slate-100">
          <section aria-label="초안 검토" className="min-w-0 xl:pr-5">
            <h3 className="text-base font-semibold text-slate-900">발행 전 초안</h3>
            <p className="mt-1.5 text-sm text-slate-600">{posts.loading ? "초안 확인 중…" : posts.error || !posts.data ? "초안 목록을 불러오지 못했습니다." : `미발행 초안 ${content.drafts.length}건`}</p>
            {posts.loading ? <div className="mt-2"><ReviewListLoading label="초안 목록을 불러오는 중…" /></div> : hasDrafts && (
              <ul className="mt-2 space-y-1">{content.drafts.slice(0, 3).map(post => {
                const cat = postCategoryBySlug.get(post.slug);
                const href = cat ? getAdminPreviewUrl(post.slug, cat) : "/admin/content/posts?status=draft";
                return <li key={post.slug}><a className="inline-flex min-h-11 items-center py-1 text-sm text-blue-700 underline focus-visible:outline-2 focus-visible:outline-blue-700 lg:min-h-8" href={href}>{post.title}</a></li>;
              })}</ul>
            )}
            {(!postsReady || hasDrafts) && <AdminActionLink tone="dark" href="/admin/content/posts?status=draft" className="mt-2.5">초안 검토하기</AdminActionLink>}
          </section>

          <section aria-label="미해결 응답 검토" className="min-w-0 border-t border-slate-100 pt-4 xl:border-t-0 xl:px-5 xl:pt-0">
            <h3 className="text-base font-semibold text-slate-900">미해결 응답이 모인 글</h3>
            {posts.loading || feedback.loading ? <div className="mt-2"><ReviewListLoading label="응답 확인 중…" /></div> : posts.error || feedback.error || !feedback.data || !posts.data ? <p className="mt-1.5 text-sm text-slate-600">응답 자료를 불러오지 못했습니다.</p> : hasFeedbackCandidates ? <ul className="mt-2 space-y-2">{content.review.slice(0, 3).map(post => <li key={post.slug} className="rounded-xl bg-slate-50 px-3 py-2.5">
              <p className="text-sm font-medium text-slate-900">{post.title}</p>
              <p className="mt-0.5 text-xs tabular-nums text-slate-600">총 응답 {post.responses.total}건 · 해결 {post.responses.solved} · 미해결 {post.responses.unresolved}</p>
              <a className="mt-1 inline-flex min-h-11 items-center py-1 text-sm text-blue-700 underline focus-visible:outline-2 focus-visible:outline-blue-700 lg:min-h-7" href={`/admin/content/posts?performance=${encodeURIComponent(post.slug)}`}>근거와 성과 보기</a>
            </li>)}</ul> : <p className="mt-1.5 text-sm text-slate-600">현재 검토 후보 없음</p>}
          </section>

          <section id="search-review" aria-label="검색 유입 변화 검토" className="min-w-0 scroll-mt-24 border-t border-slate-100 pt-4 xl:border-t-0 xl:pl-5 xl:pt-0">
            <h3 className="text-base font-semibold text-slate-900">검색 유입이 줄어든 글</h3>
            {searchAttention.loading || posts.loading ? <div className="mt-2"><ReviewListLoading label="검색 변화 확인 중…" /></div>
              : searchAttention.error || posts.error ? <p className="mt-1.5 text-sm text-slate-600">검색 자료를 불러오지 못했습니다.</p>
              : !searchAttention.data?.configured ? <p className="mt-1.5 text-sm text-slate-600">검색 연결 설정이 필요합니다.</p>
              : searchAttention.data.truncated ? <p className="mt-1.5 text-sm text-slate-600">조회 결과가 잘려 있어 비교하지 않았습니다.</p>
              : <>
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-600">
                  <span className="whitespace-nowrap">최근 {searchAttention.data.start} ~ {searchAttention.data.end}</span>
                  <span className="whitespace-nowrap">이전 {searchAttention.data.previousStart} ~ {searchAttention.data.previousEnd}</span>
                  <span>Search Console PT 기준</span>
                </p>
                {hasSearchCandidates ? <ul className="mt-2 space-y-2">{searchReview.slice(0, 3).map(item => <li key={item.post.slug} className="rounded-xl bg-slate-50 px-3 py-2.5">
                  <p className="text-sm font-medium text-slate-900">{item.post.title}</p>
                  <p className="mt-0.5 text-xs tabular-nums text-slate-600">검색 클릭 {item.previousClicks} → {item.clicks}회 ({Math.round(item.changePercent)}%)</p>
                  <a href={`/admin/content/posts?performance=${encodeURIComponent(item.post.slug)}&performanceEnd=${encodeURIComponent(searchAttention.data!.end)}`} className="mt-1 inline-flex min-h-11 items-center py-1 text-sm text-blue-700 underline focus-visible:outline-2 focus-visible:outline-blue-700 lg:min-h-7">검색과 글 성과 보기</a>
                </li>)}</ul> : <p className="mt-1.5 text-sm text-slate-600">현재 검토 후보 없음</p>}
              </>}
          </section>
        </div>
      )}
      {(hasFeedbackCandidates || hasSearchCandidates) && (
        <section aria-labelledby="overview-selection-heading" className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-600">
          <h3 id="overview-selection-heading" className="font-semibold">선정 기준</h3>
          <ul className="mt-1 space-y-1">
            {hasFeedbackCandidates && <li>미해결 응답: DB 누적 응답 {MIN_REVIEW_RESPONSES}건 이상 · 미해결 {MIN_UNRESOLVED_RESPONSES}건 이상</li>}
            {hasSearchCandidates && <li>검색 유입 감소: 이전 클릭 {MIN_PREVIOUS_SEARCH_CLICKS}회 이상 · 감소 {MIN_SEARCH_CLICK_DROP}회 이상 · 감소율 {MIN_SEARCH_DROP_PERCENT}% 이상 (품질 판정 아님)</li>}
          </ul>
        </section>
      )}
    </AdminSurface>

    <QuickLinksSection />
  </div>;
}
