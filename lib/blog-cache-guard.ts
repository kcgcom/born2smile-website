/**
 * Next.js Data Cache (unstable_cache) 2MB 직렬화 한도 가드.
 *
 * 캐시 항목이 안전 임계치를 넘으면 본문 내용을 로그에 남기지 않고 경고만 기록한 뒤
 * WeakMap에 결과를 보관해 캐시 저장만 우회하고, 이미 조회한 데이터를 그대로 반환한다.
 */

export const DATA_CACHE_SAFE_BYTES = 1_800_000;

const oversizedPayloads = new WeakMap<Error, unknown>();

export class OversizedDataCacheError extends Error {
  readonly label: string;
  readonly bytes: number;
  readonly escapedBytes: number;

  constructor(label: string, payload: unknown, bytes: number, escapedBytes: number) {
    super(`[data-cache] ${label} payload exceeds cache safety threshold`);
    this.name = "OversizedDataCacheError";
    this.label = label;
    this.bytes = bytes;
    this.escapedBytes = escapedBytes;
    // Keep payload off the error object so framework logs never print post bodies.
    oversizedPayloads.set(this, payload);
  }
}

export function measureDataCacheBytes(value: unknown): {
  bytes: number;
  escapedBytes: number;
} {
  const serialized = JSON.stringify(value) ?? "";
  const bytes = Buffer.byteLength(serialized, "utf8");
  const escapedBytes = Buffer.byteLength(JSON.stringify(serialized), "utf8");
  return { bytes, escapedBytes };
}

export function assertDataCacheSize<T>(
  label: string,
  payload: T,
  maxEscapedBytes = DATA_CACHE_SAFE_BYTES,
): T {
  const { bytes, escapedBytes } = measureDataCacheBytes(payload);
  if (escapedBytes >= maxEscapedBytes) {
    console.warn(`[data-cache] cache bypass: payload near Next.js Data Cache limit`, {
      label,
      count: Array.isArray(payload) ? payload.length : undefined,
      bytes,
      escapedBytes,
      maxEscapedBytes,
    });
    throw new OversizedDataCacheError(label, payload, bytes, escapedBytes);
  }
  return payload;
}

export function recoverOversizedDataCache<T>(error: unknown): { hit: true; value: T } | { hit: false } {
  if (!(error instanceof OversizedDataCacheError) || !oversizedPayloads.has(error)) {
    return { hit: false };
  }
  return { hit: true, value: oversizedPayloads.get(error) as T };
}
