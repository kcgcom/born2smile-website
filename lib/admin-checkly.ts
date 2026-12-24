export interface ChecklyFailureSummary {
  runLocation: string;
  startedAt: string;
  responseTime: number | null;
  errorMessage: string | null;
}

export interface ChecklyCheckSummary {
  id: string;
  name: string;
  checkType: string;
  activated: boolean;
  frequency: number;
  locations: string[];
  hasFailures: boolean;
  hasErrors: boolean;
  isDegraded: boolean;
  longestRun: number | null;
  shortestRun: number | null;
  lastCheckedAt: string | null;
  href: string;
  latestFailure: ChecklyFailureSummary | null;
}

export type ChecklyStatusData =
  | { configured: false }
  | { configured: true; checks: ChecklyCheckSummary[]; fetchedAt: string };

const LOCATION_LABELS: Record<string, string> = {
  "ap-northeast-2": "서울 (ap-northeast-2)",
  "ap-northeast-1": "도쿄 (ap-northeast-1)",
  "us-east-1": "버지니아 (us-east-1)",
  "us-west-1": "캘리포니아 (us-west-1)",
  "eu-central-1": "프랑크푸르트 (eu-central-1)",
};

export function formatChecklyLocation(location: string): string {
  return LOCATION_LABELS[location] ?? location;
}

export function formatChecklyFrequency(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "주기 미상";
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60}시간마다`;
  return `${minutes}분마다`;
}

export function buildChecklyMonitorHref(accountId: string, checkId: string): string {
  return `https://app.checklyhq.com/accounts/${encodeURIComponent(accountId)}/checks/${encodeURIComponent(checkId)}`;
}

function truncateError(text: string, maxLength = 240): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1)}…`;
}

function readFirstNonEmptyString(values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return truncateError(value);
    }
  }
  return null;
}

/**
 * Checkly check-result 응답에서 브라우저·멀티스텝·API 실패 사유를 안전하게 추출한다.
 */
export function extractChecklyResultError(rawResult: unknown): string | null {
  if (!rawResult || typeof rawResult !== "object") return null;
  const result = rawResult as Record<string, unknown>;

  const direct = readFirstNonEmptyString([result.error, result.errorMessage, result.scriptError]);
  if (direct) return direct;

  for (const key of ["browserCheckResult", "multiStepCheckResult"] as const) {
    const nested = result[key];
    if (nested && typeof nested === "object") {
      const record = nested as Record<string, unknown>;
      if (Array.isArray(record.errors)) {
        for (const err of record.errors) {
          if (typeof err === "string" && err.trim()) return truncateError(err);
          if (err && typeof err === "object") {
            const msg = readFirstNonEmptyString([
              (err as Record<string, unknown>).message,
              (err as Record<string, unknown>).error,
              (err as Record<string, unknown>).name,
            ]);
            if (msg) return msg;
          }
        }
      }
      const nestedMsg = readFirstNonEmptyString([record.error, record.errorMessage]);
      if (nestedMsg) return nestedMsg;
    }
  }

  const apiResult = result.apiCheckResult;
  if (apiResult && typeof apiResult === "object") {
    const record = apiResult as Record<string, unknown>;
    if (Array.isArray(record.assertions)) {
      for (const assertion of record.assertions) {
        if (!assertion || typeof assertion !== "object") continue;
        const entry = assertion as Record<string, unknown>;
        if (entry.error || entry.passed === false) {
          const msg = readFirstNonEmptyString([entry.error, entry.source]);
          if (msg) return msg;
        }
      }
    }
    const apiMsg = readFirstNonEmptyString([record.error, record.jobLog]);
    if (apiMsg) return apiMsg;
  }

  return null;
}
