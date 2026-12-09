import { createHash } from "node:crypto";
import { z } from "zod/v4";
import {
  CATEGORY_KEYWORDS,
  getBlogCategoryForKeywordTopic,
  getKeywordCategoryLabel,
  KEYWORD_CATEGORY_SLUGS,
  type KeywordCategorySlug,
  type KeywordSubGroup,
} from "../../lib/admin-naver-datalab-keywords";
import { getRelatedTreatmentId } from "../../lib/blog";
import type { BlogPost } from "../../lib/blog/types";
import { applyConceptReviewBaseline, type ConceptReviewBaseline, type ConceptReviewSeed } from "../../lib/content-coverage/concept-review";
import {
  assessConceptSatisfaction,
  type ConceptSearchResolution,
  type ProvisionalConceptStatus,
} from "../../lib/content-coverage/concept-satisfaction";
import { buildEvidenceSnapshot } from "../../lib/content-coverage/evidence";
import conceptReviewBaselineJson from "../../lib/content-coverage/generated/concept-review-baseline.json";
import conceptReviewSeedJson from "../../lib/content-coverage/generated/concept-review-seed.json";
import conceptSearchResolutionJson from "../../lib/content-coverage/generated/concept-search-resolution.json";
import { COVERAGE_TOPIC_SPECS } from "../../lib/content-coverage/topic-specs";
import type { ContentDocument, CoverageTopicSpec, EvidenceSnapshot, EvidenceUnit } from "../../lib/content-coverage/types";
import { taskProposalSchema } from "../../lib/content-tasks";
import { getTodayKST } from "../../lib/date";
import { TREATMENT_DETAILS } from "../../lib/treatments";

export const COVERAGE_AUDIT_VERSION = "lightweight-coverage-audit-v1" as const;
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

const MAX_UNIT_CHARS = 1_200;
const MAX_DOC_CHARS = 12_000;
const MAX_CROSS_CATEGORY_HITS = 28;
const PROPOSAL_TARGET_REGEX = /^\/(?:treatments\/[a-z-]+|blog\/[a-z-]+\/[a-z0-9-]+|faq)$/;

export type NonGapFlag = "product-led" | "brand-led" | "local-navigation" | "service-scope-review";

export interface TopicDemandSignal {
  topicKey: string;
  monthlyVolume: number | null;
  searchIntent?: string;
}

export interface BundleUnitExcerpt {
  unitId: string;
  documentId: string;
  path: string;
  title: string;
  headingPath: string;
  kind: EvidenceUnit["kind"];
  text: string;
}

export interface BundleDocument {
  documentId: string;
  path: string;
  title: string;
  sourceType: ContentDocument["sourceType"];
  category: string | null;
  tags: string[];
  modifiedAt: string;
  units: Array<{
    unitId: string;
    headingPath: string;
    kind: EvidenceUnit["kind"];
    text: string;
  }>;
}

export interface SiteIndexEntry {
  documentId: string;
  path: string;
  title: string;
  category: string | null;
  sourceType: ContentDocument["sourceType"];
}

export interface CategorySubGroupInput {
  topicKey: `${KeywordCategorySlug}:${string}`;
  name: string;
  keywords: string[];
  searchIntent: KeywordSubGroup["searchIntent"];
  topicAngles: string[];
  monthlyVolume: number | null;
  nonGapFlags: NonGapFlag[];
}

export interface CategoryAuditBundle {
  schemaVersion: typeof COVERAGE_AUDIT_VERSION;
  generatedAt: string;
  asOfDateKst: string;
  category: KeywordCategorySlug;
  categoryLabel: string;
  mappedBlogCategory: string;
  defaultTargetPath: string;
  subGroups: CategorySubGroupInput[];
  directDocuments: BundleDocument[];
  crossCategoryHits: BundleUnitExcerpt[];
  siteIndex: SiteIndexEntry[];
  stats: {
    totalPublishedDocuments: number;
    directDocumentCount: number;
    directUnitCount: number;
    crossCategoryHitCount: number;
    approxChars: number;
  };
}

export const evidenceCitationSchema = z.object({
  documentId: z.string().trim().min(1),
  path: z.string().trim().min(1),
  heading: z.string().trim().min(1).max(200),
  excerpt: z.string().trim().min(1).max(400),
  strength: z.enum(["direct", "supporting"]),
});

export const subGroupAuditResultSchema = z.object({
  subGroup: z.string().trim().min(1),
  status: z.enum(["covered", "partial", "missing", "not-applicable"]),
  confidence: z.enum(["high", "medium", "low"]),
  needsClinicalReview: z.boolean(),
  summary: z.string().trim().min(5).max(600),
  evidenceCitations: z.array(evidenceCitationSchema).max(6),
  missingQuestions: z.array(z.string().trim().min(3).max(240)).max(5),
  recommendedAction: z.enum([
    "update-treatment-page",
    "add-faq",
    "update-blog",
    "create-blog",
    "no-action",
  ]),
  recommendedTargetPath: z.string().trim().min(1).max(240),
  rationale: z.string().trim().min(5).max(800),
});

export const categoryAuditResponseSchema = z.object({
  category: z.string().trim().min(1),
  items: z.array(subGroupAuditResultSchema).min(1),
});

export type EvidenceCitation = z.infer<typeof evidenceCitationSchema>;
export type SubGroupAuditResult = z.infer<typeof subGroupAuditResultSchema> & {
  topicKey: `${KeywordCategorySlug}:${string}`;
  category: KeywordCategorySlug;
  categoryLabel: string;
  searchIntent: KeywordSubGroup["searchIntent"];
  monthlyVolume: number | null;
  nonGapFlags: NonGapFlag[];
  warnings: string[];
};

export interface CategoryAuditReport {
  category: KeywordCategorySlug;
  categoryLabel: string;
  defaultTargetPath: string;
  directDocumentCount: number;
  crossCategoryHitCount: number;
  items: SubGroupAuditResult[];
  warnings: string[];
}

export interface FullCoverageAuditReport {
  schemaVersion: typeof COVERAGE_AUDIT_VERSION;
  generatedAt: string;
  asOfDateKst: string;
  model: string;
  demandStatus: "ready" | "skipped" | "unavailable";
  categories: CategoryAuditReport[];
  summary: {
    categoryCount: number;
    subGroupCount: number;
    covered: number;
    partial: number;
    missing: number;
    notApplicable: number;
    needsClinicalReview: number;
    actionableCount: number;
  };
}

export const benchmarkConceptJudgmentSchema = z.object({
  conceptId: z.string().trim().min(1),
  status: z.enum(["covered", "partial", "missing"]),
  confidence: z.enum(["high", "medium", "low"]),
  summary: z.string().trim().min(5).max(500),
  evidenceCitations: z.array(evidenceCitationSchema).max(5),
  reasoning: z.string().trim().min(5).max(600),
});

