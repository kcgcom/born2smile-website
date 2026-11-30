import { createHash, timingSafeEqual } from "node:crypto";

/**
 * 두 문자열을 SHA-256 다이제스트로 정규화한 뒤 상수 시간으로 비교합니다.
 * 길이 차이로 인한 타이밍 누출을 방지합니다.
 */
export function timingSafeStringEqual(actual: string, expected: string): boolean {
  const actualDigest = createHash("sha256").update(actual).digest();
  const expectedDigest = createHash("sha256").update(expected).digest();
  return timingSafeEqual(actualDigest, expectedDigest);
}

/**
 * Authorization 헤더에서 `Bearer <token>` 형식의 토큰을 엄격히 추출합니다.
 */
export function extractBearerToken(authorization: string | null): string | undefined {
  if (!authorization) return undefined;
  const match = /^Bearer\s+(\S+)$/i.exec(authorization.trim());
  return match?.[1];
}
