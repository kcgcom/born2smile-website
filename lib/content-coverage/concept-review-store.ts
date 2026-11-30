import { createHash } from "node:crypto";
import { readCacheJson, writeCacheJson } from "../supabase-kv";
import conceptReviewBaselineJson from "./generated/concept-review-baseline.json";
import conceptReviewSeedJson from "./generated/concept-review-seed.json";
import { applyConceptReviewBaseline, type ConceptReviewBaseline, type ConceptReviewSeed, type ConceptSupportLabel } from "./concept-review";
import { getLatestCompletedReevaluationsByTopic, hasMatchingConceptLabelKeys } from "./helpers";
import { listContentReevaluationStates, type ContentReevaluationState } from "./reevaluation-store";
import type { RetrievalReviewLabel } from "./retrieval-evaluation";

const SEED = conceptReviewSeedJson as unknown as ConceptReviewSeed;
const BASELINE = conceptReviewBaselineJson as unknown as ConceptReviewBaseline;
const BASE_REVIEW = applyConceptReviewBaseline(SEED, BASELINE);
const CACHE_KEY = `content-coverage:concept-review:${SEED.retrievalVersion}:${SEED.schemaVersion}`;

export interface SavedConceptReviewEntry {
  topicReviewLabel: Exclude<RetrievalReviewLabel, null>;
  conceptLabels: Record<string, ConceptSupportLabel>;
  notes: string;
  updatedAt: string;
  updatedBy: string;
}

interface SavedConceptReviewData {
  labels: Record<string, SavedConceptReviewEntry>;
}

async function loadSavedData(): Promise<SavedConceptReviewData> {
  const saved = await readCacheJson<Partial<SavedConceptReviewData>>(CACHE_KEY);
  return { labels: saved?.labels && typeof saved.labels === "object" ? saved.labels : {} };
}

function validateConceptLabels(itemId: string, labels: Record<string, ConceptSupportLabel>) {
  const item = SEED.items.find((candidate) => candidate.id === itemId);
  if (!item) throw new Error("CONCEPT_REVIEW_ITEM_NOT_FOUND");
  if (!hasMatchingConceptLabelKeys(item.conceptIds, labels)) {
    throw new Error("CONCEPT_REVIEW_LABEL_MISMATCH");
  }
  return item;
}

export async function getConceptReviewData() {
  return (await getOperationalConceptReviewSnapshot()).review;
}

export async function getOperationalConceptReviewSnapshot() {
  const [saved, reevaluations] = await Promise.all([loadSavedData(), listContentReevaluationStates()]);
  return buildOperationalConceptReviewSnapshot(saved.labels, reevaluations);
}

export function buildOperationalConceptReviewSnapshot(
  savedLabels: Record<string, SavedConceptReviewEntry>,
  reevaluations: ContentReevaluationState[] = [],
) {
  let items = BASE_REVIEW.items.map((item) => {
    const entry = savedLabels[item.id];
    return entry ? { ...item, ...entry } : item;
  });
  const latestCompletedByTopic = getLatestCompletedReevaluationsByTopic(reevaluations, { requireCandidateSet: true });
  for (const [topicSpecId, state] of latestCompletedByTopic) {
    items = [...items.filter((item) => item.topicSpecId !== topicSpecId), ...state.candidateSet!.items];
  }
  const overrides = BASE_REVIEW.items.flatMap((item) => savedLabels[item.id] ? [savedLabels[item.id]] : []);
  const completedReevaluations = [...latestCompletedByTopic.values()];
  const review = {
    ...BASE_REVIEW,
    generatedAt: completedReevaluations.map((state) => state.candidateSet!.generatedAt).sort().at(-1) ?? BASE_REVIEW.generatedAt,
    items,
  };
  const inputPayload = [...items].sort((left, right) => left.id.localeCompare(right.id)).map((item) => ({
    id: item.id,
    evidenceFingerprint: item.evidenceContentHash ?? createHash("sha256").update(`${item.headingPath.join("|")}\n${item.excerpt}`).digest("hex"),
    topicReviewLabel: item.topicReviewLabel,
    conceptLabels: Object.fromEntries(Object.entries(item.conceptLabels).sort(([left], [right]) => left.localeCompare(right))),
  }));
  const topicReevaluationVersions = Object.fromEntries(completedReevaluations.map((state) => [state.topicSpecId!, `iteration-${createHash("sha256")
    .update(`${state.observedRevision ?? "unknown"}:${state.completedAt ?? state.requestedAt}`)
    .digest("hex").slice(0, 12)}`]));
  return {
    review,
    input: {
      version: `concept-review-input-${createHash("sha256").update(JSON.stringify({ items: inputPayload, topicReevaluationVersions })).digest("hex").slice(0, 16)}`,
      source: completedReevaluations.length > 0
        ? overrides.length > 0 ? "baseline-with-admin-overrides-and-reevaluation" as const : "baseline-with-reevaluation" as const
        : overrides.length > 0 ? "baseline-with-admin-overrides" as const : "reviewed-baseline" as const,
      baselineReviewedAt: BASELINE.reviewedAt,
      adminOverrideCount: overrides.length,
      latestAdminReviewAt: overrides.map((entry) => entry.updatedAt).sort().at(-1) ?? null,
      completedReevaluationCount: completedReevaluations.length,
      latestReevaluationAt: completedReevaluations.map((state) => state.completedAt ?? state.requestedAt).sort().at(-1) ?? null,
      topicReevaluationVersions,
    },
  };
}

export async function saveConceptReviewEntry(
  id: string,
  input: {
    topicReviewLabel: Exclude<RetrievalReviewLabel, null>;
    conceptLabels: Record<string, ConceptSupportLabel>;
    notes: string;
  },
  updatedBy: string,
) {
  validateConceptLabels(id, input.conceptLabels);
  const saved = await loadSavedData();
  const entry: SavedConceptReviewEntry = { ...input, updatedAt: new Date().toISOString(), updatedBy };
  saved.labels[id] = entry;
  await writeCacheJson(CACHE_KEY, saved, entry.updatedAt);
  return entry;
}