export const benchmarkTopicResponseSchema = z.object({
  topicSpecId: z.string().trim().min(1),
  concepts: z.array(benchmarkConceptJudgmentSchema).min(1),
});

export interface BenchmarkConceptComparison {
  topicSpecId: string;
  topicLabel: string;
  conceptId: string;
  conceptLabel: string;
  baselineStatus: ProvisionalConceptStatus;
  predictedStatus: "covered" | "partial" | "missing";
  exactMatch: boolean;
  overestimated: boolean;
  underestimated: boolean;
  confidence: "high" | "medium" | "low";
  citationCount: number;
  warnings: string[];
  summary: string;
  reasoning: string;
}

export interface BenchmarkReport {
  schemaVersion: "lightweight-coverage-benchmark-v1";
  generatedAt: string;
  model: string;
  totalConcepts: number;
  exactMatches: number;
  exactMatchRate: number;
  baselineMissingCount: number;
  missingDetectedCount: number;
  missingRecallRate: number;
  overestimatedCount: number;
  underestimatedCount: number;
  comparisons: BenchmarkConceptComparison[];
}

export type TaskProposalPayload = z.infer<typeof taskProposalSchema>;

function truncate(text: string, maxChars: number): string {
  const cleaned = text.replace(/\r\n/g, "\n").trim();
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars - 1).trimEnd()}…`;
}

function normalizeForMatch(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function compactForMatch(value: string): string {
  return value.toLowerCase().replace(/[\s/·,()\-_]+/g, "");
}

function primaryPathOf(doc: ContentDocument): string {
  const firstUnitPath = doc.units[0]?.placements[0]?.path;
  if (firstUnitPath) return firstUnitPath;
  if (doc.id.startsWith("treatment:")) return `/treatments/${doc.id.slice("treatment:".length)}`;
  if (doc.id.startsWith("blog:") && doc.category) return `/blog/${doc.category}/${doc.id.slice("blog:".length)}`;
  return "/faq";
}

export function getNonGapFlags(category: KeywordCategorySlug, subGroup: string): NonGapFlag[] {
  const key = `${category}:${subGroup}`;
  const flags: NonGapFlag[] = [];
  if (key === "prevention:구강관리제품") flags.push("product-led");
  if (key === "dental-choice:브랜드검색" || key === "implant:종류/브랜드") flags.push("brand-led");
  if (key === "dental-choice:김포지역") flags.push("local-navigation");
  if (key === "prosthetics:치아미백") flags.push("service-scope-review");
  return flags;
}

export function getDefaultTargetPath(category: KeywordCategorySlug): string {
  if (category === "dental-choice" || category === "general-care" || category === "health-tips") {
    return "/faq";
  }
  const treatmentId = getRelatedTreatmentId(category);
  return treatmentId ? `/treatments/${treatmentId}` : "/faq";
}

export type AuditPostInput = BlogPost & { published?: boolean };

export function filterPublicPosts(posts: readonly AuditPostInput[], asOfDateKst = getTodayKST()): BlogPost[] {
  return posts.filter((post) => post.published !== false && post.date <= asOfDateKst);
}

export function createSiteEvidenceSnapshot(
  posts: readonly AuditPostInput[],
  generatedAt = new Date().toISOString(),
  asOfDateKst = getTodayKST(),
): EvidenceSnapshot {
  const publicPosts = filterPublicPosts(posts, asOfDateKst);
  return buildEvidenceSnapshot(publicPosts, TREATMENT_DETAILS, generatedAt);
}

function serializeDocument(doc: ContentDocument, onlyFaq = false): BundleDocument | null {
  const path = primaryPathOf(doc);
  const selectedUnits = doc.units.filter((unit) => {
    if (unit.role === "navigation") return false;
    if (onlyFaq) return unit.kind === "faq";
    return true;
  });
  if (selectedUnits.length === 0) return null;

  let usedChars = 0;
  const units: BundleDocument["units"] = [];
  for (const unit of selectedUnits) {
    if (usedChars >= MAX_DOC_CHARS) break;
    const remaining = MAX_DOC_CHARS - usedChars;
    const text = truncate(unit.text, Math.min(MAX_UNIT_CHARS, remaining));
    if (!text) continue;
    usedChars += text.length;
    units.push({
      unitId: unit.id,
      headingPath: unit.headingPath.join(" > "),
      kind: unit.kind,
      text,
    });
  }
  if (units.length === 0) return null;

  return {
    documentId: doc.id,
    path,
    title: doc.title,
    sourceType: doc.sourceType,
    category: doc.category ?? null,
    tags: doc.tags,
    modifiedAt: doc.modifiedAt ?? "",
    units,
  };
}

function collectCrossCategoryHits(
  snapshot: EvidenceSnapshot,
  excludedDocIds: Set<string>,
  phrases: string[],
  limit = MAX_CROSS_CATEGORY_HITS,
): BundleUnitExcerpt[] {
  const normalizedPhrases = [...new Set(
    phrases
      .flatMap((phrase) => [phrase, ...phrase.split(/[/·,]/g)])
      .map((part) => part.trim())
      .filter((part) => part.length >= 2),
  )];
  if (normalizedPhrases.length === 0) return [];

  const compactPhrases = normalizedPhrases.map((phrase) => ({
    raw: normalizeForMatch(phrase),
    compact: compactForMatch(phrase),
  })).filter((entry) => entry.compact.length >= 2);

  const scored: Array<{ score: number; excerpt: BundleUnitExcerpt }> = [];
  const docHitCount = new Map<string, number>();

  for (const doc of snapshot.documents) {
    if (excludedDocIds.has(doc.id)) continue;
    const docPath = primaryPathOf(doc);
    for (const unit of doc.units) {
      if (unit.role === "navigation") continue;
      const haystack = normalizeForMatch(`${doc.title} ${unit.headingPath.join(" ")} ${unit.text}`);
      const compactHaystack = compactForMatch(haystack);
      let score = 0;
      for (const phrase of compactPhrases) {
        if (haystack.includes(phrase.raw) || compactHaystack.includes(phrase.compact)) {
          score += phrase.compact.length >= 4 ? 3 : 1;
        }
      }
      if (score <= 0) continue;
      if (unit.kind === "summary") score *= 0.6;
      if (unit.kind === "faq") score *= 1.25;
      scored.push({
        score,
        excerpt: {
          unitId: unit.id,
          documentId: doc.id,
          path: docPath,
          title: doc.title,
          headingPath: unit.headingPath.join(" > "),
          kind: unit.kind,
          text: truncate(unit.text, MAX_UNIT_CHARS),
        },
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.excerpt.unitId.localeCompare(b.excerpt.unitId));

  const picked: BundleUnitExcerpt[] = [];
  for (const candidate of scored) {
    const count = docHitCount.get(candidate.excerpt.documentId) ?? 0;
    if (count >= 3) continue;
    docHitCount.set(candidate.excerpt.documentId, count + 1);
    picked.push(candidate.excerpt);
    if (picked.length >= limit) break;
  }
  return picked;
}

export function buildCategoryAuditBundle(
  category: KeywordCategorySlug,
  snapshot: EvidenceSnapshot,
  options?: {
    demandByTopic?: ReadonlyMap<string, TopicDemandSignal>;
    asOfDateKst?: string;
  },
): CategoryAuditBundle {
  const categoryDef = CATEGORY_KEYWORDS.find((entry) => entry.slug === category);
  if (!categoryDef) {
    throw new Error(`알 수 없는 택소노미 카테고리입니다: ${category}`);
  }

  const mappedBlogCategory = getBlogCategoryForKeywordTopic(category, categoryDef.subGroups[0]?.name ?? "");
  const defaultTargetPath = getDefaultTargetPath(category);
  const relatedTreatmentId = category === "dental-choice" || category === "general-care" || category === "health-tips"
    ? null
    : getRelatedTreatmentId(category);

  const directDocuments: BundleDocument[] = [];
  const directDocIds = new Set<string>();

  for (const doc of snapshot.documents) {
    if (doc.sourceType === "treatment") {
      if (relatedTreatmentId && doc.id === `treatment:${relatedTreatmentId}`) {
        const serialized = serializeDocument(doc, false);
        if (serialized) {
          directDocuments.push(serialized);
          directDocIds.add(doc.id);
        }
      } else if (category === "dental-choice" || category === "general-care") {
        const faqOnly = serializeDocument(doc, true);
        if (faqOnly) {
          directDocuments.push(faqOnly);
          // FAQ만 포함했으므로 본문 섹션은 crossCategoryHits에서도 검색될 수 있게 제외하지 않음
        }
      }
      continue;
    }

    if (doc.sourceType === "blog-post" && doc.category === mappedBlogCategory) {
      const serialized = serializeDocument(doc, false);
      if (serialized) {
        directDocuments.push(serialized);
        directDocIds.add(doc.id);
      }
    }
  }

  const phrases = categoryDef.subGroups.flatMap((group) => [group.name, ...group.keywords]);
  const crossCategoryHits = collectCrossCategoryHits(snapshot, directDocIds, phrases);

  const siteIndex: SiteIndexEntry[] = snapshot.documents
    .filter((doc) => !directDocIds.has(doc.id))
    .map((doc) => ({
      documentId: doc.id,
      path: primaryPathOf(doc),
      title: doc.title,
      category: doc.category ?? null,
      sourceType: doc.sourceType,
    }));

  const subGroups: CategorySubGroupInput[] = categoryDef.subGroups.map((group) => {
    const topicKey = `${category}:${group.name}` as const;
    const angles = categoryDef.topicAngles
      .filter((angle) => angle.subGroup === group.name)
      .map((angle) => angle.aspect);
    return {
      topicKey,
      name: group.name,
      keywords: group.keywords,
      searchIntent: group.searchIntent,
      topicAngles: angles,
      monthlyVolume: options?.demandByTopic?.get(topicKey)?.monthlyVolume ?? null,
      nonGapFlags: getNonGapFlags(category, group.name),
    };
  });

  const directUnitCount = directDocuments.reduce((sum, doc) => sum + doc.units.length, 0);
  const approxChars = JSON.stringify({ directDocuments, crossCategoryHits, siteIndex }).length;

  return {
    schemaVersion: COVERAGE_AUDIT_VERSION,
    generatedAt: snapshot.generatedAt,
    asOfDateKst: options?.asOfDateKst ?? getTodayKST(),
    category,
    categoryLabel: getKeywordCategoryLabel(category),
    mappedBlogCategory,
    defaultTargetPath,
    subGroups,
    directDocuments,
    crossCategoryHits,
    siteIndex,
    stats: {
      totalPublishedDocuments: snapshot.documents.length,
      directDocumentCount: directDocuments.length,
      directUnitCount,
      crossCategoryHitCount: crossCategoryHits.length,
      approxChars,
    },
  };
}

export function buildBenchmarkTopicBundle(
  spec: CoverageTopicSpec,
  snapshot: EvidenceSnapshot,
): {
  spec: CoverageTopicSpec;
  directDocuments: BundleDocument[];
  crossCategoryHits: BundleUnitExcerpt[];
} {
  const category = spec.searchTopicKey.split(":")[0] as KeywordCategorySlug;
  const mappedBlogCategory = getBlogCategoryForKeywordTopic(category, spec.searchTopicKey.split(":")[1] ?? "");
  const primaryTreatmentId = spec.actionPolicy.primaryTargetPath.startsWith("/treatments/")
    ? spec.actionPolicy.primaryTargetPath.slice("/treatments/".length)
    : getRelatedTreatmentId(mappedBlogCategory);

  const directDocuments: BundleDocument[] = [];
  const directDocIds = new Set<string>();

  for (const doc of snapshot.documents) {
    if (doc.sourceType === "treatment") {
      if (primaryTreatmentId && doc.id === `treatment:${primaryTreatmentId}`) {
        const serialized = serializeDocument(doc, false);
        if (serialized) {
          directDocuments.push(serialized);
          directDocIds.add(doc.id);
        }
      } else if (category === "dental-choice") {
        const faqOnly = serializeDocument(doc, true);
        if (faqOnly) directDocuments.push(faqOnly);
      }
      continue;
    }

    if (doc.sourceType === "blog-post" && doc.category === mappedBlogCategory) {
      const serialized = serializeDocument(doc, false);
      if (serialized) {
        directDocuments.push(serialized);
        directDocIds.add(doc.id);
      }
    }
  }

  const phrases = [
    spec.label,
    ...spec.userQuestions,
    ...spec.concepts.flatMap((concept) => [
      concept.label,
      ...(concept.retrievalHints?.identityPhrases ?? []),
      ...(concept.retrievalHints?.contextPhrases ?? []),
    ]),
  ];
  const crossCategoryHits = collectCrossCategoryHits(snapshot, directDocIds, phrases, 35);

  return { spec, directDocuments, crossCategoryHits };
}

function formatBundleDocumentsForPrompt(
  directDocuments: BundleDocument[],
  crossCategoryHits: BundleUnitExcerpt[],
): string {
  const directText = directDocuments.map((doc) => {
    const unitLines = doc.units.map(
      (unit) => `  - [${unit.unitId}] (${unit.kind}) ${unit.headingPath}\n    ${unit.text.replace(/\n/g, "\n    ")}`,
    ).join("\n");
    return `### [${doc.documentId}] ${doc.path} | ${doc.title}\n${unitLines}`;
  }).join("\n\n");

  const crossText = crossCategoryHits.length === 0
    ? "(없음)"
    : crossCategoryHits.map(
      (hit) => `- [${hit.documentId}] ${hit.path} | ${hit.headingPath} (${hit.kind})\n  ${hit.text.replace(/\n/g, "\n  ")}`,
    ).join("\n\n");

  return `## 직접 소속 문서 원문\n${directText}\n\n## 타 카테고리 관련 문단 발췌\n${crossText}`;
}

