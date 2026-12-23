"use client";

import { useSyncExternalStore } from "react";
import {
  SEASON_THEME_SCHEDULES,
  resolveActiveSeasonThemeKst,
  type SeasonSchedule,
  type SeasonThemeId,
} from "./season-schedules";

export {
  SEASON_THEME_SCHEDULES,
  resolveActiveSeasonThemeKst,
  type SeasonSchedule,
  type SeasonThemeId,
};

const emptySubscribe = () => () => {};
const getClientThemeSnapshot = () => resolveActiveSeasonThemeKst();
const getServerThemeSnapshot = (): SeasonThemeId => "default";

/**
 * 정적/ISR 캐시와 무관하게 클라이언트에서 현재 KST 시즌 테마를 판별한다.
 */
export function useActiveSeasonTheme(): SeasonThemeId {
  return useSyncExternalStore(
    emptySubscribe,
    getClientThemeSnapshot,
    getServerThemeSnapshot,
  );
}

/**
 * 특정 시즌 테마가 현재 활성화되어 있는지 반환한다.
 */
export function useIsSeasonThemeActive(themeId: Exclude<SeasonThemeId, "default">): boolean {
  return useActiveSeasonTheme() === themeId;
}
