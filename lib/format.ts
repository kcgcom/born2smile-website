/**
 * 날짜 문자열(YYYY-MM-DD)을 한국식 표기(YYYY.MM.DD)로 변환
 */
export function formatDate(dateStr: string): string {
  const [year, month, day] = dateStr.split("-");
  return `${year}.${month}.${day}`;
}

/**
 * 초 단위 길이를 m:ss 형식으로 변환
 */
export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
