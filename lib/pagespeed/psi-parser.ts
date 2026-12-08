import { PERFORMANCE_AUDIT_PARAM } from "@/lib/performance-audit";

export const PSI_CATEGORIES = ["performance", "accessibility", "seo", "best-practices"] as const;

export type PSIStrategy = "mobile" | "desktop";

export interface PSICategory {
  id: string;
  title: string;
  score: number | null;
}

export interface PSIAuditItem {
  url: string;
  wastedMs?: number;
  wastedBytes?: number;
  totalBytes?: number;
}

export interface PSIAudit {
  id: string;
  title: string;
  score: number | null;
  displayValue?: string;
  description?: string;
  savingsMs?: number;
  savingsBytes?: number;
  items?: PSIAuditItem[];
}

export interface PSIMetric {
  id: "lcp" | "fcp" | "tbt" | "cls";
  label: string;
  displayValue: string;
  score: number | null;
}

export interface PSIResult {
  strategy: PSIStrategy;
  fetchedAt: string;
  url: string;
  categories: PSICategory[];
  metrics?: PSIMetric[];
  audits: PSIAudit[];
}

interface LighthouseCategoryRaw {
  title?: string;
  score?: number | null;
}

interface LighthouseAuditItemRaw {
  url?: string;
  wastedMs?: number | null;
  wastedBytes?: number | null;
  totalBytes?: number | null;
}

interface LighthouseAuditRaw {
  id?: string;
  title?: string;
  score?: number | null;
  scoreDisplayMode?: string;
  displayValue?: string;
  description?: string;
  metricSavings?: {
    LCP?: number | null;
    FCP?: number | null;
    TBT?: number | null;
    CLS?: number | null;
  };
  details?: {
    overallSavingsMs?: number | null;
    overallSavingsBytes?: number | null;
    items?: LighthouseAuditItemRaw[];
  };
}

const LAB_METRICS: ReadonlyArray<{ auditId: string; id: PSIMetric["id"]; label: string }> = [
  { auditId: "largest-contentful-paint", id: "lcp", label: "LCP" },
  { auditId: "first-contentful-paint", id: "fcp", label: "FCP" },
  { auditId: "total-blocking-time", id: "tbt", label: "TBT" },
  { auditId: "cumulative-layout-shift", id: "cls", label: "CLS" },
];

const LAB_METRIC_AUDIT_IDS = new Set([
  "largest-contentful-paint",
  "first-contentful-paint",
  "total-blocking-time",
  "cumulative-layout-shift",
  "speed-index",
  "interactive",
]);

function extractSavingsMs(audit: LighthouseAuditRaw): number | undefined {
  const overall = audit.details?.overallSavingsMs;
  if (typeof overall === "number" && Number.isFinite(overall) && overall > 0) {
    return Math.round(overall);
  }
  const msCandidates = [
    audit.metricSavings?.LCP,
    audit.metricSavings?.FCP,
    audit.metricSavings?.TBT,
  ].filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
  if (msCandidates.length > 0) {
    return Math.round(Math.max(...msCandidates));
  }
  return undefined;
}

function extractSavingsBytes(audit: LighthouseAuditRaw): number | undefined {
  const overall = audit.details?.overallSavingsBytes;
  if (typeof overall === "number" && Number.isFinite(overall) && overall > 0) {
    return overall;
  }
  return undefined;
}

function cleanAuditDescription(raw?: string): string | undefined {
  if (!raw) return undefined;
  const stripped = raw
    .replace(/\s*[^.?!\n]*\[(?:자세히\s*알아보(?:기|세요)|Learn\s+more[^\]]*)\]\(https?:\/\/[^)]+\)[^.?!\n]*\.?/gi, "")
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (stripped) return stripped;
  const fallback = raw
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
  return fallback || undefined;
}

export interface LighthouseApiResponse {
  lighthouseResult?: {
    requestedUrl?: string;
    finalUrl?: string;
    finalDisplayedUrl?: string;
    mainDocumentUrl?: string;
    runtimeError?: unknown;
    configSettings?: {
      formFactor?: string;
      emulatedFormFactor?: string;
    };
    categories?: Record<string, LighthouseCategoryRaw | undefined>;
    audits?: Record<string, LighthouseAuditRaw | undefined>;
  };
}

function normalizeComparableUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const params = Array.from(parsed.searchParams.entries());
    if (params.length > 0) {
      if (params.length !== 1 || params[0][0] !== PERFORMANCE_AUDIT_PARAM || params[0][1] !== "1") {
        return null;
      }
      parsed.search = "";
    }
    parsed.hash = "";
    return parsed.pathname === "/" ? parsed.origin : `${parsed.origin}${parsed.pathname}`;
  } catch {
    return null;
  }
}

