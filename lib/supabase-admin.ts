// =============================================================
// Supabase Admin 클라이언트 (서버 전용)
// service_role key → RLS 우회
// API Routes, Server Components에서만 사용
// =============================================================

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_FETCH_TIMEOUT_MS = 10_000;

function isTimeoutReason(value: unknown): boolean {
  return typeof value === "object" && value !== null && "name" in value && value.name === "TimeoutError";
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
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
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
    const timedOutByWrapper = timeoutSignal.aborted && !init?.signal?.aborted;
    const timedOutByCaller = Boolean(init?.signal?.aborted && isTimeoutReason(init.signal.reason));
    if (timedOutByWrapper || timedOutByCaller) {
      return createTimeoutResponse();
    }
    throw error;
  }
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
