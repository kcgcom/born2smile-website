"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { EmergencyNotice } from "@/lib/emergency-notice";
import type { DynamicHolidayMap } from "@/lib/korean-holidays";
import { registerClinicStatusAnalytics } from "@/lib/posthog";
import type { PublicSiteHours } from "@/lib/site-config-supabase";
import { resolveClinicStatus, type ClinicStatusDetail } from "@/lib/clinic-status";

export interface ClinicStatusContextValue {
  hours: PublicSiteHours | null;
  status: ClinicStatusDetail | null;
  emergencyNotice: EmergencyNotice | null;
  dynamicHolidays: DynamicHolidayMap | null;
}

const ClinicStatusContext = createContext<ClinicStatusContextValue>({
  hours: null,
  status: null,
  emergencyNotice: null,
  dynamicHolidays: null,
});

export function ClinicStatusProvider({
  hours,
  dynamicHolidays,
  children,
}: {
  hours: PublicSiteHours;
  dynamicHolidays?: DynamicHolidayMap;
  children: ReactNode;
}) {
  const [now, setNow] = useState<Date | null>(null);
  const [emergencyNotice, setEmergencyNotice] = useState<EmergencyNotice | null>(null);

  // KST 분 경계에 맞춰 현재 시각을 갱신하고 탭 복귀 시 즉시 재계산한다.
  useEffect(() => {
    let tickTimer: ReturnType<typeof setTimeout> | undefined;

    const syncClock = () => {
      const current = new Date();
      setNow(current);
      clearTimeout(tickTimer);
      const msToNextMinute = (60 - current.getSeconds()) * 1000 - current.getMilliseconds() + 50;
      tickTimer = setTimeout(syncClock, Math.max(1_000, msToNextMinute));
    };

    const handleVisible = () => {
      if (!document.hidden) syncClock();
    };

    const rafId = window.requestAnimationFrame(syncClock);
    document.addEventListener("visibilitychange", handleVisible);
    window.addEventListener("focus", handleVisible);

    return () => {
      window.cancelAnimationFrame(rafId);
      clearTimeout(tickTimer);
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("focus", handleVisible);
    };
  }, []);

  // 공개 페이지 전체에서 긴급 공지 폴링을 1회로 통합한다.
  useEffect(() => {
    let request: AbortController | undefined;
    let expiryTimer: ReturnType<typeof setTimeout> | undefined;

    async function refresh() {
      if (document.hidden || request) return;
      const controller = new AbortController();
      request = controller;
      try {
        const response = await fetch("/api/emergency-notice", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) return;
        const { notice: latest }: { notice: EmergencyNotice | null } = await response.json();
        if (controller.signal.aborted) return;
        clearTimeout(expiryTimer);
        const remaining = latest ? Date.parse(latest.expiresAt) - Date.now() : 0;
        setEmergencyNotice(remaining > 0 ? latest : null);
        if (remaining > 0) {
          expiryTimer = setTimeout(
            () => setEmergencyNotice(null),
            Math.min(remaining, 2_147_483_647),
          );
        }
      } catch {
        // 일시적 오류 시 마지막으로 성공한 공지를 만료 시각까지 유지한다.
      } finally {
        request = undefined;
      }
    }

    void refresh();
    const interval = setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      request?.abort();
      clearInterval(interval);
      clearTimeout(expiryTimer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const status = useMemo(
    () => (now ? resolveClinicStatus(hours, now, { emergencyNotice, dynamicHolidays }) : null),
    [hours, now, emergencyNotice, dynamicHolidays],
  );

  const statusRef = useRef<ClinicStatusDetail | null>(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    return registerClinicStatusAnalytics(() => {
      const current = statusRef.current;
      if (!current) return null;
      return {
        clinic_status: current.status,
        clinic_status_reason: current.reason,
      };
    });
  }, []);

  const value = useMemo<ClinicStatusContextValue>(
    () => ({ hours, status, emergencyNotice, dynamicHolidays: dynamicHolidays ?? null }),
    [hours, status, emergencyNotice, dynamicHolidays],
  );

  return (
    <ClinicStatusContext.Provider value={value}>
      {children}
    </ClinicStatusContext.Provider>
  );
}

export function useClinicStatus() {
  return useContext(ClinicStatusContext);
}
