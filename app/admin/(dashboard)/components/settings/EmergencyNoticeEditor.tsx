"use client";

import { useRef, useState } from "react";
import type { EmergencyNotice, EmergencyStatusOverride } from "@/lib/emergency-notice";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { useAdminApi, useAdminMutation } from "../useAdminApi";
import { EmergencyNoticeDatePicker } from "./EmergencyNoticeDatePicker";
import { formatDateTimeKST, getTodayKST, KST_OFFSET_MS } from "@/lib/date";

const ENDPOINT = "/api/admin/emergency-notice";

const STATUS_OVERRIDE_OPTIONS: Array<{
  value: EmergencyStatusOverride;
  label: string;
  description: string;
}> = [
  { value: "none", label: "자동 상태 유지", description: "일반 안내만 표시" },
  { value: "closed", label: "임시 휴진으로 표시", description: "공개 배지를 임시 휴진으로 전환" },
  { value: "hide", label: "상태 배지 숨김", description: "자동 상태 표시 일시 중단" },
];

const STATUS_OVERRIDE_BADGE: Record<Exclude<EmergencyStatusOverride, "none">, string> = {
  closed: "공개 진료 상태: 임시 휴진으로 연동 중",
  hide: "공개 진료 상태: 배지 숨김 연동 중",
};

interface QuickPreset {
  id: string;
  label: string;
  message: string;
  override: EmergencyStatusOverride;
  getExpiration: () => { date: string; time: string };
}

const QUICK_PRESETS: QuickPreset[] = [
  {
    id: "early-close",
    label: "오늘 조기 마감",
    message: "오늘 진료가 조기 마감되었습니다. 방문 전 전화 또는 네이버 예약을 이용해 주세요.",
    override: "closed",
    getExpiration: () => ({ date: getTodayKST(), time: "23:59" }),
  },
  {
    id: "today-closed",
    label: "오늘 임시 휴진",
    message: "사정상 오늘 임시 휴진합니다. 불편을 드려 죄송합니다.",
    override: "closed",
    getExpiration: () => ({ date: getTodayKST(), time: "23:59" }),
  },
  {
    id: "lunch-change",
    label: "점심시간 변동",
    message: "오늘 점심시간이 임시 변경되었습니다. 방문 전 전화로 확인해 주세요.",
    override: "hide",
    getExpiration: () => {
      const kst = new Date(Date.now() + 2 * 60 * 60 * 1000 + KST_OFFSET_MS).toISOString();
      return { date: kst.slice(0, 10), time: kst.slice(11, 16) };
    },
  },
];

