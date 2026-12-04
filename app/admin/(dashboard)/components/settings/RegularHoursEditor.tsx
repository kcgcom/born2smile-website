"use client";

import { FormField, SectionShell, LoadingPlaceholder } from "../shared";
import { HoursSaveStatus } from "./HoursSaveStatus";
import { HoursScheduleSummary } from "./HoursSummaryCard";
import { useHoursSettingsEditor } from "./useHoursSettingsEditor";

export function RegularHoursEditor() {
  const editor = useHoursSettingsEditor("regular");
  const { form, loading, loadError, saving, saved, dirty, recovery, saveError, handleSave, updateForm, setField } = editor;

  if (!form) return loading && !loadError ? <LoadingPlaceholder /> : <HoursSaveStatus editor={editor} />;

  const setScheduleField = (
    index: number,
    key: "time" | "open" | "note",
    value: string | boolean,
  ) => {
    updateForm((prev) => ({
      ...prev,
      schedule: prev.schedule.map((row, i) =>
        i === index ? { ...row, [key]: value } : row,
      ),
    }));
  };

  return (
    <div className="@container flex min-w-0 flex-col space-y-4">
      <HoursSaveStatus editor={editor} />
      <SectionShell
        title="진료시간"
        stretch
        description="요일별 운영 여부와 공지 문구를 함께 관리합니다."
        preview={<HoursScheduleSummary hours={form} />}
        saving={saving}
        saved={saved}
        dirty={dirty}
        recovery={recovery}
        onSave={handleSave}
        saveBlocked={Boolean(loadError)}
        saveError={saveError}
      >
        <div className="mb-4 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--background)]">
          <div className="hidden border-b border-[var(--border)]/50 px-4 py-2 @min-[440px]:grid @min-[440px]:grid-cols-[64px_62px_minmax(0,1fr)_minmax(0,1fr)]">
            <span className="text-xs font-medium text-[var(--muted)]">요일</span>
            <span className="text-xs font-medium text-[var(--muted)]">휴진</span>
            <span className="text-xs font-medium text-[var(--muted)]">시간</span>
            <span className="text-xs font-medium text-[var(--muted)]">비고</span>
          </div>
          {form.schedule.map((row, i) => (
            <div
              key={row.day}
              className={`grid items-center gap-3 px-4 py-4 @min-[440px]:grid-cols-[64px_62px_minmax(0,1fr)_minmax(0,1fr)] ${
                i === 0 ? "" : "border-t border-[var(--border)]/50"
              } ${row.open ? "bg-[var(--background)]" : "bg-[var(--background)]/60"}`}
            >
              <div>
                <div className="text-sm font-semibold text-[var(--foreground)]">{row.day}</div>
                <div className="mt-1 text-xs text-[var(--muted)] @min-[440px]:hidden">
                  {row.open ? "진료일" : "휴진"}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--muted)]">
                <input
                  type="checkbox"
                  checked={!row.open}
                  onChange={(e) => setScheduleField(i, "open", !e.target.checked)}
                  aria-label={`${row.day} 휴진`}
                  className="h-4 w-4 cursor-pointer accent-[var(--color-primary)]"
                />
                휴진
              </label>

              <input
                type="text"
                value={row.time}
                onChange={(e) => setScheduleField(i, "time", e.target.value)}
                placeholder="09:30 - 18:30"
                className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-light)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
                aria-label={`${row.day} 진료 시간`}
              />

              <input
                type="text"
                value={row.note ?? ""}
                onChange={(e) => setScheduleField(i, "note", e.target.value)}
                placeholder="예: 야간진료"
                className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-light)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
                aria-label={`${row.day} 비고`}
              />
            </div>
          ))}
        </div>

        <div className="space-y-3">
          <FormField
            label="점심시간"
            value={form.lunchTime}
            onChange={setField("lunchTime")}
            placeholder="13:00 - 14:00"
          />
          <FormField
            label="휴진일"
            value={form.closedDays}
            onChange={setField("closedDays")}
            placeholder="일요일, 공휴일 휴진"
          />
          <FormField
            label="공지사항"
            value={form.notice}
            onChange={setField("notice")}
            placeholder="토요일 점심시간 없이 진료"
          />
        </div>
      </SectionShell>
    </div>
  );
}
