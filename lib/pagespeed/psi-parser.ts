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

export interface PSIResult {
  strategy: PSIStrategy;
  fetchedAt: string;
  url: string;
  categories: PSICategory[];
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
  details?: {
    overallSavingsMs?: number | null;
    overallSavingsBytes?: number | null;
    items?: LighthouseAuditItemRaw[];
  };
}

export interface LighthouseApiResponse {
  lighthouseResult?: {
    categories?: Record<string, LighthouseCategoryRaw | undefined>;
    audits?: Record<string, LighthouseAuditRaw | undefined>;
  };
}

export function parsePSIResponse(
  json: LighthouseApiResponse,
  target: { strategy: PSIStrategy; url: string },
): PSIResult {
  const lighthouse = json.lighthouseResult;

  const categories: PSICategory[] = PSI_CATEGORIES.map((catId) => {
    const cat = lighthouse?.categories?.[catId];
    return {
      id: catId,
      title: cat?.title ?? catId,
      score: cat?.score != null ? Math.round(cat.score * 100) : null,
    };
  });

  const rawAudits = Object.values(lighthouse?.audits ?? {}).filter(
    (audit): audit is LighthouseAuditRaw =>
      Boolean(audit && audit.scoreDisplayMode === "numeric" && audit.score != null && audit.score < 1),
  );

  const audits: PSIAudit[] = rawAudits
    .sort((a, b) => (a.score ?? 0) - (b.score ?? 0))
    .slice(0, 10)
    .map((audit) => {
      const desc = audit.description
        ?.replace(/\s*\[.*?\]\(https?:\/\/[^)]+\)\.?/g, "")
        .trim();

      const items: PSIAuditItem[] = (audit.details?.items ?? [])
        .filter((item): item is LighthouseAuditItemRaw & { url: string } => Boolean(item.url))
        .slice(0, 5)
        .map((item) => ({
          url: item.url,
          ...(item.wastedMs != null && { wastedMs: Math.round(item.wastedMs) }),
          ...(item.wastedBytes != null && { wastedBytes: item.wastedBytes }),
          ...(item.totalBytes != null && { totalBytes: item.totalBytes }),
        }));

      return {
        id: audit.id ?? "",
        title: audit.title ?? "",
        score: audit.score != null ? Math.round(audit.score * 100) : null,
        displayValue: audit.displayValue,
        ...(desc && { description: desc }),
        ...(audit.details?.overallSavingsMs != null && {
          savingsMs: Math.round(audit.details.overallSavingsMs),
        }),
        ...(audit.details?.overallSavingsBytes != null && {
          savingsBytes: audit.details.overallSavingsBytes,
        }),
        ...(items.length > 0 && { items }),
      };
    });

  return {
    strategy: target.strategy,
    fetchedAt: new Date().toISOString(),
    url: target.url,
    categories,
    audits,
  };
}
