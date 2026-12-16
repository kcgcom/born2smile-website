// =============================================================
// Supabase Admin 클라이언트 (서버 전용)
// service_role key → RLS 우회
// API Routes, Server Components에서만 사용
// =============================================================

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_FETCH_TIMEOUT_MS = 10_000;
const IDEMPOTENT_READ_METHODS = new Set(["GET", "HEAD"]);
const DEFAULT_RETRY_DELAY_MS = 250;

function isTimeoutReason(value: unknown): boolean {
  return typeof value === "object" && value !== null && "name" in value && value.name === "TimeoutError";
}

function getRequestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  const rawMethod = init?.method ?? (input instanceof Request ? input.method : undefined) ?? "GET";
  return rawMethod.toUpperCase();
}

function waitForRetry(delayMs: number, callerSignal?: AbortSignal): Promise<void> {
  if (delayMs <= 0) return Promise.resolve();
  if (callerSignal?.aborted) {
    return Promise.reject(callerSignal.reason ?? new DOMException("The operation was aborted.", "AbortError"));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      callerSignal?.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);

    function onAbort() {
      clearTimeout(timer);
      reject(callerSignal?.reason ?? new DOMException("The operation was aborted.", "AbortError"));
    }

    callerSignal?.addEventListener("abort", onAbort, { once: true });
  });
}

function createTimeoutResponse(): Response {
  return new Response(
    JSON.stringify({ code: "TIMEOUT", message: "Request timed out" }),
    {
      status: 504,
      statusText: "Gateway Timeout",
      headers: { "Content-Type": "application/json" },
    },
  );
}

export async function fetchSupabaseWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = SUPABASE_FETCH_TIMEOUT_MS,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const method = getRequestMethod(input, init);
  const canRetry = IDEMPOTENT_READ_METHODS.has(method);
  const maxAttempts = canRetry ? 2 : 1;
  const retryDelayMs = canRetry
    ? Math.min(DEFAULT_RETRY_DELAY_MS, Math.max(0, Math.floor(timeoutMs / 10)))
    : 0;
  // 전체 시도 + 백오프가 timeoutMs(Vercel 함수 제한 내) 안에 완료되도록 시도당 타임아웃을 분할한다.
  const attemptTimeoutMs = canRetry
    ? Math.max(1, Math.floor((timeoutMs - retryDelayMs) / maxAttempts))
    : timeoutMs;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const timeoutSignal = AbortSignal.timeout(attemptTimeoutMs);
    const signal = init?.signal
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;

    try {
      const response = await fetchImpl(input, { ...init, signal });
      if (
        response.body === null
        || response.status === 101
        || response.status === 204
        || response.status === 205
        || response.status === 304
      ) {
        return response;
      }

      const body = await response.arrayBuffer();
      const headers = new Headers(response.headers);
      headers.delete("content-encoding");
      headers.delete("content-length");
      return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    } catch (error) {
      const callerAborted = Boolean(init?.signal?.aborted);
      const timedOutByWrapper = timeoutSignal.aborted && !callerAborted;
      const timedOutByCaller = Boolean(callerAborted && isTimeoutReason(init?.signal?.reason));

      if (timedOutByWrapper && canRetry && attempt < maxAttempts) {
        try {
          await waitForRetry(retryDelayMs, init?.signal ?? undefined);
          continue;
        } catch (retryAbortError) {
          if (isTimeoutReason(init?.signal?.reason)) {
            return createTimeoutResponse();
          }
          throw retryAbortError;
        }
      }

      if (timedOutByWrapper || timedOutByCaller) {
        return createTimeoutResponse();
      }
      throw error;
    }
  }

  return createTimeoutResponse();
}

export const isSupabaseAdminConfigured =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.SUPABASE_SERVICE_ROLE_KEY;

let _admin: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (_admin) return _admin;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase 환경변수 미설정 (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)");
  }

  _admin = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: (input, init) => fetchSupabaseWithTimeout(input, init) },
  });
  return _admin;
}
