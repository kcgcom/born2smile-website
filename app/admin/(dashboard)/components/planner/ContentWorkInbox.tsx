"use client";

import { useOwnerWorkspace, useWorkspaceHref } from "@/hooks/useWorkspaceHref";
import { useSyncedSearchQuery } from "@/hooks/useSyncedSearchQuery";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AdminActionButton, AdminActionLink, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { ADMIN_HOME } from "@/lib/admin-access";
import type { ContentPlannerItem, PlannerItemType, PlannerStatus } from "@/lib/content-planner";
import { taskResultSchema, type TaskWorkflow } from "@/lib/content-tasks";
import { useAdminApi, useAdminMutation } from "../useAdminApi";
import { AdminErrorState } from "../AdminErrorState";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { RevisionList } from "../blog/RevisionList";
import { PublicationReviewQueue, PUBLICATION_REVIEW_ENDPOINT, type ReviewQueue } from "../blog/PublicationReviewQueue";
import { internalTarget, needsWorkAttention, revisionHref, workResult, workStage, WORK_ATTENTION, WORK_STAGES, type WorkStage } from "./work-inbox";

const TYPE_LABELS = { blog: "블로그", page: "진료 페이지", faq: "FAQ" };
const STATUS_LABELS: Record<PlannerStatus, string> = { approved: "승인됨", in_progress: "진행 중", review: "검토 대기", scheduled: "예약·반영 예정", published: "완료", deferred: "보류", dismissed: "제외" };

