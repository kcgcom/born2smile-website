"use client";

import { useRouter } from "next/navigation";
import { ExternalLink, RotateCcw } from "lucide-react";
import { AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { DraftRecoveryNotice } from "@/components/admin/DraftRecoveryNotice";
import {
  SEASON_THEME_SCHEDULES,
  THEME_PREVIEW_PARAM,
  getKstMonthDay,
  getMaxDaysInMonth,
  getSeasonScheduleMeta,
  isMonthDayInPeriod,
  resolveActiveSeasonTheme,
  type ActiveSeasonThemeId,
  type SeasonThemeId,
  type SeasonThemeMode,
  type SeasonThemePeriod,
  type SiteThemeConfig,
} from "@/components/themes/season-schedules";
import { AdminErrorState } from "../AdminErrorState";
import { LoadingPlaceholder, SaveButton } from "../shared";
import { CacheRefreshNotice } from "./CacheRefreshNotice";
import { useSettingsEditor } from "./useSettingsEditor";

const MODE_OPTIONS: ReadonlyArray<{
  value: SeasonThemeMode;
  label: string;
  description: string;
}> = [
  {
    value: "auto",
    label: "자동 (KST 기간 기준)",
    description: "아래에 지정한 매년 KST 날짜 범위에 맞춰 자동으로 켜지고 꺼집니다.",
  },
  {
    value: "force-active",
    label: "강제 활성 (기간 무관)",
    description: "날짜와 관계없이 선택한 시즌 테마를 즉시 적용합니다.",
  },
  {
    value: "force-off",
    label: "강제 비활성 (기본 테마 고정)",
    description: "시즌 기간 중에도 모든 시즌 연출을 끄고 평상시 기본 화면을 유지합니다.",
  },
];

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

function formatPeriod(period: SeasonThemePeriod): string {
  return `${period.startMonth}월 ${period.startDay}일 ~ ${period.endMonth}월 ${period.endDay}일`;
}

function getThemeDisplayLabel(themeId: SeasonThemeId): string {
  if (themeId === "default") return "기본 테마 (평상시)";
  return getSeasonScheduleMeta(themeId).label;
}

function ThemePreviewCard({ themeId }: { themeId: SeasonThemeId }) {
  const isWinterNight = themeId === "winter-night";
  const isSpringBlossom = themeId === "spring-blossom";
  const isSummerOcean = themeId === "summer-ocean";
  const isAutumnFoliage = themeId === "autumn-foliage";

  const surfaceClass = isWinterNight
    ? "border-[#1E468F] bg-gradient-to-b from-[#071633] via-[#092252] to-[#13377A] text-white"
    : isSpringBlossom
      ? "border-[#E8B4C4] bg-gradient-to-b from-[#FDF2F5] via-[#FFF7F9] to-white text-[#1F2430]"
      : isSummerOcean
        ? "border-[#9AD4E6] bg-gradient-to-b from-[#E8F7FC] via-[#F1FAFD] to-white text-[#0C2340]"
        : isAutumnFoliage
          ? "border-[#E8C5A0] bg-gradient-to-b from-[#FDF5EC] via-[#FFF9F2] to-white text-[#261C15]"
          : "border-slate-200 bg-gradient-to-b from-blue-50/70 to-white text-slate-900";

  return (
    <div
      className={`relative flex min-h-32 flex-col justify-center overflow-hidden rounded-xl border px-4 py-5 transition-colors ${surfaceClass}`}
    >
      {isWinterNight ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-10 opacity-75" aria-hidden="true">
          <span className="absolute top-3 left-5 size-1 rounded-full bg-amber-100" />
          <span className="absolute top-5 right-8 size-1.5 rounded-full bg-amber-200" />
          <span className="absolute top-2.5 left-1/4 size-1 rounded-full bg-white/80" />
          <span className="absolute top-4 right-1/4 size-1 rounded-full bg-blue-100/80" />
        </div>
      ) : null}

      {isSpringBlossom ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-10 opacity-90" aria-hidden="true">
          <span className="absolute top-3 left-5 size-2 rounded-full bg-[#F9C6D6]" />
          <span className="absolute top-5 right-7 size-2.5 rounded-full bg-[#F4A5BE]/80" />
          <span className="absolute top-2.5 left-1/4 size-1.5 rounded-full bg-[#FDE7EF]" />
          <span className="absolute top-4 right-1/4 size-1.5 rounded-full bg-[#E6C260]/70" />
        </div>
      ) : null}

      {isSummerOcean ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-10 opacity-90" aria-hidden="true">
          <span className="absolute top-3 left-5 h-1 w-4 rounded-full bg-[#7DD3FC]" />
          <span className="absolute top-5 right-7 h-1.5 w-5 rounded-full bg-[#5EEAD4]/85" />
          <span className="absolute top-2.5 left-1/4 size-1.5 rounded-full bg-[#FEF08A]" />
          <span className="absolute top-4 right-1/4 h-1 w-3.5 rounded-full bg-[#38BDF8]/70" />
        </div>
      ) : null}

      {isAutumnFoliage ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-10 opacity-90" aria-hidden="true">
          <span className="absolute top-3 left-5 size-2 rounded-full bg-[#D96B38]/85" />
          <span className="absolute top-5 right-7 size-2.5 rounded-full bg-[#F4C44E]/90" />
          <span className="absolute top-2.5 left-1/4 size-1.5 rounded-full bg-[#BA442A]/75" />
          <span className="absolute top-4 right-1/4 size-1.5 rounded-full bg-[#EBB03E]/85" />
        </div>
      ) : null}

      <div className="relative space-y-1.5 text-center">
        {isWinterNight ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4B869]/45 bg-[#0B1E45]/75 px-2.5 py-0.5 text-[11px] font-medium text-[#FDE68A]">
            <span className="size-1.5 rounded-full bg-red-400" aria-hidden="true" />
            따뜻한 성탄절 · 행복한 연말 보내세요
            <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
          </span>
        ) : isSpringBlossom ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E8B4C4]/75 bg-white/85 px-2.5 py-0.5 text-[11px] font-medium text-[#8B3A52]">
            <span className="size-1.5 rounded-full bg-[#F493B2]" aria-hidden="true" />
            따뜻한 봄날 · 건강하고 활짝 웃는 계절 되세요
            <span className="size-1.5 rounded-full bg-[#D4A351]" aria-hidden="true" />
          </span>
        ) : isSummerOcean ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#9AD4E6]/80 bg-white/85 px-2.5 py-0.5 text-[11px] font-medium text-[#0E5A73]">
            <span className="size-1.5 rounded-full bg-[#38BDF8]" aria-hidden="true" />
            시원한 여름 · 건강하고 상쾌한 하루 보내세요
            <span className="size-1.5 rounded-full bg-[#2DD4BF]" aria-hidden="true" />
          </span>
        ) : isAutumnFoliage ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E8C5A0]/80 bg-white/85 px-2.5 py-0.5 text-[11px] font-medium text-[#9A3F1B]">
            <span className="size-1.5 rounded-full bg-[#D96B38]" aria-hidden="true" />
            깊어가는 가을 · 평안하고 따뜻한 계절 보내세요
            <span className="size-1.5 rounded-full bg-[#EBB03E]" aria-hidden="true" />
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full border border-blue-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-primary-dark)]">
            평상시 기본 히어로
          </span>
        )}
        <p
          className={`text-[11px] font-semibold tracking-widest uppercase ${
            isWinterNight
              ? "text-[#E6CC80]"
              : isSpringBlossom
                ? "text-[#9D4E63]"
                : isSummerOcean
                  ? "text-[#0E5A73]"
                  : isAutumnFoliage
                    ? "text-[#9A3F1B]"
                    : "text-[var(--color-gold-text)]"
          }`}
        >
          우리가족 평생주치의
        </p>
        <p className="font-headline text-base font-bold leading-snug break-keep">
          꼭! 필요한 치료만 오래오래 편안하게
        </p>
      </div>
    </div>
  );
}

