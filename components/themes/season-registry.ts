"use client";

import { useSyncExternalStore } from "react";
import {
  SEASON_THEME_SCHEDULES,
  isActiveSeasonThemeId,
  resolveActiveSeasonTheme,
  resolveActiveSeasonThemeKst,
  type ActiveSeasonThemeId,
  type SeasonSchedule,
  type SeasonThemeId,
  type SeasonThemeMode,
  type SiteThemeConfig,
} from "./season-schedules";

export {
  SEASON_THEME_SCHEDULES,
  resolveActiveSeasonTheme,
  resolveActiveSeasonThemeKst,
  type ActiveSeasonThemeId,
  type SeasonSchedule,
  type SeasonThemeId,
  type SeasonThemeMode,
  type SiteThemeConfig,
};

function subscribeSeasonThemeAttribute(onStoreChange: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return () => {};
  }
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-season-theme"],
  });
  return () => observer.disconnect();
}

function getClientThemeSnapshot(): SeasonThemeId {
  if (typeof document === "undefined") return "default";
  const value = document.documentElement.dataset.seasonTheme;
  return isActiveSeasonThemeId(value) ? value : "default";
}

function getServerThemeSnapshot(): SeasonThemeId {
  return "default";
}

/**
 * 첫 페인트 스크립트와 SeasonThemeSync가 반영한 html[data-season-theme] 값을 구독한다.
 */
export function useActiveSeasonTheme(): SeasonThemeId {
  return useSyncExternalStore(
    subscribeSeasonThemeAttribute,
    getClientThemeSnapshot,
    getServerThemeSnapshot,
  );
}

/**
 * 특정 시즌 테마가 현재 활성화되어 있는지 반환한다.
 */
export function useIsSeasonThemeActive(themeId: ActiveSeasonThemeId): boolean {
  return useActiveSeasonTheme() === themeId;
}

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  const mql = window.matchMedia(reducedMotionQuery);
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
}

function getReducedMotionSnapshot(): boolean {
  return window.matchMedia(reducedMotionQuery).matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
}