export function ContentWorkInbox() {
  const ownerWorkspace = useOwnerWorkspace();
  const params = useSearchParams();
  const updateQuery = (values: Record<string, string>) => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(values)) {
      if (value && (key === "q" || value !== "all")) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    url.hash = "";
    window.history.replaceState(null, "", url);
  };
  const stageParam = params.get("stage");
  const attention = WORK_ATTENTION.find(entry => entry.id === params.get("attention"));
  const typeParam = params.get("type");
  const type = typeParam === "blog" || typeParam === "page" || typeParam === "faq" ? typeParam : "all";
  const urlQuery = params.get("q") ?? "";
  const {
    query,
    debouncedQuery,
    setQuery,
    flush: flushQuery,
  } = useSyncedSearchQuery({
    urlQuery,
    onSyncUrl: (q) => updateQuery({ q }),
  });
  const listParams = new URLSearchParams(params.toString());
  if (query) listParams.set("q", query);
  else listParams.delete("q");
  const listQuery = listParams.toString();
  const listHref = `${ADMIN_HOME.content}${listQuery ? `?${listQuery}` : ""}`;
  const opportunity = params.get("opportunity");
  const tasks = useAdminApi<ContentPlannerItem[]>("/api/admin/content-planner");
  const publicationReview = useAdminApi<ReviewQueue>(PUBLICATION_REVIEW_ENDPOINT, ownerWorkspace);
  const { mutate, error } = useAdminMutation<ContentPlannerItem>();
  const { mutate: mutateCreate, loading: creating, error: createError } = useAdminMutation<ContentPlannerItem>();
  const { mutate: mutateDelete, error: deleteError } = useAdminMutation<{ id: string; deleted: boolean }>();
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const items = useMemo(() => Array.isArray(tasks.data) ? tasks.data : [], [tasks.data]);
  const hasTasks = !tasks.error && Array.isArray(tasks.data);
  const pendingRevisionIds = useMemo(
    () => new Set((publicationReview.data?.revisions ?? []).map(rev => rev.id)),
    [publicationReview.data],
  );
  const reviewQueueLoaded = Boolean(ownerWorkspace && !publicationReview.error && publicationReview.data);
  const blockedCount = hasTasks ? items.filter(item => needsWorkAttention(item, "blocked")).length : 0;
  const focusLinks = [
    { label: "검토할 수정안", href: `${ADMIN_HOME.content}?stage=review#pending-revisions`, count: publicationReview.error ? undefined : publicationReview.data?.revisions?.length, loading: publicationReview.loading },
    { label: "승인할 제안", href: `${ADMIN_HOME.content}?attention=approval`, count: hasTasks ? items.filter(item => needsWorkAttention(item, "approval")).length : undefined, loading: tasks.loading },
    { label: "진행 중인 작업", href: `${ADMIN_HOME.content}?stage=working`, count: hasTasks ? items.filter(item => workStage(item) === "working").length : undefined, loading: tasks.loading },
  ];
  const requestedItem = opportunity ? items.find(item => item.opportunityKey === opportunity) : null;
  const hasProposals = items.some(item => workStage(item) === "proposals");
  const hasPendingReviews = (ownerWorkspace && (publicationReview.data?.revisions?.length ?? 0) > 0)
    || items.some(item => workStage(item) === "review");
  const stage: WorkStage = stageParam === "working" || stageParam === "review" || stageParam === "done" || stageParam === "archive" || stageParam === "proposals"
    ? stageParam
    : requestedItem
      ? workStage(requestedItem)
      : !hasProposals && hasPendingReviews
        ? "review"
        : "proposals";
  const filtered = useMemo(() => {
    const list = items.filter(item => (
      (attention ? needsWorkAttention(item, attention.id) : workStage(item) === stage)
      && (type === "all" || item.itemType === type)
      && `${item.title} ${item.targetPage}`.toLowerCase().includes(debouncedQuery.toLowerCase())
    ));
    if (!attention && stage === "proposals") {
      return [...list].sort((a, b) => Number(needsWorkAttention(b, "approval")) - Number(needsWorkAttention(a, "approval")));
    }
    return list;
  }, [items, attention, stage, type, debouncedQuery]);
  useEffect(() => {
    if (tasks.loading || !Array.isArray(tasks.data)) return;
    const anchor = window.location.hash.slice(1);
    if (anchor === "pending-revisions" || anchor.startsWith("work-item-")) {
      document.getElementById(anchor)?.scrollIntoView();
    }
  }, [tasks.data, tasks.loading, listQuery]);
  const createTask = async (values: TaskDraftValues & { status: "approved" | "deferred" }) => {
    if (creating) return false;
    setNotice(null);
    const result = await mutateCreate("/api/admin/content-planner", "POST", {
      title: values.title,
      itemType: values.itemType,
      targetPage: values.targetPage,
      rationale: values.rationale,
      dueDate: values.dueDate || null,
      status: values.status,
    });
    if (result.error) return false;
    setShowCreate(false);
    setNotice(values.status === "approved" ? "새 작업을 승인 상태로 추가했습니다." : "새 작업을 제안 대기에 추가했습니다.");
    updateQuery({ stage: values.status === "approved" ? "working" : "proposals", attention: "" });
    tasks.refetch();
    return true;
  };
  const update = async (
    item: ContentPlannerItem,
    changes: { status?: PlannerStatus; title?: string; itemType?: PlannerItemType; targetPage?: string; rationale?: string; dueDate?: string | null },
  ) => {
    if (saving) return false;
    if (changes.status === "published" && !window.confirm("콘텐츠 반영·발행 결과를 확인했습니까? 이 동작은 작업 상태만 완료로 바꿉니다.")) return false;
    setSaving(item.id);
    setNotice(null);
    try {
      const result = await mutate(`/api/admin/content-planner/${encodeURIComponent(item.id)}`, "PUT", { ...changes, baseUpdatedAt: item.updatedAt });
      if (result.error) return false;
      setNotice(changes.status ? `작업을 ${STATUS_LABELS[changes.status]} 상태로 변경했습니다.` : "작업 내용을 수정했습니다.");
      tasks.refetch();
      return true;
    } finally { setSaving(null); }
  };
  const removeTask = async (item: ContentPlannerItem) => {
    if (saving || !ownerWorkspace) return;
    if (!window.confirm(`"${item.title}" 작업을 삭제하시겠습니까? 삭제 후 복구할 수 없습니다.`)) return;
    setSaving(item.id);
    setNotice(null);
    try {
      const result = await mutateDelete(`/api/admin/content-planner/${encodeURIComponent(item.id)}`, "DELETE");
      if (!result.error) {
        setNotice("작업을 삭제했습니다.");
        tasks.refetch();
      }
    } finally { setSaving(null); }
  };

  return <div className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl font-bold">콘텐츠 작업함</h1><p className="mt-1 text-sm text-slate-600">제안을 승인하고 작업 결과를 검토합니다.</p></div>
      <div className="flex flex-wrap gap-2">
        <AdminActionButton tone="primary" onClick={() => setShowCreate(prev => !prev)}>{showCreate ? "추가 닫기" : "+ 새 작업"}</AdminActionButton>
        <AdminActionButton tone="dark" onClick={() => { tasks.refetch(); if (ownerWorkspace) publicationReview.refetch(); }}>새로고침</AdminActionButton>
      </div>
    </header>
    {showCreate && (
      <TaskFormCard
        title="새 작업 추가"
        submitLabel={creating ? "추가 중…" : "작업 추가"}
        busy={creating}
        error={createError}
        initial={{ title: "", itemType: "blog", targetPage: "", rationale: "", dueDate: "", status: "approved" }}
        showStatusSelect
        onCancel={() => setShowCreate(false)}
        onSubmit={createTask}
      />
    )}
    {ownerWorkspace && <nav aria-label="우선 확인할 콘텐츠 작업" className="flex flex-wrap gap-1.5">
      {focusLinks.map(({ label, href, count, loading }) => {
        const isActive =
          (label === "승인할 제안" && attention?.id === "approval") ||
          (label === "검토할 수정안" && !attention && stage === "review") ||
          (label === "진행 중인 작업" && !attention && stage === "working");
        return (
          <a
            key={href}
            href={href}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-8 ${
              isActive
                ? "border-blue-700 bg-blue-50 font-semibold text-blue-800"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span>{label}</span>
            <span className="font-bold tabular-nums">{count === undefined ? (loading ? "확인 중" : "조회 불가") : `${count}건`}</span>
          </a>
        );
      })}
    </nav>}
    {ownerWorkspace && blockedCount > 0 && attention?.id !== "blocked" && (
      <AdminNotice tone="warning">
        진행이 막힌 작업이 {blockedCount}건 있습니다.{" "}
        <a href={`${ADMIN_HOME.content}?attention=blocked`} className="font-semibold underline underline-offset-4">막힌 작업 보기</a>
      </AdminNotice>
    )}
    {notice && <AdminNotice tone="info">{notice}</AdminNotice>}
    {(error || deleteError) && <AdminNotice tone="error">작업 처리 실패: {error ?? deleteError}</AdminNotice>}
    <div role="group" aria-label="콘텐츠 작업 상태" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {WORK_STAGES.map(entry => {
        const selected = !attention && stage === entry.id;
        const count = hasTasks ? items.filter(item => workStage(item) === entry.id).length : "—";
        return <button key={entry.id} type="button" aria-pressed={selected} onClick={() => updateQuery({ stage: entry.id, attention: "" })} className={`min-h-11 rounded-xl border px-3 py-2.5 text-sm ${selected ? "border-blue-700 bg-blue-50 font-semibold text-blue-800" : "border-slate-200 bg-white text-slate-700"}`}>{entry.label} <span className="ml-1 inline-block min-w-4 font-bold tabular-nums">{count}</span></button>;
      })}
      <button
        type="button"
        aria-pressed={!attention && stage === "archive"}
        onClick={() => updateQuery({ stage: !attention && stage === "archive" ? "proposals" : "archive", attention: "" })}
        className={`col-span-2 min-h-11 rounded-xl border px-3 py-2.5 text-sm sm:col-span-1 ${
          !attention && stage === "archive"
            ? "border-blue-700 bg-blue-50 font-semibold text-blue-800"
            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
        }`}
      >
        제외한 작업 <span className="ml-1 inline-block min-w-4 font-bold tabular-nums">{hasTasks ? items.filter(item => item.status === "dismissed").length : "—"}</span>
      </button>
    </div>
    {attention && <AdminNotice tone="info">{attention.label} 필터 적용 중 <button type="button" className="ml-2 min-h-11 font-medium underline" onClick={() => updateQuery({ attention: "" })}>필터 해제</button></AdminNotice>}
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <input type="search" aria-label="작업 검색" placeholder="제목·대상 검색" value={query} onChange={event => setQuery(event.target.value)} onBlur={event => flushQuery(event.currentTarget.value)} className="min-h-11 min-w-0 w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:flex-1 sm:text-sm" />
      <select aria-label="작업 유형" value={type} onChange={event => updateQuery({ type: event.target.value })} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm sm:w-40"><option value="all">전체 유형</option>{Object.entries(TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
    </div>
    {!attention && stage === "proposals" && <p className="text-xs text-slate-500">제안 대기에는 보류한 작업도 표시됩니다.</p>}
    {tasks.loading ? <AdminLoadingSkeleton variant="work-card" /> : tasks.error ? <AdminErrorState message={tasks.error} onRetry={tasks.refetch} /> : !Array.isArray(tasks.data) ? <AdminErrorState message="작업 목록의 형식을 확인할 수 없습니다." onRetry={tasks.refetch} /> : <>
      {ownerWorkspace && !attention && stage === "review" && <PublicationReviewQueue returnTo={`${listHref}#pending-revisions`} />}
      {opportunity && !items.some(item => item.opportunityKey === opportunity) && <AdminNotice tone="info">해당 제안이 작업함에 없습니다.</AdminNotice>}
      {filtered.length ? <ul aria-label="콘텐츠 작업 목록" className="space-y-3">{filtered.map(item => {
        const anchor = `work-item-${item.id}`;
        const itemResult = workResult(item);
        const revisionPending = itemResult.revisionId
          ? (!reviewQueueLoaded || pendingRevisionIds.has(itemResult.revisionId))
          : false;
        return (
          <li key={item.id} id={anchor}>
            <WorkItem
              item={item}
              highlighted={item.opportunityKey === opportunity}
              busy={Boolean(saving)}
              canDelete={ownerWorkspace}
              revisionPending={revisionPending}
              reviewQueueLoaded={reviewQueueLoaded}
              onUpdate={changes => update(item, changes)}
              onDelete={() => removeTask(item)}
              returnTo={ownerWorkspace ? `${listHref}#${anchor}` : undefined}
            />
          </li>
        );
      })}</ul> : <AdminSurface tone="white" className="rounded-2xl p-6 text-sm text-slate-600">{attention || query || type !== "all" ? "조건에 맞는 작업이 없습니다." : "이 상태의 작업이 없습니다."}</AdminSurface>}
    </>}
  </div>;
}