export function buildCategoryAuditPrompt(bundle: CategoryAuditBundle): string {
  const subGroupText = bundle.subGroups.map((group, index) => {
    const flagNote = group.nonGapFlags.length > 0 ? ` | 비공백/수동검토 플래그: ${group.nonGapFlags.join(", ")}` : "";
    const angleNote = group.topicAngles.length > 0 ? `\n  - 참고 앵글: ${group.topicAngles.join(" / ")}` : "";
    const volumeNote = group.monthlyVolume != null ? ` | 월간 검색량: ${group.monthlyVolume.toLocaleString("ko-KR")}` : "";
    return `${index + 1}. 서브그룹: "${group.name}" (의도: ${group.searchIntent}${volumeNote}${flagNote})\n  - 핵심 키워드: ${group.keywords.join(", ")}${angleNote}`;
  }).join("\n");

  const siteIndexText = bundle.siteIndex
    .map((entry) => `- [${entry.documentId}] ${entry.path} | ${entry.title}`)
    .join("\n");

  return [
    "당신은 한국 치과(서울본치과) 웹사이트의 콘텐츠 커버리지 감사자입니다.",
    "아래 제공된 실제 사이트 원문(진료 페이지, FAQ, 공개 블로그)만 근거로 사용하여, 각 검색 서브그룹의 설명 충분도를 엄격하고 객관적으로 평가하세요.",
    "",
    "### 엄격한 판정 규칙",
    "1. **원문에 없는 내용을 추론하거나 지어내지 마세요.** 제공된 문서에 실제 설명이 없으면 `missing`으로 판정하세요.",
    "2. **판정 기준**:",
    "   - `covered`: 해당 서브그룹의 핵심 환자 질문 대부분을 실제 행동/기준/원리 수준으로 직접 설명하는 근거가 있음.",
    "   - `partial`: 일부 측면만 다루거나 단순 언급·요약 수준이어서 핵심 질문이 비어 있음. 다른 치료의 설명을 억지로 전이하지 마세요.",
    "   - `missing`: 해당 서브그룹의 핵심 내용을 직접 설명하는 근거가 사실상 없음.",
    "   - `not-applicable`: `nonGapFlags`(브랜드 탐색, 지역 탐색, 제품 중심, 진료 범위 확인 필요 등)가 있어 일반 콘텐츠 공백으로 다루면 안 되는 경우.",
    "3. **근거 인용(`evidenceCitations`)**: 반드시 아래에 제공된 `[documentId]`와 `path`를 정확히 그대로 사용하세요. 직접 설명하면 `direct`, 보조/부분 근거면 `supporting`.",
    "4. **임상 검토(`needsClinicalReview`)**: 부작용, 통증/응급 대처, 위험 신호, 진단/치료 적응증, 소아 응급 등 의학적 판단이 필요한 주제는 `true`, 단순 비용 절차·일반 안내·예약 정보 등은 `false`.",
    "5. **권장 조치(`recommendedAction` & `recommendedTargetPath`)**:",
    "   - `no-action`: `covered` 또는 `not-applicable`일 때 사용.",
    `   - \`update-treatment-page\`: 진료 페이지 보강이 적합할 때 (기본 경로: \`${bundle.defaultTargetPath}\`).`,
    "   - `add-faq`: 짧은 질문·답변 보강이 적합할 때 (`/faq` 또는 해당 `/treatments/...`).",
    "   - `update-blog`: 기존 블로그 글에 섹션/FAQ 보강이 적합할 때 (반드시 아래에 존재하는 실제 `/blog/.../...` 경로 사용).",
    `   - \`create-blog\`: 새 블로그 글이 필요할 때 (가짜 슬러그를 만들지 말고 기준 페이지 \`${bundle.defaultTargetPath}\` 또는 \`/faq\`를 \`recommendedTargetPath\`에 적으세요).`,
    "6. 출력은 반드시 유효한 JSON 객체 하나만 반환하세요. 모든 서브그룹을 빠짐없이 순서대로 포함하세요.",
    "",
    `### 평가 대상 카테고리: ${bundle.categoryLabel} (${bundle.category})`,
    subGroupText,
    "",
    formatBundleDocumentsForPrompt(bundle.directDocuments, bundle.crossCategoryHits),
    "",
    "## 타 카테고리 문서 목차 (중복 주제 여부 확인용)",
    siteIndexText,
    "",
    "### 출력 JSON 스키마",
    JSON.stringify({
      category: bundle.category,
      items: [
        {
          subGroup: "서브그룹명(입력과 정확히 일치)",
          status: "covered | partial | missing | not-applicable",
          confidence: "high | medium | low",
          needsClinicalReview: true,
          summary: "현재 사이트 설명 수준 요약 (1~2문장)",
          evidenceCitations: [
            {
              documentId: "제공된 documentId",
              path: "제공된 path",
              heading: "섹션 소제목",
              excerpt: "핵심 근거 요약 또는 짧은 인용(100자 이내)",
              strength: "direct | supporting",
            },
          ],
          missingQuestions: ["환자가 궁금해하지만 부족하거나 빠진 구체적 질문"],
          recommendedAction: "update-treatment-page | add-faq | update-blog | create-blog | no-action",
          recommendedTargetPath: bundle.defaultTargetPath,
          rationale: "왜 이 판정과 조치를 권장하는지 구체적 근거",
        },
      ],
    }, null, 2),
  ].join("\n");
}

