export type SeasonThemeId =
  | "default"
  | "winter-night"
  | "spring-blossom"
  | "summer-ocean"
  | "autumn-foliage";
export type ActiveSeasonThemeId = Exclude<SeasonThemeId, "default">;
export type SeasonThemeMode = "auto" | "force-active" | "force-off";

export const THEME_PREVIEW_PARAM = "theme-preview";

export interface SeasonThemePeriod {
  startMonth: number;
  startDay: number;
  endMonth: number;
  endDay: number;
}

export interface SeasonSchedule extends SeasonThemePeriod {
  id: ActiveSeasonThemeId;
  label: string;
  description: string;
}

export type SeasonThemeSchedulesMap = Record<ActiveSeasonThemeId, SeasonThemePeriod>;

export interface SiteThemeConfig {
  mode: SeasonThemeMode;
  forcedTheme: ActiveSeasonThemeId;
  schedules: SeasonThemeSchedulesMap;
}

/**
 * 매년 KST 기준으로 자동 활성화되는 시즌 테마 목록.
 * 새 시즌 테마(예: 봄, 명절 등)를 추가할 때 이 테이블에 기본 기간을 등록한다.
 */
export const SEASON_THEME_SCHEDULES: readonly SeasonSchedule[] = [
  {
    id: "winter-night",
    label: "연말·성탄절 겨울 밤하늘",
    description: "겨울 밤하늘·별무리·유성·눈송이 배경과 인사말 편지 봉랍 씰을 적용합니다.",
    startMonth: 12,
    startDay: 15,
    endMonth: 12,
    endDay: 31,
  },
  {
    id: "spring-blossom",
    label: "봄 벚꽃",
    description: "따스한 봄 햇살·벚꽃 가지·흩날리는 꽃잎 배경과 인사말 편지 벚꽃 봉랍 씰을 적용합니다.",
    startMonth: 3,
    startDay: 25,
    endMonth: 4,
    endDay: 15,
  },
  {
    id: "summer-ocean",
    label: "한여름 바다 윤슬",
    description: "청량한 에메랄드-블루 그라데이션·수면 윤슬 빛 반사·파도 배경과 인사말 편지 바다 물결 봉랍 씰을 적용합니다.",
    startMonth: 7,
    startDay: 20,
    endMonth: 8,
    endDay: 20,
  },
  {
    id: "autumn-foliage",
    label: "만추 단풍·은행잎",
    description: "따뜻한 가을 햇살·단풍 가지·흩날리는 단풍잎·은행잎 배경과 인사말 편지 단풍 봉랍 씰을 적용합니다.",
    startMonth: 10,
    startDay: 15,
    endMonth: 11,
    endDay: 10,
  },
];

export const ACTIVE_SEASON_THEME_IDS: readonly ActiveSeasonThemeId[] =
  SEASON_THEME_SCHEDULES.map((item) => item.id);

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export function getMaxDaysInMonth(month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) return 31;
  return DAYS_IN_MONTH[month - 1];
}

export function isValidSeasonMonthDay(month: number, day: number): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= getMaxDaysInMonth(month);
}

export function isActiveSeasonThemeId(value: unknown): value is ActiveSeasonThemeId {
  return typeof value === "string" && (ACTIVE_SEASON_THEME_IDS as readonly string[]).includes(value);
}

export function isSeasonThemeId(value: unknown): value is SeasonThemeId {
  return value === "default" || isActiveSeasonThemeId(value);
}

export function getSeasonScheduleMeta(id: ActiveSeasonThemeId): SeasonSchedule {
  return SEASON_THEME_SCHEDULES.find((item) => item.id === id) ?? SEASON_THEME_SCHEDULES[0];
}

export function defaultSeasonSchedulesMap(): SeasonThemeSchedulesMap {
  return Object.fromEntries(
    SEASON_THEME_SCHEDULES.map((item) => [
      item.id,
      {
        startMonth: item.startMonth,
        startDay: item.startDay,
        endMonth: item.endMonth,
        endDay: item.endDay,
      },
    ]),
  ) as SeasonThemeSchedulesMap;
}

export function defaultSiteThemeConfig(): SiteThemeConfig {
  return {
    mode: "auto",
    forcedTheme: SEASON_THEME_SCHEDULES[0].id,
    schedules: defaultSeasonSchedulesMap(),
  };
}

function normalizePeriod(raw: unknown, fallback: SeasonThemePeriod): SeasonThemePeriod {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...fallback };
  const candidate = raw as Partial<SeasonThemePeriod>;
  const { startMonth, startDay, endMonth, endDay } = candidate;
  if (
    typeof startMonth === "number"
    && typeof startDay === "number"
    && typeof endMonth === "number"
    && typeof endDay === "number"
    && isValidSeasonMonthDay(startMonth, startDay)
    && isValidSeasonMonthDay(endMonth, endDay)
  ) {
    return { startMonth, startDay, endMonth, endDay };
  }
  return { ...fallback };
}

