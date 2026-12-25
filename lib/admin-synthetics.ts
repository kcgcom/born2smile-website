export type SyntheticsSlotStatus = "up" | "down" | "degraded" | "unknown";

export interface SyntheticsTimelineSlot {
  timestamp: string;
  status: SyntheticsSlotStatus;
}

export interface SyntheticsFailureSummary {
  probe: string;
  startedAt: string;
  errorMessage: string | null;
}

export interface SyntheticsCheckSummary {
  id: number;
  name: string;
  target: string;
  checkType: string;
  enabled: boolean;
  frequencyMs: number;
  probes: string[];
  statusKnown: boolean;
  hasFailures: boolean;
  lastCheckedAt: string | null;
  avgLatencyMs: number | null;
  uptime24hPct: number | null;
  timeline24h: SyntheticsTimelineSlot[];
  href: string;
  latestFailure: SyntheticsFailureSummary | null;
}

export type SyntheticsStatusData =
  | { configured: false }
  | { configured: true; metricsAvailable: boolean; checks: SyntheticsCheckSummary[]; fetchedAt: string };

const PROBE_LABELS: Record<string, string> = {
  Seoul: "서울 (Seoul)",
  Tokyo: "도쿄 (Tokyo)",
  Calgary: "캘거리 (Calgary)",
  Singapore: "싱가포르 (Singapore)",
  Sydney: "시드니 (Sydney)",
};

export function formatSyntheticsProbe(probe: string): string {
  return PROBE_LABELS[probe] ?? probe;
}

export function formatSyntheticsFrequency(frequencyMs: number): string {
  if (!Number.isFinite(frequencyMs) || frequencyMs <= 0) return "주기 미상";
  const minutes = Math.round(frequencyMs / 60_000);
  if (minutes <= 0) return "1분 미만";
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60}시간마다`;
  return `${minutes}분마다`;
}

export function inferSyntheticsCheckType(settings: unknown): string {
  if (!settings || typeof settings !== "object") return "UNKNOWN";
  const record = settings as Record<string, unknown>;
  if (record.browser) return "BROWSER";
  if (record.scripted) return "SCRIPTED";
  if (record.multihttp) return "MULTI_STEP";
  if (record.http) return "HTTP";
  if (record.ping) return "PING";
  if (record.dns) return "DNS";
  if (record.tcp) return "TCP";
  if (record.traceroute) return "TRACEROUTE";
  return "UNKNOWN";
}

export function buildGrafanaCheckHref(grafanaUrl: string, checkId: number): string {
  const base = grafanaUrl.replace(/\/+$/, "");
  return `${base}/a/grafana-synthetic-monitoring-app/checks/${checkId}`;
}

export function formatSyntheticsUptimePct(pct: number | null): string | null {
  if (pct === null || !Number.isFinite(pct)) return null;
  const rounded = Math.round(pct * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

export function truncateSyntheticsError(text: string, maxLength = 240): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1)}…`;
}
