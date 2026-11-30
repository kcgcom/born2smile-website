import type { ContentReevaluationState } from "./reevaluation-store";

/**
 * 문서당 최대 `maxPerDocument`개까지만 허용하면서 상위 `limit`개를 선택합니다.
 */
export function capPerDocument<T extends { documentId: string }>(
  items: readonly T[],
  limit: number,
  maxPerDocument = 2,
): T[] {
  const selected: T[] = [];
  const perDocument = new Map<string, number>();
  for (const item of items) {
    const count = perDocument.get(item.documentId) ?? 0;
    if (count >= maxPerDocument) continue;
    selected.push(item);
    perDocument.set(item.documentId, count + 1);
    if (selected.length >= limit) break;
  }
  return selected;
}

/**
 * 주제(`topicSpecId`)별 가장 최근에 완료된 재평가 상태를 추출합니다.
 */
export function getLatestCompletedReevaluationsByTopic(
  states: readonly ContentReevaluationState[],
  options: { requireCandidateSet?: boolean } = {},
): Map<string, ContentReevaluationState> {
  const latestByTopic = new Map<string, ContentReevaluationState>();
  for (const state of states) {
    if (state.status !== "completed" || !state.topicSpecId) continue;
    if (options.requireCandidateSet && !state.candidateSet) continue;
    const current = latestByTopic.get(state.topicSpecId);
    if (!current || (state.completedAt ?? state.requestedAt) > (current.completedAt ?? current.requestedAt)) {
      latestByTopic.set(state.topicSpecId, state);
    }
  }
  return latestByTopic;
}

/**
 * 기대하는 개념 ID 집합과 전달된 라벨 키 집합이 정확히 일치하는지 확인합니다.
 */
export function hasMatchingConceptLabelKeys(
  expectedConceptIds: readonly string[],
  labels: Record<string, unknown>,
): boolean {
  const expected = [...expectedConceptIds].sort();
  const received = Object.keys(labels).sort();
  return expected.length === received.length
    && expected.every((conceptId, index) => conceptId === received[index]);
}
