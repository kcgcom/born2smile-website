"use client";

import { Check, Copy, ExternalLink, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AdminActionButton, AdminActionLink } from "@/components/admin/AdminChrome";
import { SectionShell, LoadingPlaceholder } from "../shared";
import { HoursSaveStatus } from "./HoursSaveStatus";
import { useHoursSettingsEditor } from "./useHoursSettingsEditor";
import { HoursExceptionCalendar } from "./HoursExceptionCalendar";
import { getIntervals } from "@/lib/clinic-hours";
import type { SyncedHolidaysResult } from "@/lib/korean-holidays-sync";
import { adminFetch, adminMutateJson } from "@/lib/admin-fetch";
import {
  KAKAO_BUSINESS_URL,
  NAVER_SMARTPLACE_URL,
  type SpecialHoursSyncResult,
} from "@/lib/business-profile-special-hours-shared";

const EXCEPTION_DESCRIPTION = "특정 날짜의 휴진, 단축·연장 진료, 휴진일 정상 진료를 등록합니다.";

function formatExceptionDateLabel(date: string) {
  if (!date) return "날짜 미설정";
  const [year, month, day] = date.split("-");
  if (!year || !month || !day) return date;
  return `${year}.${month}.${day}`;
}

export function HoursExceptionsEditor() {
  const editor = useHoursSettingsEditor("exceptions");
  const { form, data, loading, loadError, saving, saved, dirty, recovery, saveError, handleSave, updateForm } = editor;
  const [exceptionEditor, setExceptionEditor] = useState<number | "list" | null>(null);
  const [calendarNotice, setCalendarNotice] = useState<string | null>(null);
  const [syncedHolidays, setSyncedHolidays] = useState<SyncedHolidaysResult | null>(null);
  const [refreshingHolidays, setRefreshingHolidays] = useState(false);
  const [holidayRefreshMessage, setHolidayRefreshMessage] = useState<string | null>(null);
  const [googleSyncing, setGoogleSyncing] = useState(false);
  const [googleSyncMessage, setGoogleSyncMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [copiedExceptions, setCopiedExceptions] = useState(false);
  const addExceptionButton = useRef<HTMLButtonElement>(null);
  const calendarRegion = useRef<HTMLDivElement>(null);
  const pendingDateFocus = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void adminFetch("/api/admin/holidays", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as { data?: SyncedHolidaysResult };
        if (!cancelled && json.data) setSyncedHolidays(json.data);
      })
      .catch(() => {
        // 동기화 API 미응답 시 내장 정적 공휴일 테이블로 조용히 폴백한다.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefreshHolidays = async () => {
    if (refreshingHolidays) return;
    setRefreshingHolidays(true);
    setHolidayRefreshMessage(null);
    try {
      const res = await adminFetch("/api/admin/holidays", { method: "POST" });
      if (!res.ok) {
        setHolidayRefreshMessage("공휴일 새로고침에 실패했습니다. 기본 내장 공휴일을 유지합니다.");
        return;
      }
      const json = (await res.json()) as { data?: SyncedHolidaysResult };
      if (json.data) {
        setSyncedHolidays(json.data);
        setHolidayRefreshMessage(
          json.data.source === "kasi"
            ? "한국천문연구원 공식 공휴일 정보를 최신화했습니다."
            : json.data.source === "google-ics"
              ? "Google 공식 공휴일 정보를 최신화했습니다."
              : "기본 내장 공휴일(근로자의 날 포함)을 사용 중입니다.",
        );
      }
    } catch {
      setHolidayRefreshMessage("공휴일 새로고침에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setRefreshingHolidays(false);
    }
  };
  const setExceptionField = (
    index: number,
    key: "date" | "time" | "open" | "note",
    value: string | boolean,
  ) => {
    updateForm((prev) => ({
      ...prev,
      exceptions: (prev.exceptions ?? []).map((row, i) =>
        i === index ? { ...row, [key]: value } : row,
      ),
    }));
  };

  const openExceptionEditor = (index: number) => {
    pendingDateFocus.current = index;
    setExceptionEditor(index);
  };

  const addException = () => {
    if (!form) return;
    openExceptionEditor(form.exceptions.length);
    updateForm((prev) => ({
      ...prev,
      exceptions: [
        ...(prev.exceptions ?? []),
        { date: "", open: false, time: "휴진", note: "" },
      ],
    }));
  };

  const removeException = (index: number) => {
    updateForm((prev) => ({
      ...prev,
      exceptions: (prev.exceptions ?? []).filter((_, i) => i !== index),
    }));
    setExceptionEditor("list");
    (addExceptionButton.current ?? calendarRegion.current)?.focus();
  };

  if (!form) return loading && !loadError ? <LoadingPlaceholder /> : <HoursSaveStatus editor={editor} />;

  const exceptionActionsDisabled = !recovery.ready || recovery.hasConflict;
  const closeExceptionEditor = () => {
    setExceptionEditor(null);
    (addExceptionButton.current ?? calendarRegion.current)?.focus();
  };
  const selectCalendarDate = (date: string, regularlyClosed: boolean, weekday: string) => {
    setCalendarNotice(null);
    const index = form.exceptions.findIndex((entry) => entry.date === date);
    const current = form.exceptions[index];
    if (current?.open && !regularlyClosed) {
      openExceptionEditor(index);
      return;
    }

    const savedExceptions = data?.exceptions ?? [];
    const savedIndex = savedExceptions.findIndex((entry) => entry.date === date);
    const savedException = savedExceptions[savedIndex];
    const removing = current?.open === regularlyClosed;
    const restore = savedException && (removing ? savedException.open !== regularlyClosed : savedException.open === regularlyClosed)
      ? savedException : undefined;
    let replacement = restore;
    if (!removing && !restore) {
      const regularTime = form.schedule.find((row) => row.day === weekday)?.time ?? "";
      const firstOpenTime = form.schedule.find((row) => row.open && getIntervals(row.time, "", "").length)?.time;
      const time = regularlyClosed ? (getIntervals(regularTime, "", "").length ? regularTime : firstOpenTime) : "휴진";
      if (!time) {
        setCalendarNotice("정상진료 예외를 등록하려면 기본 진료시간을 먼저 설정해 주세요.");
        return;
      }
      replacement = { date, open: regularlyClosed, time, note: "" };
    }

    updateForm((prev) => {
      const exceptions = [...prev.exceptions];
      if (index !== -1) {
        exceptions.splice(index, 1, ...(replacement ? [replacement] : []));
      } else if (replacement) {
        const laterDates = new Set(savedExceptions.slice(savedIndex + 1).map((entry) => entry.date));
        const next = restore ? exceptions.findIndex((entry) => laterDates.has(entry.date)) : -1;
        exceptions.splice(next === -1 ? exceptions.length : next, 0, replacement);
      }
      return { ...prev, exceptions };
    });
    setExceptionEditor(null);
  };
  const orderedExceptions = form.exceptions
    .map((exception, index) => ({ exception, index }))
    .sort((a, b) => Number(!a.exception.date) - Number(!b.exception.date) || a.exception.date.localeCompare(b.exception.date));

  const exceptionSection = (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <AdminActionButton ref={addExceptionButton} tone="dark" onClick={addException} disabled={exceptionActionsDisabled} className="min-h-11 px-3 text-sm">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            일정 추가
          </AdminActionButton>
          {exceptionEditor !== null && (
            <AdminActionButton
              tone="dark"
              disabled={saving}
              onClick={() => {
                if (dirty && !window.confirm("저장하지 않은 변경사항이 있습니다. 편집을 닫으시겠습니까?")) return;
                closeExceptionEditor();
              }}
              className="min-h-11 px-3 text-sm"
            >
              편집 닫기
            </AdminActionButton>
          )}
        </div>
      </div>

      {form.exceptions.length === 0 ? (
        <div className="rounded-xl bg-[var(--background)]/72 px-4 py-3 text-sm text-[var(--muted)]">
          등록된 휴진·단축·연장 진료가 없습니다.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)]">
          {orderedExceptions.map(({ exception, index }) => (
            exceptionEditor !== index ? (
              <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2 text-sm first:pt-0 last:pb-0">
                <div className="min-w-0 break-keep break-words">
                  <span className="font-medium">{formatExceptionDateLabel(exception.date)}</span>
                  {" · "}{exception.time || (exception.open ? "운영시간 미설정" : "휴진")}
                  {exception.note ? ` · ${exception.note}` : null}
                </div>
                <AdminActionButton
                  tone="dark"
                  aria-label={`${formatExceptionDateLabel(exception.date)} 일정 편집`}
                  disabled={exceptionActionsDisabled}
                  onClick={() => openExceptionEditor(index)}
                  className="min-h-11 shrink-0 px-3"
                >
                  수정
                </AdminActionButton>
              </div>
            ) : (
              <fieldset
                key={index}
                disabled={recovery.hasConflict}
                aria-label={`일정 ${index + 1} 편집`}
                className="grid min-w-0 items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--background)]/72 p-4 sm:grid-cols-2"
              >
                <input
                  ref={(input) => {
                    if (input && pendingDateFocus.current === index) {
                      pendingDateFocus.current = null;
                      input.focus();
                    }
                  }}
                  type="date"
                  value={exception.date}
                  onChange={(e) => setExceptionField(index, "date", e.target.value)}
                  className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
                  aria-label={`일정 ${index + 1} 날짜`}
                />
                <label className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--muted)]">
                  <input
                    type="checkbox"
                    checked={exception.open}
                    onChange={(e) => setExceptionField(index, "open", e.target.checked)}
                    className="h-4 w-4 cursor-pointer accent-[var(--color-primary)]"
                  />
                  운영
                </label>
                <input
                  type="text"
                  value={exception.time}
                  onChange={(e) => setExceptionField(index, "time", e.target.value)}
                  placeholder={exception.open ? "10:00 - 15:00" : "휴진"}
                  className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-light)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
                  aria-label={`일정 ${index + 1} 시간`}
                />
                <input
                  type="text"
                  value={exception.note ?? ""}
                  onChange={(e) => setExceptionField(index, "note", e.target.value)}
                  placeholder="예: 현충일 휴진"
                  className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-light)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
                  aria-label={`일정 ${index + 1} 비고`}
                />
                <AdminActionButton
                  tone="danger"
                  onClick={() => removeException(index)}
                  className="min-h-11 px-3 text-sm sm:col-span-2 sm:w-fit"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  삭제
                </AdminActionButton>
              </fieldset>
            )
          ))}
        </div>
      )}
    </div>
  );

  const handleSyncGoogleNow = async () => {
    if (googleSyncing) return;
    setGoogleSyncing(true);
    setGoogleSyncMessage(null);
    try {
      const res = await adminMutateJson<{ data: SpecialHoursSyncResult }>(
        "/api/admin/business-profile/special-hours",
        "POST",
      );
      const result = res.data;
      if (result.status === "synced") {
        setGoogleSyncMessage({
          tone: "ok",
          text: `구글 비즈니스 프로필에 ${result.appliedCount}건을 즉시 반영했습니다.`,
        });
      } else if (result.status === "unchanged") {
        setGoogleSyncMessage({
          tone: "ok",
          text: "구글 비즈니스 프로필과 이미 일치합니다.",
        });
      } else if (result.status === "unconfigured") {
        setGoogleSyncMessage({
          tone: "error",
          text: "구글 비즈니스 프로필 API 설정이 되어 있지 않습니다.",
        });
      } else if (result.status === "skipped") {
        setGoogleSyncMessage({ tone: "error", text: result.message });
      }
    } catch (err) {
      setGoogleSyncMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "구글 비즈니스 프로필 반영에 실패했습니다.",
      });
    } finally {
      setGoogleSyncing(false);
    }
  };

  const handleCopyExceptions = async () => {
    const lines = orderedExceptions.map(({ exception }) => {
      const status = exception.open ? (exception.time || "단축·변경 진료") : "휴진";
      const note = exception.note?.trim() ? ` (${exception.note.trim()})` : "";
      return `${exception.date}${note}: ${status}`;
    });
    const text = lines.length > 0 ? lines.join("\n") : "등록된 예외 일정이 없습니다.";
    try {
      await navigator.clipboard.writeText(text);
      setCopiedExceptions(true);
      setTimeout(() => setCopiedExceptions(false), 2000);
    } catch {
      setGoogleSyncMessage({ tone: "error", text: "클립보드 복사에 실패했습니다." });
    }
  };

  return (
    <section aria-label="휴진·단축·연장 진료 관리" className="min-w-0 space-y-4">
      <HoursSaveStatus editor={editor} />
      <HoursExceptionCalendar ref={calendarRegion} schedule={form.schedule} exceptions={form.exceptions}
        closedDays={form.closedDays}
        dynamicHolidays={syncedHolidays?.holidays}
        holidaySyncSource={syncedHolidays?.source}
        refreshingHolidays={refreshingHolidays}
        holidayRefreshMessage={holidayRefreshMessage}
        onRefreshHolidays={handleRefreshHolidays}
        disabled={exceptionActionsDisabled || saving} notice={calendarNotice} onSelectDate={selectCalendarDate} />
      <SectionShell
        title="휴진·단축·연장 진료"
        canEdit={false}
        description={EXCEPTION_DESCRIPTION}
        summary={EXCEPTION_DESCRIPTION}
        preview={exceptionSection}
        saving={saving}
        saved={saved}
        dirty={dirty}
        pendingSaveMessage="저장을 눌러야 서버에 반영됩니다."
        recovery={recovery}
        onSave={handleSave}
        saveBlocked={Boolean(loadError)}
        saveError={saveError}
        additionalEditing={exceptionEditor !== null || dirty || saved}
      >
        {null}
      </SectionShell>

      <div className={`rounded-2xl border p-4 ${saved ? "border-emerald-200 bg-emerald-50/60" : "border-[var(--border)] bg-[var(--surface)]"}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              외부 채널 반영 안내 (구글 자동 · 네이버/카카오 수동)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
              저장된 예외 일정과 공휴일은 매일 새벽 구글 비즈니스 프로필에 자동 반영됩니다.
              네이버 스마트플레이스·카카오맵은 공식 수정 API가 없어 직접 입력이 필요합니다(네이버 예약 휴무일 별도 확인).
            </p>
          </div>
          <AdminActionLink tone="dark" href="/admin/operations/business-profile">
            구글 동기화 현황 보기
          </AdminActionLink>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <AdminActionButton
            tone="primary"
            onClick={handleSyncGoogleNow}
            disabled={googleSyncing || dirty || saving}
            className="min-h-9 px-3 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${googleSyncing ? "animate-spin" : ""}`} aria-hidden="true" />
            {googleSyncing ? "구글 반영 중…" : "구글 프로필 즉시 반영"}
          </AdminActionButton>
          <AdminActionButton
            tone="dark"
            onClick={handleCopyExceptions}
            disabled={orderedExceptions.length === 0}
            className="min-h-9 px-3 text-xs"
          >
            {copiedExceptions ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            {copiedExceptions ? "복사됨" : "예외 일정 복사"}
          </AdminActionButton>
          <a
            href={NAVER_SMARTPLACE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-slate-100"
          >
            네이버 스마트플레이스
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
          <a
            href={KAKAO_BUSINESS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-slate-100"
          >
            카카오맵 매장관리
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>

        {dirty && (
          <p className="mt-2 text-xs text-amber-800">
            먼저 위에서 &apos;저장&apos;을 누른 뒤 구글 프로필 즉시 반영을 실행해 주세요.
          </p>
        )}
        {googleSyncMessage && (
          <p
            role="status"
            className={`mt-2 text-xs font-medium ${googleSyncMessage.tone === "ok" ? "text-emerald-700" : "text-rose-700"}`}
          >
            {googleSyncMessage.text}
          </p>
        )}
      </div>
    </section>
  );
}