export function buildBenchmarkPrompt(
  spec: CoverageTopicSpec,
  directDocuments: BundleDocument[],
  crossCategoryHits: BundleUnitExcerpt[],
): string {
  const conceptsText = spec.concepts.map((concept, index) => {
    const criteriaText = concept.criteria
      .map((criterion) => `    - ${criterion.label}: ${criterion.description}`)
      .join("\n");
    return `${index + 1}. conceptId: "${concept.id}" | 이름: ${concept.label} (${concept.importance})\n  - 설명: ${concept.description}\n  - 세부 기준:\n${criteriaText}`;
  }).join("\n");

  return [
    "당신은 한국 치과 웹사이트의 콘텐츠 커버리지 정밀 감사자입니다.",
    "제공된 사이트 원문만 근거로 삼아, 아래 주제의 각 세부 개념이 현재 사이트에 얼마나 충족되어 있는지 판정하세요.",
    "",
    "### 엄격한 판정 규칙",
    "1. **제외 범위를 엄격히 지키세요**: 아래 제외 대상(예: 다른 진료·다른 환자군·단순 언급·요약문만 있는 경우)은 충족 근거로 인정하지 마세요.",
    "2. **판정 기준**:",
    "   - `covered`: 해당 개념을 직접적이고 실질적으로 설명하는 본문/FAQ 근거가 1건 이상 있음(글의 소개 요약문만으로는 `covered` 불가).",
    "   - `partial`: 해당 개념과 관련된 언급이나 일부 기준의 보조 근거만 있고, 범위가 좁거나 핵심 기준이 빠져 있어 단독으로 충분하지 않음.",
    "   - `missing`: 제공된 사이트 원문 전체에서 해당 개념을 직접 설명하는 명시적 근거가 없음.",
    "3. **엄격함 원칙**: 단어만 스쳐 지나가거나 인접 주제의 일반론(예: 일반 치통, 어금니 치료, 성인 외상)은 해당 개념을 충족하지 않으므로 과대평가하지 마세요.",
    "4. 반드시 제공된 `[documentId]`와 `path`만 `evidenceCitations`에 인용하세요.",
    "5. 출력은 반드시 유효한 JSON 객체 하나만 반환하세요.",
    "",
    `### 주제: ${spec.label} (${spec.id})`,
    `- 주제 설명: ${spec.description}`,
    `- 명시적 제외 범위: ${spec.exclusions.join(" / ")}`,
    "",
    "### 평가 개념 목록",
    conceptsText,
    "",
    formatBundleDocumentsForPrompt(directDocuments, crossCategoryHits),
    "",
    "### 출력 JSON 스키마",
    JSON.stringify({
      topicSpecId: spec.id,
      concepts: [
        {
          conceptId: "입력의 conceptId와 정확히 일치",
          status: "covered | partial | missing",
          confidence: "high | medium | low",
          summary: "해당 개념의 현재 사이트 커버리지 요약",
          evidenceCitations: [
            {
              documentId: "제공된 documentId",
              path: "제공된 path",
              heading: "섹션 소제목",
              excerpt: "핵심 근거 인용",
              strength: "direct | supporting",
            },
          ],
          reasoning: "판정 이유 (왜 covered/partial/missing인지, 제외 범위 해당 여부 포함)",
        },
      ],
    }, null, 2),
  ].join("\n");
}

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

