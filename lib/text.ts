/**
 * Unicode NFKC 정규화 후 소문자 변환 및 모든 공백 제거.
 * 키워드·주제·문구 비교의 단일 정규화 기준.
 */
export function normalizeCompactText(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}