interface TaskDraftValues {
  title: string;
  itemType: PlannerItemType;
  targetPage: string;
  rationale: string;
  dueDate: string;
}

function TaskFormCard({
  title,
  submitLabel,
  busy,
  error,
  initial,
  showStatusSelect = false,
  onCancel,
  onSubmit,
}: {
  title: string;
  submitLabel: string;
  busy: boolean;
  error?: string | null;
  initial: TaskDraftValues & { status?: "approved" | "deferred" };
  showStatusSelect?: boolean;
  onCancel: () => void;
  onSubmit: (values: TaskDraftValues & { status: "approved" | "deferred" }) => Promise<boolean>;
}) {
  const [form, setForm] = useState<TaskDraftValues & { status: "approved" | "deferred" }>({
    ...initial,
    status: initial.status ?? "approved",
  });
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (form.title.trim().length < 2) return;
    await onSubmit({
      ...form,
      title: form.title.trim(),
      targetPage: form.targetPage.trim(),
      rationale: form.rationale.trim(),
    });
  };
  return (
    <AdminSurface tone="white" className="rounded-2xl border border-slate-200 p-4 sm:p-5">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="text-sm font-bold text-slate-900">{title}</div>
        {error && <AdminNotice tone="error">{error}</AdminNotice>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-slate-700 sm:col-span-2">
            제목
            <input
              type="text"
              required
              minLength={2}
              maxLength={160}
              value={form.title}
              onChange={event => setForm(prev => ({ ...prev, title: event.target.value }))}
              placeholder="예: 유치 신경치료 FAQ 보강"
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            유형
            <select
              value={form.itemType}
              onChange={event => setForm(prev => ({ ...prev, itemType: event.target.value as PlannerItemType }))}
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              {Object.entries(TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-700">
            대상 경로 (선택)
            <input
              type="text"
              maxLength={240}
              value={form.targetPage}
              onChange={event => setForm(prev => ({ ...prev, targetPage: event.target.value }))}
              placeholder="/blog/pediatric/... 또는 /treatments/..."
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
            />
          </label>
          {showStatusSelect && (
            <label className="block text-xs font-medium text-slate-700">
              초기 상태
              <select
                value={form.status}
                onChange={event => setForm(prev => ({ ...prev, status: event.target.value as "approved" | "deferred" }))}
                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="approved">바로 승인됨 (작업 중)</option>
                <option value="deferred">제안 대기</option>
              </select>
            </label>
          )}
          <label className="block text-xs font-medium text-slate-700">
            기한 (선택)
            <input
              type="date"
              value={form.dueDate}
              onChange={event => setForm(prev => ({ ...prev, dueDate: event.target.value }))}
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 sm:col-span-2">
            요청 내용 (선택)
            <textarea
              rows={3}
              maxLength={2000}
              value={form.rationale}
              onChange={event => setForm(prev => ({ ...prev, rationale: event.target.value }))}
              placeholder="보강할 내용이나 참고 사항을 적어주세요."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-base sm:text-sm"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <AdminActionButton type="submit" tone="primary" disabled={busy || form.title.trim().length < 2}>{submitLabel}</AdminActionButton>
          <AdminActionButton type="button" tone="dark" disabled={busy} onClick={onCancel}>취소</AdminActionButton>
        </div>
      </form>
    </AdminSurface>
  );
}

function WorkItem({
  item,
  highlighted,
  busy,
  canDelete,
  revisionPending,
  reviewQueueLoaded,
  onUpdate,
  onDelete,
  returnTo,
}: {
  item: ContentPlannerItem;
  highlighted: boolean;
  busy: boolean;
  canDelete: boolean;
  revisionPending: boolean;
  reviewQueueLoaded: boolean;
  onUpdate: (changes: { status?: PlannerStatus; title?: string; itemType?: PlannerItemType; targetPage?: string; rationale?: string; dueDate?: string | null }) => Promise<boolean>;
  onDelete: () => void;
  returnTo?: string;
}) {
  const workspaceHref = useWorkspaceHref();
  const [editing, setEditing] = useState(false);
  const result = workResult(item);
  const target = internalTarget(item.targetPage);
  const workflow = item.sourceSnapshot.taskWorkflow as TaskWorkflow | undefined;
  const parsedResult = taskResultSchema.safeParse(workflow?.result);
  const submitted = parsedResult.success ? parsedResult.data : null;
  const revisionResolved = Boolean(result.revisionId && reviewQueueLoaded && !revisionPending);
  const reviewPrimaryIsResult = item.status === "review" && (revisionPending || submitted?.kind === "code");
  return <AdminSurface tone="white" className={`rounded-2xl p-4 sm:p-5 ${highlighted ? "ring-2 ring-blue-700" : ""}`}>
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
      <span>{TYPE_LABELS[item.itemType]}</span>
      <span className={`rounded-full px-2 py-1 ${workflow?.proposalPending && item.status === "deferred" ? "bg-amber-100 font-semibold text-amber-900" : "bg-slate-100"}`}>{workflow?.proposalPending && item.status === "deferred" ? "승인 대기" : STATUS_LABELS[item.status]}</span>
      {revisionResolved && <span className="rounded-full bg-emerald-50 px-2 py-1 font-medium text-emerald-800">수정안 처리됨</span>}
      {item.dueDate && <span>기한 {item.dueDate}</span>}
    </div>
    <h2 className="mt-2 break-words text-lg font-bold lg:text-base">{item.title}</h2>
    {item.rationale && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">{item.rationale}</p>}
    <p className="mt-2 break-all text-xs text-slate-500">대상: {item.targetPage}</p>
    {workflow?.workerId && <p className="mt-2 text-xs text-slate-600">담당: {workflow.workerId}</p>}
    {workflow?.blockedReason ? <div className="mt-3"><AdminNotice tone="warning">진행 보류: {workflow.blockedReason}</AdminNotice></div> : workflow?.message && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600">{workflow.message}</p>}
    <div className="mt-3 flex flex-wrap items-center gap-2 lg:mt-2">
      {item.status === "deferred" && <AdminActionButton tone="primary" disabled={busy} onClick={() => void onUpdate({ status: "approved" })}>승인</AdminActionButton>}
      {item.status === "approved" && <AdminActionButton tone="primary" disabled={busy} onClick={() => void onUpdate({ status: "in_progress" })}>작업 시작</AdminActionButton>}
      {item.status === "in_progress" && <AdminActionButton tone="primary" disabled={busy} onClick={() => void onUpdate({ status: "review" })}>검토 요청</AdminActionButton>}
      {result.revisionId && <AdminActionLink tone={item.status === "review" && revisionPending ? "primary" : "dark"} href={revisionHref(workspaceHref(`/admin/content/revisions/${result.revisionId}`), returnTo)}>연결된 수정안 검토</AdminActionLink>}
      {submitted?.kind === "code" && <AdminActionLink tone={item.status === "review" && !revisionPending ? "primary" : "dark"} href={submitted.pullRequestUrl} target="_blank" rel="noopener noreferrer">코드 변경안 검토 (새 창)</AdminActionLink>}
      {item.status === "review" && <>
        <AdminActionButton tone={reviewPrimaryIsResult ? "dark" : "primary"} disabled={busy} onClick={() => void onUpdate({ status: "published" })}>결과 확인·완료 처리</AdminActionButton>
        <AdminActionButton tone="dark" disabled={busy} onClick={() => void onUpdate({ status: "in_progress" })}>작업으로 돌리기</AdminActionButton>
      </>}
      {item.status !== "published" && item.status !== "deferred" && item.status !== "dismissed" && <AdminActionButton tone="dark" disabled={busy} onClick={() => void onUpdate({ status: "deferred" })}>보류</AdminActionButton>}
      {item.status === "deferred" && <AdminActionButton tone="dark" disabled={busy} onClick={() => void onUpdate({ status: "dismissed" })}>제외</AdminActionButton>}
      {item.status === "dismissed" && <AdminActionButton tone="dark" disabled={busy} onClick={() => void onUpdate({ status: "deferred" })}>제안 대기로 복원</AdminActionButton>}
      {item.status !== "published" && (
        <AdminActionButton tone="dark" disabled={busy} onClick={() => setEditing(prev => !prev)}>{editing ? "수정 닫기" : "수정"}</AdminActionButton>
      )}
      {canDelete && item.status === "dismissed" && (
        <AdminActionButton tone="dark" disabled={busy} onClick={onDelete}>삭제</AdminActionButton>
      )}
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 sm:ml-auto">
        {result.postSlug
          ? <a href={workspaceHref(`/admin/content/posts/${encodeURIComponent(result.postSlug)}`)} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 hover:text-slate-900 sm:min-h-8">포스트 검토</a>
          : item.itemType === "blog" && <a href={workspaceHref(`/admin/content/posts?q=${encodeURIComponent(item.title)}`)} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 hover:text-slate-900 sm:min-h-8">관련 포스트 찾기</a>}
        {target && <a href={target} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 hover:text-slate-900 sm:min-h-8">대상 페이지 (새 창)</a>}
      </div>
    </div>
    {editing && (
      <div className="mt-3">
        <TaskFormCard
          title="작업 내용 수정"
          submitLabel={busy ? "저장 중…" : "저장"}
          busy={busy}
          initial={{
            title: item.title,
            itemType: item.itemType,
            targetPage: item.targetPage,
            rationale: item.rationale,
            dueDate: item.dueDate ?? "",
          }}
          onCancel={() => setEditing(false)}
          onSubmit={async values => {
            const ok = await onUpdate({
              title: values.title,
              itemType: values.itemType,
              targetPage: values.targetPage,
              rationale: values.rationale,
              dueDate: values.dueDate || null,
            });
            if (ok) setEditing(false);
            return ok;
          }}
        />
        {canDelete && item.status !== "dismissed" && (
          <div className="mt-2 flex justify-end">
            <button type="button" disabled={busy} onClick={onDelete} className="min-h-11 px-2 text-xs font-medium text-rose-700 underline underline-offset-4 hover:text-rose-900 sm:min-h-8">
              이 작업 영구 삭제
            </button>
          </div>
        )}
      </div>
    )}
    {submitted?.kind === "code" && <p className="mt-3 break-words text-xs text-slate-500">변경 파일: {submitted.files.join(", ")}</p>}
    {item.status === "scheduled" && <p className="mt-3 text-sm text-slate-600">예약·반영 예정 작업입니다. <a href={workspaceHref("/admin/content/schedule")} className="underline">발행 일정</a></p>}
    <div className="mt-3 grid gap-3 lg:mt-2 lg:grid-cols-2 lg:gap-4">
    <details className="min-w-0 text-sm"><summary className="min-h-11 cursor-pointer py-3 font-medium">제안 상세·근거</summary><StoredBrief brief={item.brief} sourceSnapshot={item.sourceSnapshot} /><details className="mt-3"><summary className="min-h-11 cursor-pointer py-3 text-xs text-slate-500">저장된 기획·분석 자료 원문</summary><pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-slate-50 p-3 text-xs">{JSON.stringify({ brief: item.brief, evidence: item.sourceSnapshot }, null, 2)}</pre></details></details>
    {result.postSlug && <RevisionList slug={result.postSlug} compact returnTo={returnTo} />}
    </div>
  </AdminSurface>;
}

function formatEvidenceList(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value
    .flatMap(entry => {
      if (!entry || typeof entry !== "object") return [];
      const record = entry as Record<string, unknown>;
      const source = typeof record.source === "string" ? record.source.trim() : "";
      const summary = typeof record.summary === "string" ? record.summary.trim() : "";
      if (!source && !summary) return [];
      return [source && summary ? `[${source}] ${summary}` : source || summary];
    })
    .join("\n");
}

function StoredBrief({ brief, sourceSnapshot }: { brief: Record<string, unknown>; sourceSnapshot?: Record<string, unknown> }) {
  const fields = {
    scope: "작업 범위",
    acceptanceCriteria: "완료 기준",
    targetKeyword: "핵심 질문·키워드",
    targetReader: "대상 독자",
    question: "보강할 질문",
    answer: "답변",
    heroCopy: "주요 안내",
    supportingCopy: "보조 안내",
    outline: "작성 범위",
    blocks: "보강 영역",
    faqQuestions: "추가할 FAQ",
    checklist: "완료 기준",
    sourceFiles: "변경 대상 파일",
    cta: "후속 안내",
  };
  const entries = Object.entries(fields).flatMap(([key, label]) => {
    const value = brief[key];
    const text = typeof value === "string" ? value : Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string").join("\n") : "";
    return text ? [{ key, label, text }] : [];
  });
  const evidenceText = formatEvidenceList(brief.evidence) || formatEvidenceList(sourceSnapshot?.evidence);
  if (evidenceText) {
    entries.push({ key: "evidence", label: "근거 자료", text: evidenceText });
  }
  return entries.length ? <dl className="grid gap-3 sm:grid-cols-2">{entries.map(entry => <div key={entry.key} className="rounded-xl bg-slate-50 p-3"><dt className="font-semibold">{entry.label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{entry.text}</dd></div>)}</dl> : <p className="text-sm text-slate-500">등록된 상세 내용이 없습니다.</p>;
}