export async function callGeminiJson<T>(options: {
  prompt: string;
  schema: z.ZodType<T>;
  apiKey: string;
  model?: string;
  fetcher?: typeof fetch;
}): Promise<T> {
  const model = options.model ?? DEFAULT_GEMINI_MODEL;
  const fetcher = options.fetcher ?? fetch;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetcher(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": options.apiKey,
        },
        signal: AbortSignal.timeout(90_000),
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: options.prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      });

      if (response.status === 429 || response.status >= 500) {
        lastError = new Error(`Gemini API 일시 오류 (HTTP ${response.status})`);
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 2_000));
          continue;
        }
        throw lastError;
      }

      if (response.status === 402) {
        throw new Error("Gemini API 크레딧이 소진되었습니다 (HTTP 402). AI Studio 결제/크레딧을 충전하거나 --bundle-only 모드를 사용하세요.");
      }

      if (response.status === 401 || response.status === 403) {
        throw new Error(`Gemini API 인증 또는 권한 오류 (HTTP ${response.status}). GEMINI_API_KEY를 확인하세요.`);
      }

      if (!response.ok) {
        throw new Error(`Gemini API 호출 실패 (HTTP ${response.status})`);
      }

      const payload = await response.json() as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text = payload.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? "")
        .join("")
        .trim();
      if (!text) {
        throw new Error("Gemini API 응답에 JSON 텍스트가 비어 있습니다.");
      }

      const parsed: unknown = JSON.parse(stripJsonFence(text));
      return options.schema.parse(parsed);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("Gemini API 호출 오류");
      if (attempt === 0 && /timeout|abort|일시 오류/i.test(lastError.message)) {
        await new Promise((resolve) => setTimeout(resolve, 2_000));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError ?? new Error("Gemini API 호출에 실패했습니다.");
}

export function validateAndNormalizeCategoryAudit(
  bundle: CategoryAuditBundle,
  rawResponse: z.infer<typeof categoryAuditResponseSchema>,
): CategoryAuditReport {
  const validDocPaths = new Map<string, string>();
  for (const doc of bundle.directDocuments) validDocPaths.set(doc.documentId, doc.path);
  for (const hit of bundle.crossCategoryHits) validDocPaths.set(hit.documentId, hit.path);
  for (const entry of bundle.siteIndex) validDocPaths.set(entry.documentId, entry.path);
  const validPathSet = new Set(validDocPaths.values());

  const subGroupMap = new Map(bundle.subGroups.map((group) => [group.name, group]));
  const rawByName = new Map(rawResponse.items.map((item) => [item.subGroup, item]));

  const reportWarnings: string[] = [];
  const items: SubGroupAuditResult[] = [];

  for (const group of bundle.subGroups) {
    const raw = rawByName.get(group.name);
    if (!raw) {
      reportWarnings.push(`LLM 응답에서 서브그룹 누락: ${group.name}`);
      items.push({
        subGroup: group.name,
        topicKey: group.topicKey,
        category: bundle.category,
        categoryLabel: bundle.categoryLabel,
        searchIntent: group.searchIntent,
        monthlyVolume: group.monthlyVolume,
        nonGapFlags: group.nonGapFlags,
        status: group.nonGapFlags.length > 0 ? "not-applicable" : "partial",
        confidence: "low",
        needsClinicalReview: false,
        summary: "평가 응답에서 누락되어 재확인이 필요합니다.",
        evidenceCitations: [],
        missingQuestions: [],
        recommendedAction: "no-action",
        recommendedTargetPath: bundle.defaultTargetPath,
        rationale: "자동 평가 응답이 누락되어 보류했습니다.",
        warnings: ["missing-from-llm-output"],
      });
      continue;
    }

    const warnings: string[] = [];
    const validCitations: EvidenceCitation[] = [];
    for (const citation of raw.evidenceCitations) {
      const canonicalPath = validDocPaths.get(citation.documentId);
      if (!canonicalPath) {
        warnings.push(`존재하지 않는 documentId 인용 제거: ${citation.documentId}`);
        continue;
      }
      validCitations.push({
        ...citation,
        path: canonicalPath,
      });
    }

    let status = raw.status;
    let confidence = raw.confidence;
    if (group.nonGapFlags.length > 0 && status !== "not-applicable") {
      status = "not-applicable";
      warnings.push(`비공백 플래그(${group.nonGapFlags.join(",")})로 not-applicable 보정`);
    }
    if (status === "covered" && validCitations.filter((item) => item.strength === "direct").length === 0) {
      confidence = "low";
      warnings.push("direct 근거 인용 없이 covered 판정됨 — 사람 확인 필요");
    }

    let recommendedAction = raw.recommendedAction;
    if (status === "covered" || status === "not-applicable") {
      recommendedAction = "no-action";
    }

    let targetPath = raw.recommendedTargetPath.replace(/\/+$/, "") || bundle.defaultTargetPath;
    if (recommendedAction === "create-blog") {
      if (targetPath.startsWith("/blog/") || !PROPOSAL_TARGET_REGEX.test(targetPath)) {
        targetPath = bundle.defaultTargetPath;
        warnings.push(`신규 블로그 대상 경로를 기준 페이지(${bundle.defaultTargetPath})로 정규화`);
      }
    } else if (recommendedAction === "update-blog") {
      if (!targetPath.startsWith("/blog/") || !validPathSet.has(targetPath)) {
        const firstBlogCitation = validCitations.find((item) => item.path.startsWith("/blog/"));
        if (firstBlogCitation) {
          targetPath = firstBlogCitation.path;
        } else {
          recommendedAction = "create-blog";
          targetPath = bundle.defaultTargetPath;
          warnings.push("수정 대상 기존 블로그 경로를 확인할 수 없어 신규 블로그 제안으로 전환");
        }
      }
    } else if (!PROPOSAL_TARGET_REGEX.test(targetPath) || (targetPath.startsWith("/treatments/") && !validPathSet.has(targetPath))) {
      targetPath = recommendedAction === "add-faq" ? "/faq" : bundle.defaultTargetPath;
      warnings.push(`유효하지 않은 대상 경로를 ${targetPath}로 보정`);
    }

    items.push({
      ...raw,
      subGroup: group.name,
      topicKey: group.topicKey,
      category: bundle.category,
      categoryLabel: bundle.categoryLabel,
      searchIntent: group.searchIntent,
      monthlyVolume: group.monthlyVolume,
      nonGapFlags: group.nonGapFlags,
      status,
      confidence,
      evidenceCitations: validCitations,
      recommendedAction,
      recommendedTargetPath: targetPath,
      warnings,
    });
  }

  for (const raw of rawResponse.items) {
    if (!subGroupMap.has(raw.subGroup)) {
      reportWarnings.push(`알 수 없는 서브그룹 응답 무시: ${raw.subGroup}`);
    }
  }

  return {
    category: bundle.category,
    categoryLabel: bundle.categoryLabel,
    defaultTargetPath: bundle.defaultTargetPath,
    directDocumentCount: bundle.stats.directDocumentCount,
    crossCategoryHitCount: bundle.stats.crossCategoryHitCount,
    items,
    warnings: reportWarnings,
  };
}