export function EmergencyNoticeEditor() {
  const { data, loading, error, refetch, updatedAt } = useAdminApi<{ notice: EmergencyNotice | null }>(ENDPOINT);
  const { mutate, loading: saving } = useAdminMutation<{ notice: EmergencyNotice | null }>();
  const [message, setMessage] = useState("");
  const [expirationDate, setExpirationDate] = useState("");
  const [expirationTime, setExpirationTime] = useState("");
  const [statusOverride, setStatusOverride] = useState<EmergencyStatusOverride>("none");
  const [feedback, setFeedback] = useState<{ error: boolean; message: string }>();
  const [result, setResult] = useState<{ notice: EmergencyNotice | null; at: number }>();
  const pending = useRef(false);
  const candidate = message.trim();
  const active = (result && result.at >= (updatedAt ?? 0) ? result : data)?.notice;
  const expiresAt = expirationDate && expirationTime ? `${expirationDate}T${expirationTime}` : "";
  const hasDraft = Boolean(candidate || expirationDate || expirationTime || statusOverride !== "none");
  useUnsavedChanges(hasDraft || saving);

  function applyPreset(preset: QuickPreset) {
    const next = preset.getExpiration();
    setMessage(preset.message);
    setExpirationDate(next.date);
    setExpirationTime(next.time);
    setStatusOverride(preset.override);
    setFeedback(undefined);
  }

  async function save(method: "PUT" | "DELETE") {
    if (pending.current) return;
    const expiration = expiresAt.length === 16 ? expiresAt + ":00+09:00" : expiresAt + "+09:00";
    if (method === "PUT" && (!candidate || !(Date.parse(expiration) > Date.now()))) {
      setFeedback({ error: true, message: "공지 문구와 미래의 종료 시각을 입력해 주세요." });
      return;
    }

    pending.current = true;
    setFeedback(undefined);
    const payload = method === "PUT"
      ? {
          message: candidate,
          expiresAt: expiration,
          ...(statusOverride !== "none" ? { statusOverride } : {}),
        }
      : undefined;
    const response = await mutate(ENDPOINT, method, payload);
    pending.current = false;
    if (response.error) {
      setFeedback({ error: true, message: response.error });
      return;
    }
    if (response.data) setResult({ ...response.data, at: Date.now() });
    setMessage("");
    setExpirationDate("");
    setExpirationTime("");
    setStatusOverride("none");
    setFeedback({ error: false, message: method === "PUT" ? "긴급 공지를 게시했습니다." : "긴급 공지를 내렸습니다." });
  }

  return (
    <AdminSurface tone="white" role="region" aria-labelledby="emergency-notice-heading" className="min-w-0 space-y-4 rounded-2xl p-4 sm:p-6 xl:sticky xl:top-6">
      <h2 id="emergency-notice-heading" className="text-lg font-bold">긴급 공지</h2>
      <p className="break-keep text-sm text-[var(--muted)]">홈페이지와 문의·예약 상단에 표시되며, 종료 시각에 자동으로 내려갑니다.</p>
      {loading && <p role="status" className="text-sm">현재 공지를 불러오는 중…</p>}
      {error && <div className="flex flex-wrap items-center gap-2">
        <AdminNotice tone="warning">현재 공지를 불러오지 못했습니다.</AdminNotice>
        <AdminActionButton tone="dark" onClick={() => { setResult(undefined); refetch(); }}>다시 확인</AdminActionButton>
      </div>}
      {active && (
        <div className="rounded-lg border border-[var(--border)] p-3 text-sm">
          <p className="font-medium">게시된 공지</p>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{active.message}</p>
          <p>종료 {formatDateTimeKST(active.expiresAt)} (한국 시간)</p>
          {active.statusOverride && active.statusOverride !== "none" && (
            <p className="mt-1 font-medium text-amber-900">
              {STATUS_OVERRIDE_BADGE[active.statusOverride]}
            </p>
          )}
        </div>
      )}
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-[var(--muted)]">빠른 입력 (확인 후 즉시 게시)</p>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={saving}
              onClick={() => applyPreset(preset)}
              className="min-h-9 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1 text-xs font-medium text-[var(--foreground)] transition-colors hover:border-[var(--color-primary)]/40 hover:bg-blue-50/60 disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void save("PUT"); }}>
        <label className="block space-y-1 text-sm">
          <span className="block font-medium">공지 문구</span>
          <textarea value={message} onChange={(event) => setMessage(event.target.value)} required maxLength={240}
            disabled={saving} className="block min-h-20 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] p-2" />
        </label>
        <fieldset className="min-w-0 space-y-1 text-sm">
          <legend className="font-medium">종료 시각 (한국 시간)</legend>
          <div className="grid grid-cols-[minmax(0,6fr)_minmax(0,5fr)] gap-2">
            <EmergencyNoticeDatePicker date={expirationDate} disabled={saving} onChange={setExpirationDate} />
            <input type="time" aria-label="종료 시간" value={expirationTime} onChange={(event) => setExpirationTime(event.target.value)}
              required disabled={saving} className="block min-h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--background)] p-2" />
          </div>
        </fieldset>
        <fieldset className="min-w-0 space-y-1.5 text-sm">
          <legend className="font-medium">공개 진료 상태 연동</legend>
          <div className="grid gap-1.5">
            {STATUS_OVERRIDE_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                  statusOverride === option.value
                    ? "border-[var(--color-primary)] bg-blue-50/50 text-[var(--foreground)]"
                    : "border-[var(--border)] bg-[var(--background)] text-[var(--muted)]"
                }`}
              >
                <input
                  type="radio"
                  name="emergency-status-override"
                  value={option.value}
                  checked={statusOverride === option.value}
                  disabled={saving}
                  onChange={() => setStatusOverride(option.value)}
                  className="h-4 w-4 accent-[var(--color-primary)]"
                />
                <span className="font-medium text-[var(--foreground)]">{option.label}</span>
                <span className="text-[var(--muted)]">· {option.description}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {candidate && <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-medium">미리보기</p>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{candidate}</p>
        </div>}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <AdminActionButton type="submit" tone="primary" disabled={saving || loading || !!error || !candidate || !expiresAt}>즉시 게시</AdminActionButton>
          <AdminActionButton type="button" tone="dark" disabled={saving || loading || !active} onClick={() => void save("DELETE")}>지금 내리기</AdminActionButton>
          {active && <AdminActionButton type="button" tone="dark" disabled={saving} className="col-span-2 sm:col-span-1" onClick={() => {
            setMessage(active.message);
            const localExpiration = new Date(Date.parse(active.expiresAt) + KST_OFFSET_MS).toISOString();
            setExpirationDate(localExpiration.slice(0, 10));
            setExpirationTime(localExpiration.slice(11, 16));
            setStatusOverride(active.statusOverride ?? "none");
          }}>게시 문구 불러오기</AdminActionButton>}
        </div>
      </form>
      {feedback && <AdminNotice tone={feedback.error ? "warning" : "success"}>{feedback.message}</AdminNotice>}
    </AdminSurface>
  );
}
