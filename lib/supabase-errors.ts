export interface SupabaseErrorLike {
  code?: string | null;
  name?: string | null;
}

/**
 * PostgreSQL (42P01) 및 PostgREST 스키마 캐시 (PGRST205) 기준
 * 테이블/뷰 미존재 오류 여부를 반환한다.
 */
export function isMissingTableError(error: SupabaseErrorLike | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

/** PostgREST RPC 함수 미존재 오류 (PGRST202) 여부를 반환한다. */
export function isMissingRpcError(error: SupabaseErrorLike | null | undefined): boolean {
  return error?.code === "PGRST202";
}

/** PostgREST `.single()` 결과 0건 오류 (PGRST116) 여부를 반환한다. */
export function isNoRowsError(error: SupabaseErrorLike | null | undefined): boolean {
  return error?.code === "PGRST116";
}

/** Supabase 요청 타임아웃 오류(code: TIMEOUT 또는 TimeoutError) 여부를 반환한다. */
export function isSupabaseTimeoutError(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== "object" || depth > 3) return false;
  const candidate = error as SupabaseErrorLike & { cause?: unknown };
  if (candidate.code === "TIMEOUT" || candidate.name === "TimeoutError") {
    return true;
  }
  return candidate.cause !== undefined && isSupabaseTimeoutError(candidate.cause, depth + 1);
}