export function summarizeFullAudit(
  categories: CategoryAuditReport[],
  meta: { generatedAt: string; asOfDateKst: string; model: string; demandStatus: FullCoverageAuditReport["demandStatus"] },
): FullCoverageAuditReport {
  const allItems = categories.flatMap((category) => category.items);
  return {
    schemaVersion: COVERAGE_AUDIT_VERSION,
    generatedAt: meta.generatedAt,
    asOfDateKst: meta.asOfDateKst,
    model: meta.model,
    demandStatus: meta.demandStatus,
    categories,
    summary: {
      categoryCount: categories.length,
      subGroupCount: allItems.length,
      covered: allItems.filter((item) => item.status === "covered").length,
      partial: allItems.filter((item) => item.status === "partial").length,
      missing: allItems.filter((item) => item.status === "missing").length,
      notApplicable: allItems.filter((item) => item.status === "not-applicable").length,
      needsClinicalReview: allItems.filter((item) => item.needsClinicalReview).length,
      actionableCount: allItems.filter(
        (item) => (item.status === "missing" || item.status === "partial") && item.recommendedAction !== "no-action",
      ).length,
    },
  };
}

function statusRank(status: "covered" | "partial" | "missing" | "not-evaluated"): number {
  if (status === "covered") return 2;
  if (status === "partial") return 1;
  return 0;
}

export function getBaselineConceptTruth() {
  const seed = conceptReviewSeedJson as unknown as ConceptReviewSeed;
  const baseline = conceptReviewBaselineJson as unknown as ConceptReviewBaseline;
  const reviewed = applyConceptReviewBaseline(seed, baseline);
  const satisfaction = assessConceptSatisfaction(
    COVERAGE_TOPIC_SPECS,
    reviewed,
    conceptSearchResolutionJson as ConceptSearchResolution,
  );
  return satisfaction.results;
}

export function evaluateBenchmarkResults(
  predictionsByTopic: ReadonlyMap<string, z.infer<typeof benchmarkTopicResponseSchema>>,
  validDocIdsByTopic: ReadonlyMap<string, ReadonlyMap<string, string>>,
  meta: { generatedAt: string; model: string },
): BenchmarkReport {
  const baselineResults = getBaselineConceptTruth();
  const comparisons: BenchmarkConceptComparison[] = [];

  for (const spec of COVERAGE_TOPIC_SPECS) {
    const predictedTopic = predictionsByTopic.get(spec.id);
    const validDocs = validDocIdsByTopic.get(spec.id) ?? new Map<string, string>();
    const predictedByConcept = new Map(
      (predictedTopic?.concepts ?? []).map((item) => [item.conceptId, item]),
    );

    for (const concept of spec.concepts) {
      const truth = baselineResults.find(
        (entry) => entry.topicSpecId === spec.id && entry.conceptId === concept.id,
      );
      if (!truth) continue;

      const predicted = predictedByConcept.get(concept.id);
      const warnings: string[] = [];
      let validCitations = 0;
      if (predicted) {
        for (const citation of predicted.evidenceCitations) {
          if (validDocs.has(citation.documentId)) validCitations++;
          else warnings.push(`미존재 인용: ${citation.documentId}`);
        }
      } else {
        warnings.push("LLM 응답 누락");
      }

      const predictedStatus = predicted?.status ?? "missing";
      const exactMatch = truth.provisionalStatus === predictedStatus;
      const overestimated = statusRank(predictedStatus) > statusRank(truth.provisionalStatus);
      const underestimated = statusRank(predictedStatus) < statusRank(truth.provisionalStatus);

      comparisons.push({
        topicSpecId: spec.id,
        topicLabel: spec.label,
        conceptId: concept.id,
        conceptLabel: concept.label,
        baselineStatus: truth.provisionalStatus,
        predictedStatus,
        exactMatch,
        overestimated,
        underestimated,
        confidence: predicted?.confidence ?? "low",
        citationCount: validCitations,
        warnings,
        summary: predicted?.summary ?? "응답 누락",
        reasoning: predicted?.reasoning ?? "",
      });
    }
  }

  const totalConcepts = comparisons.length;
  const exactMatches = comparisons.filter((item) => item.exactMatch).length;
  const baselineMissing = comparisons.filter((item) => item.baselineStatus === "missing");
  const missingDetected = baselineMissing.filter((item) => item.predictedStatus === "missing").length;

  return {
    schemaVersion: "lightweight-coverage-benchmark-v1",
    generatedAt: meta.generatedAt,
    model: meta.model,
    totalConcepts,
    exactMatches,
    exactMatchRate: totalConcepts === 0 ? 0 : Number((exactMatches / totalConcepts).toFixed(3)),
    baselineMissingCount: baselineMissing.length,
    missingDetectedCount: missingDetected,
    missingRecallRate: baselineMissing.length === 0 ? 1 : Number((missingDetected / baselineMissing.length).toFixed(3)),
    overestimatedCount: comparisons.filter((item) => item.overestimated).length,
    underestimatedCount: comparisons.filter((item) => item.underestimated).length,
    comparisons,
  };
}

