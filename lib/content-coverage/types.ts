export const EVIDENCE_SCHEMA_VERSION = "evidence-v1" as const;

export type ContentSurface = "blog" | "treatment-page" | "faq" | "about" | "contact" | "home";
export type EvidenceRole = "primary" | "supporting" | "promotional" | "navigation";
export type EvidenceUnitKind = "summary" | "section" | "paragraph" | "list" | "table" | "faq" | "process-step" | "highlight" | "profile" | "logistics";
export type PlacementRegion = "main" | "summary" | "faq-section" | "sidebar" | "footer" | "cta";

export type ContentSourceType = "blog-post" | "treatment" | "static-page" | "site-config";

export type EvidenceFragment =
  | { source: "blog-block"; blockStart: number; blockEnd: number }
  | { source: "treatment-field"; treatmentId: string; fieldPath: string }
  | { source: "static-page-section"; pageId: string; sectionId: string }
  | { source: "site-config-field"; fieldPath: string };

export interface ContentPlacement {
  surface: ContentSurface;
  region: PlacementRegion;
  path: string;
  anchor?: string;
  visible: boolean;
  indexable: boolean;
}

export interface EvidenceUnit {
  id: string;
  documentId: string;
  kind: EvidenceUnitKind;
  role: EvidenceRole;
  headingPath: string[];
  text: string;
  fragments: EvidenceFragment[];
  placements: ContentPlacement[];
  references: Array<{ url: string; label: string; publisher?: string; accessedAt?: string }>;
  order: number;
  contentHash: string;
}

export interface ContentDocument {
  id: string;
  sourceType: ContentSourceType;
  title: string;
  description?: string;
  category?: string;
  tags: string[];
  status: "published" | "draft" | "archived";
  language: "ko";
  publishedAt?: string;
  modifiedAt?: string;
  reviewedAt?: string;
  reviewStatus: "reviewed" | "unreviewed" | "review-expired" | "not-required";
  revision: string;
  units: EvidenceUnit[];
}

export interface EvidenceSnapshot {
  schemaVersion: typeof EVIDENCE_SCHEMA_VERSION;
  generatedAt: string;
  documents: ContentDocument[];
  stats: {
    documentCount: number;
    evidenceUnitCount: number;
    duplicatePlacementCount: number;
  };
}