export function normalizeSiteThemeConfig(raw: unknown): SiteThemeConfig {
  const defaults = defaultSiteThemeConfig();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return defaults;

  const data = raw as Record<string, unknown>;
  const mode: SeasonThemeMode =
    data.mode === "auto" || data.mode === "force-active" || data.mode === "force-off"
      ? data.mode
      : defaults.mode;

  const forcedTheme: ActiveSeasonThemeId = isActiveSeasonThemeId(data.forcedTheme)
    ? data.forcedTheme
    : defaults.forcedTheme;

  const rawSchedules =
    data.schedules && typeof data.schedules === "object" && !Array.isArray(data.schedules)
      ? (data.schedules as Record<string, unknown>)
      : {};

  const schedules = Object.fromEntries(
    SEASON_THEME_SCHEDULES.map((item) => [
      item.id,
      normalizePeriod(rawSchedules[item.id], {
        startMonth: item.startMonth,
        startDay: item.startDay,
        endMonth: item.endMonth,
        endDay: item.endDay,
      }),
    ]),
  ) as SeasonThemeSchedulesMap;

  return { mode, forcedTheme, schedules };
}

export function resolveEffectiveSchedules(config?: SiteThemeConfig | null): SeasonSchedule[] {
  const normalized = config ? normalizeSiteThemeConfig(config) : defaultSiteThemeConfig();
  return SEASON_THEME_SCHEDULES.map((item) => ({
    ...item,
    ...normalized.schedules[item.id],
  }));
}

export function getKstMonthDay(date: Date = new Date()): { month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);

  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return { month, day };
}

export function isMonthDayInPeriod(month: number, day: number, period: SeasonThemePeriod): boolean {
  const current = month * 100 + day;
  const start = period.startMonth * 100 + period.startDay;
  const end = period.endMonth * 100 + period.endDay;

  if (start <= end) {
    return current >= start && current <= end;
  }
  // 연말~연초를 걸치는 기간(예: 12/28 ~ 1/3) 지원
  return current >= start || current <= end;
}

/**
 * 저장된 테마 설정과 KST 날짜를 기준으로 현재 활성화된 시즌 테마 ID를 반환한다.
 */
export function resolveActiveSeasonTheme(
  config?: SiteThemeConfig | null,
  date: Date = new Date(),
): SeasonThemeId {
  const normalized = config ? normalizeSiteThemeConfig(config) : defaultSiteThemeConfig();
  if (normalized.mode === "force-off") return "default";
  if (normalized.mode === "force-active") return normalized.forcedTheme;

  const { month, day } = getKstMonthDay(date);
  const matched = resolveEffectiveSchedules(normalized).find((schedule) =>
    isMonthDayInPeriod(month, day, schedule),
  );
  return matched ? matched.id : "default";
}

/**
 * KST 기준 기본 일정에 따라 활성화된 시즌 테마 ID를 반환한다.
 */
export function resolveActiveSeasonThemeKst(date: Date = new Date()): SeasonThemeId {
  return resolveActiveSeasonTheme(undefined, date);
}

/**
 * app/layout.tsx <head> 인라인 스크립트 생성기.
 * 첫 페인트 전 html[data-season-theme]을 설정해 CLS·깜빡임을 방지한다.
 */
export function buildSeasonThemeHeadScript(config?: SiteThemeConfig | null): string {
  const normalized = config ? normalizeSiteThemeConfig(config) : defaultSiteThemeConfig();
  const payload = JSON.stringify({
    mode: normalized.mode,
    forced: normalized.forcedTheme,
    ids: ACTIVE_SEASON_THEME_IDS,
    schedules: resolveEffectiveSchedules(normalized).map((t) => [
      t.id,
      t.startMonth * 100 + t.startDay,
      t.endMonth * 100 + t.endDay,
    ]),
  }).replace(/</g, "\\u003c");

  return `(function(){try{var p=location.pathname;if(p.startsWith("/admin")||p==="/staff"||p.startsWith("/staff/")){delete document.documentElement.dataset.seasonTheme;return}var cfg=${payload};var isAdm=false;try{isAdm=localStorage.getItem("born2smile-admin")==="1"}catch(e){}if(isAdm){var pv=new URLSearchParams(location.search).get("${THEME_PREVIEW_PARAM}");if(pv==="default"){delete document.documentElement.dataset.seasonTheme;return}if(pv&&cfg.ids.indexOf(pv)!==-1){document.documentElement.dataset.seasonTheme=pv;return}}if(cfg.mode==="force-off"){delete document.documentElement.dataset.seasonTheme;return}if(cfg.mode==="force-active"&&cfg.ids.indexOf(cfg.forced)!==-1){document.documentElement.dataset.seasonTheme=cfg.forced;return}var parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Seoul",month:"numeric",day:"numeric"}).formatToParts(new Date());var m=Number(parts.find(function(x){return x.type==="month"}).value);var d=Number(parts.find(function(x){return x.type==="day"}).value);var c=m*100+d;for(var i=0;i<cfg.schedules.length;i++){var a=cfg.schedules[i][1],b=cfg.schedules[i][2];if(a<=b?c>=a&&c<=b:c>=a||c<=b){document.documentElement.dataset.seasonTheme=cfg.schedules[i][0];return}}delete document.documentElement.dataset.seasonTheme}catch(e){}})();`;
}