function actionToItemType(action: SubGroupAuditResult["recommendedAction"]): TaskProposalPayload["itemType"] {
  if (action === "update-treatment-page") return "page";
  if (action === "add-faq") return "faq";
  return "blog";
}

function actionLabel(action: SubGroupAuditResult["recommendedAction"]): string {
  switch (action) {
    case "update-treatment-page": return "진료 페이지 보강";
    case "add-faq": return "FAQ 추가";
    case "update-blog": return "기존 블로그 보강";
    case "create-blog": return "신규 블로그 초안";
    default: return "유지";
  }
}

function statusLabel(status: SubGroupAuditResult["status"]): string {
  switch (status) {
    case "covered": return "충족";
    case "partial": return "부분 충족";
    case "missing": return "공백";
    case "not-applicable": return "제외/수동검토";
  }
}

function priorityScoreOf(item: SubGroupAuditResult): number {
  const statusWeight = item.status === "missing" ? 100 : item.status === "partial" ? 55 : 0;
  const intentWeight = item.searchIntent === "transactional"
    ? 20
    : item.searchIntent === "commercial"
      ? 15
      : item.searchIntent === "informational"
        ? 10
        : 0;
  const volumeWeight = item.monthlyVolume != null && item.monthlyVolume > 0
    ? Math.min(30, Math.round(Math.log10(item.monthlyVolume + 1) * 7))
    : 0;
  return statusWeight + intentWeight + volumeWeight;
}

export function buildTaskProposals(
  report: FullCoverageAuditReport,
  options?: {
    maxProposals?: number;
    workerId?: string;
    yearMonth?: string;
  },
): TaskProposalPayload[] {
  const maxProposals = options?.maxProposals ?? 5;
  const workerId = options?.workerId ?? "coverage-audit-cli";
  const yearMonth = options?.yearMonth ?? report.asOfDateKst.slice(0, 7).replace("-", "");

  const candidates = report.categories
    .flatMap((category) => category.items)
    .filter((item) => (item.status === "missing" || item.status === "partial") && item.recommendedAction !== "no-action")
    .sort((a, b) =>
      priorityScoreOf(b) - priorityScoreOf(a)
      || (b.monthlyVolume ?? -1) - (a.monthlyVolume ?? -1)
      || a.topicKey.localeCompare(b.topicKey),
    )
    .slice(0, maxProposals);

  return candidates.map((item) => {
    const subHash = createHash("sha256").update(item.topicKey).digest("hex").slice(0, 10);
    const proposalKey = `coverage-audit-v1:${item.category}:${subHash}:${yearMonth}`;
    const blogCategory = getBlogCategoryForKeywordTopic(item.category, item.subGroup);
    const title = truncate(`${item.categoryLabel} · ${item.subGroup} ${actionLabel(item.recommendedAction)}`, 160);
    const clinicalScope = item.needsClinicalReview
      ? ["임상 판단·부작용·응급 기준 항목은 의료진 검토 후 반영"]
      : [];
    const scope = [
      ...item.missingQuestions.slice(0, 4).map((q) => `부족한 질문 보강: ${q}`),
      ...clinicalScope,
    ];
    if (scope.length === 0) {
      scope.push(`${item.subGroup} 주제의 핵심 환자 질문과 안내 기준 보강`);
    }

    const acceptanceCriteria = [
      `${item.subGroup} 주제의 핵심 질문에 대해 구체적 기준과 행동 안내를 명시`,
      ...(item.needsClinicalReview ? ["의료진 임상 검토 완료 및 주의·내원 기준 확인"] : []),
      "과장·단정 표현 없이 기존 서울본치과 작성 가이드 및 출처 정책 준수",
    ];

    const citationSummary = item.evidenceCitations.length > 0
      ? item.evidenceCitations.map((c) => `${c.path} (${c.heading}, ${c.strength})`).join("; ")
      : "직접 근거 미확인";

    const evidence: TaskProposalPayload["evidence"] = [
      {
        source: `경량 커버리지 감사 (${report.model}, ${report.asOfDateKst})`,
        summary: truncate(
          `상태: ${statusLabel(item.status)} (신뢰도: ${item.confidence}). ${item.summary} 기존 인용: ${citationSummary}`,
          1400,
        ),
      },
    ];
    if (item.monthlyVolume != null) {
      evidence.push({
        source: "네이버 SearchAd 월간 검색량 스냅샷",
        summary: `${item.topicKey} 월간 검색량 약 ${item.monthlyVolume.toLocaleString("ko-KR")}회 (검색 의도: ${item.searchIntent})`,
      });
    }

    return taskProposalSchema.parse({
      proposalKey,
      workerId,
      itemType: actionToItemType(item.recommendedAction),
      title,
      category: blogCategory,
      targetPage: item.recommendedTargetPath,
      rationale: truncate(item.rationale, 1000),
      scope: scope.map((entry) => truncate(entry, 480)),
      acceptanceCriteria: acceptanceCriteria.map((entry) => truncate(entry, 480)),
      evidence,
    });
  });
}