function matchesTargetUrl(candidate: string, expectedUrl: string): boolean {
  const normalizedCandidate = normalizeComparableUrl(candidate);
  const normalizedExpected = normalizeComparableUrl(expectedUrl);
  return normalizedCandidate !== null && normalizedCandidate === normalizedExpected;
}

export function parsePSIResponse(
  json: LighthouseApiResponse,
  target: { strategy: PSIStrategy; url: string },
): PSIResult | null {
  const lighthouse = json.lighthouseResult;
  if (!lighthouse || lighthouse.runtimeError) return null;

  const observedUrls = [
    lighthouse.requestedUrl,
    lighthouse.finalUrl,
    lighthouse.finalDisplayedUrl,
    lighthouse.mainDocumentUrl,
  ].filter((value): value is string => value !== undefined);
  if (observedUrls.some((value) => !matchesTargetUrl(value, target.url))) {
    return null;
  }

  const config = lighthouse.configSettings;
  if (
    [config?.formFactor, config?.emulatedFormFactor].some(
      (device) => device !== undefined && device !== target.strategy,
    )
  ) {
    return null;
  }

  const performanceScore = lighthouse.categories?.performance?.score;
  if (
    typeof performanceScore !== "number"
    || !Number.isFinite(performanceScore)
    || performanceScore < 0
    || performanceScore > 1
  ) {
    return null;
  }

  const categories: PSICategory[] = PSI_CATEGORIES.map((catId) => {
    const cat = lighthouse?.categories?.[catId];
    return {
      id: catId,
      title: cat?.title ?? catId,
      score: cat?.score != null ? Math.round(cat.score * 100) : null,
    };
  });

  const metrics: PSIMetric[] = LAB_METRICS.flatMap(({ auditId, id, label }) => {
    const raw = lighthouse.audits?.[auditId];
    if (!raw?.displayValue) return [];
    return [{
      id,
      label,
      displayValue: raw.displayValue,
      score: raw.score != null ? Math.round(raw.score * 100) : null,
    }];
  });

  const rawAudits = Object.entries(lighthouse?.audits ?? [])
    .map(([key, audit]) => (audit ? { ...audit, id: audit.id || key } : undefined))
    .filter(
      (audit): audit is LighthouseAuditRaw & { id: string } =>
        Boolean(
          audit
          && !LAB_METRIC_AUDIT_IDS.has(audit.id)
          && (audit.scoreDisplayMode === "numeric" || audit.scoreDisplayMode === "metricSavings")
          && audit.score != null
          && audit.score < 1,
        ),
    );

  const audits: PSIAudit[] = rawAudits
    .map((audit) => {
      const desc = cleanAuditDescription(audit.description);
      const savingsMs = extractSavingsMs(audit);
      const savingsBytes = extractSavingsBytes(audit);

      const items: PSIAuditItem[] = (audit.details?.items ?? [])
        .filter((item): item is LighthouseAuditItemRaw & { url: string } => Boolean(item.url))
        .sort((a, b) =>
          (b.wastedMs ?? 0) - (a.wastedMs ?? 0)
          || (b.wastedBytes ?? 0) - (a.wastedBytes ?? 0)
          || (b.totalBytes ?? 0) - (a.totalBytes ?? 0),
        )
        .slice(0, 5)
        .map((item) => ({
          url: item.url,
          ...(item.wastedMs != null && { wastedMs: Math.round(item.wastedMs) }),
          ...(item.wastedBytes != null && { wastedBytes: item.wastedBytes }),
          ...(item.totalBytes != null && { totalBytes: item.totalBytes }),
        }));

      return {
        id: audit.id,
        title: audit.title ?? "",
        score: audit.score != null ? Math.round(audit.score * 100) : null,
        displayValue: audit.displayValue,
        ...(desc && { description: desc }),
        ...(savingsMs != null && { savingsMs }),
        ...(savingsBytes != null && { savingsBytes }),
        ...(items.length > 0 && { items }),
      };
    })
    .sort((a, b) =>
      (b.savingsMs ?? 0) - (a.savingsMs ?? 0)
      || (b.savingsBytes ?? 0) - (a.savingsBytes ?? 0)
      || (a.score ?? 100) - (b.score ?? 100)
      || a.id.localeCompare(b.id),
    )
    .slice(0, 10);

  return {
    strategy: target.strategy,
    fetchedAt: new Date().toISOString(),
    url: target.url,
    categories,
    ...(metrics.length > 0 && { metrics }),
    audits,
  };
}
