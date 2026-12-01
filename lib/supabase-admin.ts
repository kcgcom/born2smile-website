// =============================================================
// Supabase Admin 클라이언트 (서버 전용)
// service_role key → RLS 우회
// API Routes, Server Components에서만 사용
// =============================================================

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_FETCH_TIMEOUT_MS = 10_000;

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
    return await fetchImpl(input, { ...init, signal });
  } catch (error) {
    if (timeoutSignal.aborted && !init?.signal?.aborted) {
      return new Response(
        JSON.stringify({ code: "TIMEOUT", message: "Request timed out" }),
        {
          status: 504,
          statusText: "Gateway Timeout",
          headers: { "Content-Type": "application/json" },
        },
      );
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