export function SeasonThemeEditor() {
  const router = useRouter();
  const {
    form,
    data,
    loading,
    loadError,
    refetch,
    saving,
    saved,
    dirty,
    recovery,
    saveError,
    cacheRefreshPending,
    cacheRetry,
    retryCacheRefresh,
    handleSave,
    updateForm,
  } = useSettingsEditor<SiteThemeConfig>("/api/admin/site-config/theme", {
    onSaved: () => router.refresh(),
  });

  if (!form) {
    if (loading && !loadError) return <LoadingPlaceholder />;
    return (
      <AdminErrorState
        message={`시즌 테마 조회 실패: ${loadError ?? "설정 데이터를 불러올 수 없습니다."}`}
        onRetry={refetch}
      />
    );
  }

  const kstNow = getKstMonthDay();
  const effectiveTheme = resolveActiveSeasonTheme(form);
  const savedEffectiveTheme = data ? resolveActiveSeasonTheme(data) : effectiveTheme;
  const saveDisabled = Boolean(loadError) || recovery.hasConflict || (!dirty && !saving);
  const showMobileSaveBar = dirty || saving || Boolean(saveError) || saved;
  const isAutoMode = form.mode === "auto";

  const setMode = (mode: SeasonThemeMode) => {
    updateForm((prev) => ({ ...prev, mode }));
  };

  const setForcedTheme = (forcedTheme: ActiveSeasonThemeId) => {
    updateForm((prev) => ({ ...prev, forcedTheme }));
  };

  const updatePeriodField = (
    themeId: ActiveSeasonThemeId,
    field: keyof SeasonThemePeriod,
    value: number,
  ) => {
    updateForm((prev) => {
      const current = prev.schedules[themeId];
      const next: SeasonThemePeriod = { ...current, [field]: value };
      if (field === "startMonth") {
        next.startDay = Math.min(next.startDay, getMaxDaysInMonth(value));
      } else if (field === "endMonth") {
        next.endDay = Math.min(next.endDay, getMaxDaysInMonth(value));
      }
      return {
        ...prev,
        schedules: {
          ...prev.schedules,
          [themeId]: next,
        },
      };
    });
  };

  const resetScheduleToDefault = (themeId: ActiveSeasonThemeId) => {
    const meta = getSeasonScheduleMeta(themeId);
    updateForm((prev) => ({
      ...prev,
      schedules: {
        ...prev.schedules,
        [themeId]: {
          startMonth: meta.startMonth,
          startDay: meta.startDay,
          endMonth: meta.endMonth,
          endDay: meta.endDay,
        },
      },
    }));
  };

  const statusDescription =
    form.mode === "force-off"
      ? "강제 비활성 모드이므로 기간과 무관하게 기본 테마로 고정됩니다."
      : form.mode === "force-active"
        ? `강제 활성 모드이므로 기간과 무관하게 「${getThemeDisplayLabel(form.forcedTheme)}」 테마가 적용됩니다.`
        : effectiveTheme === "default"
          ? `자동 모드 · 오늘(KST ${kstNow.month}월 ${kstNow.day}일)은 활성 시즌 기간이 아니므로 기본 테마가 적용됩니다.`
          : `자동 모드 · 오늘(KST ${kstNow.month}월 ${kstNow.day}일)이 설정 기간에 해당하여 자동으로 활성화됩니다.`;

  return (
    <div
      role="region"
      aria-label="시즌 테마 설정"
      className={`space-y-4 ${showMobileSaveBar ? "max-sm:pb-16" : ""}`}
    >
      <h1 className="sr-only">시즌 테마</h1>

      {loadError && (
        <AdminErrorState message={`시즌 테마 조회 실패: ${loadError}`} onRetry={refetch} />
      )}

      <CacheRefreshNotice
        pending={cacheRefreshPending}
        retryResult={cacheRetry}
        onRetry={retryCacheRefresh}
        disabled={saving}
        label="시즌 테마 설정은 저장됐지만 공개 캐시 갱신이 지연되고 있습니다."
      />

      {(recovery.hasConflict || recovery.recoveryNotice) && (
        <DraftRecoveryNotice recovery={recovery} />
      )}

      {saveError && (
        <AdminNotice tone="error">저장 실패: {saveError}</AdminNotice>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* 좌측 단일 설정 카드: 활성화 방식 + 자동 활성화 기간 전체를 하나의 저장 단위로 관리 */}
        <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-[var(--foreground)]">
                  활성화 방식
                </h2>
                {(dirty || saved) && (
                  <AdminPill tone={dirty ? "sky" : "success"} className="shrink-0 whitespace-nowrap">
                    {dirty ? "수정됨" : "저장 완료"}
                  </AdminPill>
                )}
              </div>
              <p className="mt-1 break-keep text-sm text-[var(--muted)]">
                첫 페인트 전 적용 스크립트와 홈페이지 히어로·인사말 연출을 함께 제어합니다.
              </p>
            </div>
            <div className="hidden shrink-0 sm:block">
              <SaveButton
                saving={saving}
                saved={saved}
                disabled={saveDisabled}
                onClick={handleSave}
              />
            </div>
          </div>

          <fieldset disabled={recovery.hasConflict} className="mt-5 space-y-6">
            {/* 1. 활성화 방식 선택 */}
            <div>
              <div role="radiogroup" aria-label="시즌 테마 활성화 방식" className="space-y-2.5">
                {MODE_OPTIONS.map((option) => {
                  const selected = form.mode === option.value;
                  return (
                    <label
                      key={option.value}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                        selected
                          ? "border-[var(--color-primary)] bg-blue-50/60 ring-1 ring-[var(--color-primary)]/20"
                          : "border-[var(--border)] bg-[var(--background)]/70 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="season-theme-mode"
                        value={option.value}
                        checked={selected}
                        onChange={() => setMode(option.value)}
                        className="mt-1 size-4 accent-[var(--color-primary)]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[var(--foreground)] break-keep">
                          {option.label}
                        </p>
                        <p className="mt-0.5 break-keep text-xs leading-5 text-[var(--muted)]">
                          {option.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              {form.mode === "force-active" && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                  <label
                    htmlFor="forced-theme-select"
                    className="block pl-0.5 text-xs font-semibold text-[var(--foreground)]"
                  >
                    강제 적용할 테마
                  </label>
                  <select
                    id="forced-theme-select"
                    value={form.forcedTheme}
                    onChange={(event) => {
                      const next = event.target.value as ActiveSeasonThemeId;
                      setForcedTheme(next);
                    }}
                    className="mt-1.5 w-full rounded-lg border border-slate-300/90 bg-white px-3 py-2 text-sm font-medium text-[var(--foreground)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
                  >
                    {SEASON_THEME_SCHEDULES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* 2. 자동 활성화 기간 (KST) */}
            <div
              className={`border-t border-slate-200/80 pt-6 transition-opacity ${
                isAutoMode ? "" : "opacity-70"
              }`}
            >
              <div className="mb-3.5">
                <h2 className="text-base font-bold text-[var(--foreground)]">
                  자동 활성화 기간 (KST)
                </h2>
                <p className="mt-1 break-keep text-xs leading-5 text-[var(--muted)]">
                  {isAutoMode
                    ? "자동 모드에서 사용할 매년 한국시간(KST) 기준 기간입니다. 시작일이 종료일보다 뒤이면 연말~연초(예: 12월 20일 ~ 1월 5일) 기간으로 동작합니다."
                    : `현재 ${form.mode === "force-active" ? "강제 활성" : "강제 비활성"} 모드가 적용 중입니다. 자동 모드로 전환하면 아래 기간이 사용됩니다.`}
                </p>
              </div>

              <div className="space-y-3">
                {SEASON_THEME_SCHEDULES.map((item) => {
                  const period = form.schedules[item.id];
                  const inPeriodToday = isMonthDayInPeriod(kstNow.month, kstNow.day, period);
                  const isDefaultPeriod =
                    period.startMonth === item.startMonth
                    && period.startDay === item.startDay
                    && period.endMonth === item.endMonth
                    && period.endDay === item.endDay;

                  const startDays = Array.from(
                    { length: getMaxDaysInMonth(period.startMonth) },
                    (_, index) => index + 1,
                  );
                  const endDays = Array.from(
                    { length: getMaxDaysInMonth(period.endMonth) },
                    (_, index) => index + 1,
                  );

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[var(--border)] bg-[var(--background)]/75 p-4"
                    >
                      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                          <h3 className="text-sm font-bold text-[var(--foreground)] break-keep">
                            {item.label}
                          </h3>
                          {isAutoMode && (
                            <span
                              className={`shrink-0 whitespace-nowrap text-xs font-medium ${
                                inPeriodToday ? "text-emerald-700" : "text-[var(--muted)]"
                              }`}
                            >
                              · {inPeriodToday ? "오늘 KST 해당" : "기간 외"}
                            </span>
                          )}
                        </div>

                        {!isDefaultPeriod && (
                          <button
                            type="button"
                            onClick={() => resetScheduleToDefault(item.id)}
                            aria-label={`${item.label} 기본 기간 복원 (${formatPeriod(item)})`}
                            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-slate-300/80 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 md:min-h-8"
                          >
                            <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>기본 기간 복원</span>
                          </button>
                        )}
                      </div>

                      <p className="mt-1 break-keep text-xs leading-5 text-[var(--muted)]">
                        {item.description}
                      </p>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <span className="block pl-0.5 text-xs font-medium text-[var(--muted)]">
                            시작일 (KST 00:00부터)
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              aria-label={`${item.label} 시작 월`}
                              value={period.startMonth}
                              onChange={(e) =>
                                updatePeriodField(item.id, "startMonth", Number(e.target.value))
                              }
                              className="rounded-lg border border-slate-300/90 bg-white px-2.5 py-2 text-sm tabular-nums text-[var(--foreground)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
                            >
                              {MONTHS.map((m) => (
                                <option key={m} value={m}>
                                  {m}월
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label={`${item.label} 시작 일`}
                              value={period.startDay}
                              onChange={(e) =>
                                updatePeriodField(item.id, "startDay", Number(e.target.value))
                              }
                              className="rounded-lg border border-slate-300/90 bg-white px-2.5 py-2 text-sm tabular-nums text-[var(--foreground)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
                            >
                              {startDays.map((d) => (
                                <option key={d} value={d}>
                                  {d}일
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="block pl-0.5 text-xs font-medium text-[var(--muted)]">
                            종료일 (KST 23:59까지)
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              aria-label={`${item.label} 종료 월`}
                              value={period.endMonth}
                              onChange={(e) =>
                                updatePeriodField(item.id, "endMonth", Number(e.target.value))
                              }
                              className="rounded-lg border border-slate-300/90 bg-white px-2.5 py-2 text-sm tabular-nums text-[var(--foreground)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
                            >
                              {MONTHS.map((m) => (
                                <option key={m} value={m}>
                                  {m}월
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label={`${item.label} 종료 일`}
                              value={period.endDay}
                              onChange={(e) =>
                                updatePeriodField(item.id, "endDay", Number(e.target.value))
                              }
                              className="rounded-lg border border-slate-300/90 bg-white px-2.5 py-2 text-sm tabular-nums text-[var(--foreground)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
                            >
                              {endDays.map((d) => (
                                <option key={d} value={d}>
                                  {d}일
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </fieldset>
        </AdminSurface>

        {/* 우측: 현재 상태 요약 & 미리보기 */}
        <AdminSurface tone="white" className="space-y-4 rounded-2xl p-4 sm:p-6">
          <h2 className="text-lg font-bold text-[var(--foreground)]">
            적용 상태 · 미리보기
          </h2>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[var(--muted)]">
                {dirty ? "변경 적용 시" : "현재 적용 테마"}
              </span>
              <AdminPill
                tone={effectiveTheme === "default" ? "white" : "sky"}
                className="shrink-0 whitespace-nowrap"
              >
                {getThemeDisplayLabel(effectiveTheme)}
              </AdminPill>
            </div>
            <p className="mt-2 break-keep text-xs leading-5 text-slate-600">
              {statusDescription}
            </p>
            {dirty && data && (
              <p className="mt-2 border-t border-slate-200/80 pt-2 text-xs text-slate-500">
                현재 저장된 라이브 설정: {getThemeDisplayLabel(savedEffectiveTheme)}
              </p>
            )}
          </div>

          <ThemePreviewCard themeId={effectiveTheme} />

          <div className="space-y-2 border-t border-slate-200/80 pt-3">
            <p className="text-xs font-semibold text-[var(--foreground)]">
              실제 홈페이지에서 미리보기
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
              {SEASON_THEME_SCHEDULES.map((item) => (
                <a
                  key={item.id}
                  href={`/?${THEME_PREVIEW_PARAM}=${item.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-300/80 bg-slate-50/80 px-3.5 py-2 text-sm font-medium text-slate-800 break-keep transition-colors hover:bg-slate-100/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  <span>{item.label} 미리보기</span>
                  <ExternalLink className="size-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                  <span className="sr-only"> (새 탭)</span>
                </a>
              ))}
              <a
                href={`/?${THEME_PREVIEW_PARAM}=default`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-300/80 bg-slate-50/80 px-3.5 py-2 text-sm font-medium text-slate-800 break-keep transition-colors hover:bg-slate-100/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <span>기본 테마 미리보기</span>
                <ExternalLink className="size-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                <span className="sr-only"> (새 탭)</span>
              </a>
            </div>
            <p className="break-keep text-[11px] leading-4 text-[var(--muted)]">
              로그인된 관리자 브라우저에서만 미리보기 파라미터가 동작하며 일반 방문자 화면에는 적용되지 않습니다.
            </p>
          </div>
        </AdminSurface>
      </div>

      {/* 모바일 하단 고정 저장 바 */}
      {showMobileSaveBar && (
        <div className="sticky bottom-0 z-20 -mx-3 flex items-center justify-between gap-2 border-t border-slate-200 bg-white/95 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.06)] backdrop-blur-sm sm:hidden">
          <p
            role="status"
            className={`min-w-0 break-words text-xs ${
              saveError
                ? "text-red-700"
                : saved
                  ? "text-emerald-700"
                  : "text-slate-600"
            }`}
          >
            {saving
              ? "저장 중…"
              : saveError
                ? `저장 실패: ${saveError}`
                : saved
                  ? "저장 완료"
                  : "저장하지 않은 변경사항이 있습니다."}
          </p>
          <div className="shrink-0">
            <SaveButton
              saving={saving}
              saved={saved}
              disabled={saveDisabled}
              onClick={handleSave}
            />
          </div>
        </div>
      )}
    </div>
  );
}