export function renderAuditMarkdown(
  report: FullCoverageAuditReport,
  proposals?: TaskProposalPayload[],
): string {
  const lines: string[] = [
    "# 서울본치과 콘텐츠 커버리지 경량 감사 리포트",
    "",
    `- 기준일(KST): ${report.asOfDateKst}`,
    `- 생성 시각: ${report.generatedAt}`,
    `- 평가 모델: \`${report.model}\``,
    `- 검색량 스냅샷 상태: \`${report.demandStatus}\``,
    "",
    "## 전체 요약",
    "",
    "| 항목 | 건수 |",
    "|---|---:|",
    `| 평가 카테고리 | ${report.summary.categoryCount} |`,
    `| 평가 서브그룹 | ${report.summary.subGroupCount} |`,
    `| 충족 (\`covered\`) | ${report.summary.covered} |`,
    `| 부분 충족 (\`partial\`) | ${report.summary.partial} |`,
    `| 공백 (\`missing\`) | ${report.summary.missing} |`,
    `| 제외/수동검토 (\`not-applicable\`) | ${report.summary.notApplicable} |`,
    `| 보강 후보 합계 | ${report.summary.actionableCount} |`,
    `| 의료진 임상 검토 필요 | ${report.summary.needsClinicalReview} |`,
    "",
  ];

  const priorityItems = report.categories
    .flatMap((category) => category.items)
    .filter((item) => (item.status === "missing" || item.status === "partial") && item.recommendedAction !== "no-action")
    .sort((a, b) => priorityScoreOf(b) - priorityScoreOf(a) || (b.monthlyVolume ?? -1) - (a.monthlyVolume ?? -1));

  lines.push("## 우선 보강 후보 (공백·부분 충족)");
  lines.push("");
  if (priorityItems.length === 0) {
    lines.push("보강이 필요한 항목이 없습니다.");
  } else {
    lines.push("| 카테고리 | 서브그룹 | 상태 | 임상검토 | 월간검색량 | 권장 조치 | 대상 경로 |");
    lines.push("|---|---|---|---|---:|---|---|");
    for (const item of priorityItems) {
      const vol = item.monthlyVolume != null ? item.monthlyVolume.toLocaleString("ko-KR") : "-";
      lines.push(
        `| ${item.categoryLabel} | ${item.subGroup} | ${statusLabel(item.status)} | ${item.needsClinicalReview ? "필요" : "-"} | ${vol} | ${actionLabel(item.recommendedAction)} | \`${item.recommendedTargetPath}\` |`,
      );
    }
  }
  lines.push("");

  if (proposals && proposals.length > 0) {
    lines.push("## 작업함 제안 후보 (`--propose` 대상)");
    lines.push("");
    for (const proposal of proposals) {
      lines.push(`- **${proposal.title}** (\`${proposal.itemType}\`, \`${proposal.targetPage}\`, 키: \`${proposal.proposalKey}\`)`);
      lines.push(`  - 근거: ${proposal.rationale}`);
    }
    lines.push("");
  }

  lines.push("## 카테고리별 상세 결과");
  lines.push("");
  for (const category of report.categories) {
    lines.push(`### ${category.categoryLabel} (\`${category.category}\`) — 직접 문서 ${category.directDocumentCount}건 · 타 카테고리 발췌 ${category.crossCategoryHitCount}건`);
    lines.push("");
    if (category.warnings.length > 0) {
      lines.push(`> 경고: ${category.warnings.join(" / ")}`);
      lines.push("");
    }
    for (const item of category.items) {
      const clinicalBadge = item.needsClinicalReview ? " · [임상검토 필요]" : "";
      const warningBadge = item.warnings.length > 0 ? ` · [주의: ${item.warnings.join("; ")}]` : "";
      lines.push(`#### ${item.subGroup} — **${statusLabel(item.status)}** (신뢰도: ${item.confidence}${clinicalBadge}${warningBadge})`);
      lines.push(`- 요약: ${item.summary}`);
      if (item.evidenceCitations.length > 0) {
        lines.push("- 인용 근거:");
        for (const citation of item.evidenceCitations) {
          lines.push(`  - \`${citation.path}\` (${citation.heading}, ${citation.strength}): ${citation.excerpt}`);
        }
      }
      if (item.missingQuestions.length > 0) {
        lines.push(`- 부족한 질문: ${item.missingQuestions.join(" / ")}`);
      }
      if (item.recommendedAction !== "no-action") {
        lines.push(`- 권장 조치: ${actionLabel(item.recommendedAction)} (\`${item.recommendedTargetPath}\`) — ${item.rationale}`);
      }
      lines.push("");
    }
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export function renderBenchmarkMarkdown(report: BenchmarkReport): string {
  const lines: string[] = [
    "# 경량 커버리지 평가기 기준선 벤치마크 (기존 5개 주제 · 24개 개념)",
    "",
    `- 생성 시각: ${report.generatedAt}`,
    `- 평가 모델: \`${report.model}\``,
    `- 정확 일치율: **${(report.exactMatchRate * 100).toFixed(1)}%** (${report.exactMatches}/${report.totalConcepts})`,
    `- 공백(\`missing\`) 탐지 재현율: **${(report.missingRecallRate * 100).toFixed(1)}%** (${report.missingDetectedCount}/${report.baselineMissingCount})`,
    `- 과대평가(\`missing/partial → covered\` 등): **${report.overestimatedCount}건**`,
    `- 과소평가(\`covered → partial/missing\` 등): **${report.underestimatedCount}건**`,
    "",
    "| 주제 | 개념 | 기준선 | 경량 예측 | 일치 | 신뢰도 | 인용수 | 요약 |",
    "|---|---|---|---|---|---|---:|---|",
  ];

  for (const row of report.comparisons) {
    const matchIcon = row.exactMatch ? "O" : row.overestimated ? "과대" : "과소";
    lines.push(
      `| ${row.topicLabel} | ${row.conceptLabel} (\`${row.conceptId}\`) | \`${row.baselineStatus}\` | \`${row.predictedStatus}\` | ${matchIcon} | ${row.confidence} | ${row.citationCount} | ${row.summary.replace(/\|/g, "/")} |`,
    );
  }

  const diffs = report.comparisons.filter((row) => !row.exactMatch);
  if (diffs.length > 0) {
    lines.push("", "## 불일치 상세 분석", "");
    for (const diff of diffs) {
      lines.push(`- **${diff.topicLabel} / ${diff.conceptLabel}** (기준: \`${diff.baselineStatus}\` → 예측: \`${diff.predictedStatus}\`)`);
      lines.push(`  - 판정 근거: ${diff.reasoning}`);
    }
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export function parseCategoryArg(raw: string): KeywordCategorySlug[] {
  const requested = raw.split(",").map((part) => part.trim()).filter(Boolean);
  if (requested.length === 0) throw new Error("--category에 최소 1개 카테고리를 지정하세요.");
  const validSet = new Set<string>(KEYWORD_CATEGORY_SLUGS);
  const invalid = requested.filter((item) => !validSet.has(item));
  if (invalid.length > 0) {
    throw new Error(`유효하지 않은 카테고리입니다: ${invalid.join(", ")} (허용: ${KEYWORD_CATEGORY_SLUGS.join(", ")})`);
  }
  return [...new Set(requested)] as KeywordCategorySlug[];
}

export function extractDemandByTopic(payload: unknown): Map<string, TopicDemandSignal> {
  const map = new Map<string, TopicDemandSignal>();
  if (!payload || typeof payload !== "object") return map;
  const root = payload as { data?: { contentGap?: unknown }; contentGap?: unknown };
  const rows = Array.isArray(root.data?.contentGap)
    ? root.data.contentGap
    : Array.isArray(root.contentGap)
      ? root.contentGap
      : [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as { slug?: unknown; subGroup?: unknown; monthlyVolume?: unknown; searchIntent?: unknown };
    if (typeof item.slug !== "string" || typeof item.subGroup !== "string") continue;
    const topicKey = `${item.slug}:${item.subGroup}`;
    const monthlyVolume = typeof item.monthlyVolume === "number" && Number.isFinite(item.monthlyVolume)
      ? item.monthlyVolume
      : null;
    map.set(topicKey, {
      topicKey,
      monthlyVolume,
      searchIntent: typeof item.searchIntent === "string" ? item.searchIntent : undefined,
    });
  }
  return map;
}
