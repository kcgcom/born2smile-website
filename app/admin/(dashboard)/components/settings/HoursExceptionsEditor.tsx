"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AdminActionButton } from "@/components/admin/AdminChrome";
import { SectionShell, LoadingPlaceholder } from "../shared";
import { HoursSaveStatus } from "./HoursSaveStatus";
import { useHoursSettingsEditor } from "./useHoursSettingsEditor";
import { HoursExceptionCalendar } from "./HoursExceptionCalendar";
import { getIntervals } from "@/lib/clinic-hours";
import type { SyncedHolidaysResult } from "@/lib/korean-holidays-sync";
import { adminFetch } from "@/lib/admin-fetch";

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
    </section>
  );
}
