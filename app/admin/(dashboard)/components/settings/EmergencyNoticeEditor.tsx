"use client";

import { useRef, useState } from "react";
import type { EmergencyNotice } from "@/lib/emergency-notice";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { useAdminApi, useAdminMutation } from "../useAdminApi";
import { EmergencyNoticeDatePicker } from "./EmergencyNoticeDatePicker";
import { formatDateTimeKST, KST_OFFSET_MS } from "@/lib/date";

const ENDPOINT = "/api/admin/emergency-notice";

export function EmergencyNoticeEditor() {
  const { data, loading, error, refetch, updatedAt } = useAdminApi<{ notice: EmergencyNotice | null }>(ENDPOINT);
  const { mutate, loading: saving } = useAdminMutation<{ notice: EmergencyNotice | null }>();
  const [message, setMessage] = useState("");
  const [expirationDate, setExpirationDate] = useState("");
  const [expirationTime, setExpirationTime] = useState("");
  const [feedback, setFeedback] = useState<{ error: boolean; message: string }>();
  const [result, setResult] = useState<{ notice: EmergencyNotice | null; at: number }>();
  const pending = useRef(false);
  const candidate = message.trim();
  const active = (result && result.at >= (updatedAt ?? 0) ? result : data)?.notice;
  const expiresAt = expirationDate && expirationTime ? `${expirationDate}T${expirationTime}` : "";
  const hasDraft = Boolean(candidate || expirationDate || expirationTime);
  useUnsavedChanges(hasDraft || saving);

  async function save(method: "PUT" | "DELETE") {
    if (pending.current) return;
    const expiration = expiresAt.length === 16 ? expiresAt + ":00+09:00" : expiresAt + "+09:00";
    if (method === "PUT" && (!candidate || !(Date.parse(expiration) > Date.now()))) {
      setFeedback({ error: true, message: "공지 문구와 미래의 종료 시각을 입력해 주세요." });
      return;
    }

    pending.current = true;
    setFeedback(undefined);
    const response = await mutate(ENDPOINT, method, method === "PUT" ? { message: candidate, expiresAt: expiration } : undefined);
    pending.current = false;
    if (response.error) {
      setFeedback({ error: true, message: response.error });
      return;
    }
    if (response.data) setResult({ ...response.data, at: Date.now() });
    setMessage("");
    setExpirationDate("");
    setExpirationTime("");
    setFeedback({ error: false, message: method === "PUT" ? "긴급 공지를 게시했습니다." : "긴급 공지를 내렸습니다." });
  }

  return (
    <AdminSurface tone="white" role="region" aria-labelledby="emergency-notice-heading" className="min-w-0 space-y-4 rounded-2xl p-4 sm:p-6 xl:sticky xl:top-6">
      <h2 id="emergency-notice-heading" className="text-lg font-bold">긴급 공지</h2>
      <p className="break-keep text-sm text-[var(--muted)]">홈페이지와 상담 안내 상단에 표시되며, 종료 시각에 자동으로 내려갑니다.</p>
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
        </div>
      )}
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
          }}>게시 문구 불러오기</AdminActionButton>}
        </div>
      </form>
      {feedback && <AdminNotice tone={feedback.error ? "warning" : "success"}>{feedback.message}</AdminNotice>}
    </AdminSurface>
  );
}
