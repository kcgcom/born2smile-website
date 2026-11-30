const KOREAN_SUFFIXES = [
  "으로", "에서", "까지", "부터", "에게", "처럼", "보다",
  "하고", "하며", "하면", "한다", "되는", "대한", "위한",
  "과", "와", "은", "는", "이", "가", "을", "를", "에", "의", "도", "만", "중", "후", "전",
] as const;

export const BASE_COVERAGE_STOP_WORDS = [
  "치과", "치료", "관련", "대한", "위한", "방법", "내용", "설명", "설명한다",
  "필요", "경우", "기준", "정보", "환자", "일반", "주요", "확인",
] as const;

export function normalizeCompactText(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

export function tokenizeKoreanText(value: string, stopWords: ReadonlySet<string>): string[] {
  const stripSuffix = (token: string) => {
    const suffix = KOREAN_SUFFIXES.find(
      (candidate) => token.length > candidate.length + 1 && token.endsWith(candidate),
    );
    return suffix ? token.slice(0, -suffix.length) : token;
  };
  return [
    ...new Set(
      (value.normalize("NFKC").toLowerCase().match(/[가-힣a-z0-9]+/g) ?? []).map(stripSuffix),
    ),
  ].filter((token) => token.length >= 2 && !stopWords.has(token));
}
