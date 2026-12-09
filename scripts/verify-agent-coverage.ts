import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { KEYWORD_CATEGORY_SLUGS } from "../lib/admin-naver-datalab-keywords";
import { BLOG_POSTS_SNAPSHOT } from "../lib/blog/generated/posts-snapshot";
import type { BlogPost } from "../lib/blog/types";
import { COVERAGE_TOPIC_SPECS } from "../lib/content-coverage/topic-specs";
import { taskProposalSchema } from "../lib/content-tasks";
import {
  buildBenchmarkTopicBundle,
  buildCategoryAuditBundle,
  buildTaskProposals,
  createSiteEvidenceSnapshot,
  evaluateBenchmarkResults,
  extractDemandByTopic,
  getBaselineConceptTruth,
  parseCategoryArg,
  renderAuditMarkdown,
  renderBenchmarkMarkdown,
  summarizeFullAudit,
  validateAndNormalizeCategoryAudit,
} from "./agent/coverage-audit";

const generatedAt = "2026-12-09T00:00:00.000Z";
const asOfDateKst = "2026-12-09";
const posts = BLOG_POSTS_SNAPSHOT as unknown as BlogPost[];
const snapshot = createSiteEvidenceSnapshot(posts, generatedAt, asOfDateKst);

assert.equal(snapshot.documents.length > 0, true, "공개 문서 스냅샷이 비어 있으면 안 됩니다.");

// 1. 전체 9개 카테고리 번들 결정성 및 크로스 카테고리 매칭 검증
const bundles = KEYWORD_CATEGORY_SLUGS.map((category) =>
  buildCategoryAuditBundle(category, snapshot, { asOfDateKst }),
);
const totalSubGroups = bundles.reduce((sum, bundle) => sum + bundle.subGroups.length, 0);
assert.equal(bundles.length, 9, "전체 택소노미 카테고리는 9개여야 합니다.");
assert.equal(totalSubGroups >= 50, true, "전체 서브그룹 수가 기대치보다 적습니다.");

const implantBundle = bundles.find((item) => item.category === "implant")!;
const repeatedImplantBundle = buildCategoryAuditBundle("implant", snapshot, { asOfDateKst });
assert.deepEqual(implantBundle, repeatedImplantBundle, "같은 입력의 번들은 결정적으로 동일해야 합니다.");
assert.equal(
  implantBundle.directDocuments.some((doc) => doc.documentId === "treatment:implant"),
  true,
  "임플란트 번들에는 임플란트 진료 페이지가 포함되어야 합니다.",
);

const dentalChoiceBundle = bundles.find((item) => item.category === "dental-choice")!;
assert.equal(
  dentalChoiceBundle.directDocuments.some((doc) => doc.documentId === "treatment:implant"),
  true,
  "치과선택 번들에는 비용/보험 확인용 진료 FAQ가 포함되어야 합니다.",
);
assert.equal(
  dentalChoiceBundle.crossCategoryHits.length > 0,
  true,
  "치과선택 번들에는 타 카테고리 키워드 발췌가 포함되어야 합니다.",
);

// 2. 카테고리 파싱 검증
assert.deepEqual(parseCategoryArg("implant, orthodontics, implant"), ["implant", "orthodontics"]);
assert.throws(() => parseCategoryArg("unknown-category"), /유효하지 않은 카테고리/);

// 3. 수요 데이터 추출 검증
const demandMap = extractDemandByTopic({
  data: {
    contentGap: [
      { slug: "implant", subGroup: "비용/가격", monthlyVolume: 12000, searchIntent: "commercial" },
      { slug: "implant", subGroup: "과정/기간", monthlyVolume: null, searchIntent: "informational" },
    ],
  },
});
assert.equal(demandMap.get("implant:비용/가격")?.monthlyVolume, 12000);
assert.equal(demandMap.get("implant:과정/기간")?.monthlyVolume, null);

// 4. 환각 인용 차단, 비공백 플래그 보정, 신규 블로그 대상 경로 정규화 검증
const firstDirectDoc = implantBundle.directDocuments[0];
const mockRawAudit = {
  category: "implant",
  items: implantBundle.subGroups.map((group, idx) => {
    if (group.name === "종류/브랜드") {
      return {
        subGroup: group.name,
        status: "missing" as const,
        confidence: "high" as const,
        needsClinicalReview: false,
        summary: "브랜드 비교 글이 부족합니다.",
        evidenceCitations: [],
        missingQuestions: ["어떤 브랜드가 좋나요?"],
        recommendedAction: "create-blog" as const,
        recommendedTargetPath: "/blog/implant/fake-new-slug",
        rationale: "브랜드 비교가 없습니다.",
      };
    }
    if (idx === 0) {
      return {
        subGroup: group.name,
        status: "missing" as const,
        confidence: "high" as const,
        needsClinicalReview: true,
        summary: "핵심 비용 구조 설명이 부족합니다.",
        evidenceCitations: [
          {
            documentId: "blog:non-existent-hallucinated-slug",
            path: "/blog/implant/non-existent",
            heading: "없는 섹션",
            excerpt: "환각 인용",
            strength: "direct" as const,
          },
          {
            documentId: firstDirectDoc.documentId,
            path: "/wrong/path/should-be-canonicalized",
            heading: firstDirectDoc.units[0].headingPath,
            excerpt: "실제 존재하는 문서 인용",
            strength: "supporting" as const,
          },
        ],
        missingQuestions: ["추가 뼈이식 비용은 어떻게 산정되나요?"],
        recommendedAction: "create-blog" as const,
        recommendedTargetPath: "/blog/implant/fake-new-slug",
        rationale: "신규 안내 글로 환자 질문을 해소할 필요가 있습니다.",
      };
    }
    return {
      subGroup: group.name,
      status: "covered" as const,
      confidence: "high" as const,
      needsClinicalReview: false,
      summary: "기존 문서에서 충분히 안내합니다.",
      evidenceCitations: [],
      missingQuestions: [],
      recommendedAction: "update-blog" as const,
      recommendedTargetPath: "/blog/implant/non-existent",
      rationale: "충분히 설명되어 있습니다.",
    };
  }),
};

const normalized = validateAndNormalizeCategoryAudit(implantBundle, mockRawAudit);
const brandItem = normalized.items.find((item) => item.subGroup === "종류/브랜드")!;
assert.equal(brandItem.status, "not-applicable", "비공백 플래그 주제는 not-applicable로 보정되어야 합니다.");
assert.equal(brandItem.recommendedAction, "no-action", "not-applicable 주제는 no-action이어야 합니다.");

const firstItem = normalized.items[0];
assert.equal(firstItem.evidenceCitations.length, 1, "존재하지 않는 환각 documentId 인용은 제거되어야 합니다.");
assert.equal(firstItem.evidenceCitations[0].path, firstDirectDoc.path, "인용 path는 실제 문서의 정규 path로 고정되어야 합니다.");
assert.equal(firstItem.recommendedTargetPath, "/treatments/implant", "신규 블로그 제안의 targetPath는 가짜 블로그 URL이 아니라 기준 페이지여야 합니다.");

const coveredWithoutDirect = normalized.items[1];
assert.equal(coveredWithoutDirect.confidence, "low", "direct 인용 없이 covered 판정된 항목은 신뢰도가 low로 강등되어야 합니다.");
assert.equal(coveredWithoutDirect.recommendedAction, "no-action", "covered 항목은 no-action으로 정규화되어야 합니다.");

// 5. 작업함 제안 페이로드 스키마 호환 검증
const fullReport = summarizeFullAudit([normalized], {
  generatedAt,
  asOfDateKst,
  model: "mock-model",
  demandStatus: "skipped",
});
const proposals = buildTaskProposals(fullReport, { maxProposals: 3, yearMonth: "202612" });
assert.equal(proposals.length, 1, "보강 가능한 1건만 제안으로 생성되어야 합니다.");
assert.doesNotThrow(() => taskProposalSchema.parse(proposals[0]), "생성된 제안은 taskProposalSchema를 통과해야 합니다.");
assert.equal(
  proposals[0].acceptanceCriteria.some((line) => line.includes("의료진 임상 검토")),
  true,
  "needsClinicalReview 항목에는 의료진 검토 완료 기준이 포함되어야 합니다.",
);

const auditMd = renderAuditMarkdown(fullReport, proposals);
assert.equal(auditMd.includes("서울본치과 콘텐츠 커버리지 경량 감사 리포트"), true);

// 6. 기존 5개 주제(24개 개념) 기준선 벤치마크 계산 검증
const baselineTruth = getBaselineConceptTruth();
assert.equal(baselineTruth.length, 24, "기준선 개념 수는 24개여야 합니다.");
const benchmarkBundles = COVERAGE_TOPIC_SPECS.map((spec) => buildBenchmarkTopicBundle(spec, snapshot));
const perfectPredictions = new Map(
  COVERAGE_TOPIC_SPECS.map((spec) => [
    spec.id,
    {
      topicSpecId: spec.id,
      concepts: spec.concepts.map((concept) => {
        const truth = baselineTruth.find((t) => t.topicSpecId === spec.id && t.conceptId === concept.id)!;
        const status = truth.provisionalStatus === "not-evaluated" ? "missing" : truth.provisionalStatus;
        return {
          conceptId: concept.id,
          status,
          confidence: "high" as const,
          summary: "기준선 회귀 검증 요약",
          evidenceCitations: [],
          reasoning: "기준선 회귀 검증 근거",
        };
      }),
    },
  ]),
);
const validDocIdsByTopic = new Map(
  benchmarkBundles.map((entry) => [
    entry.spec.id,
    new Map([
      ...entry.directDocuments.map((d) => [d.documentId, d.path] as const),
      ...entry.crossCategoryHits.map((h) => [h.documentId, h.path] as const),
    ]),
  ]),
);
const benchmarkReport = evaluateBenchmarkResults(perfectPredictions, validDocIdsByTopic, {
  generatedAt,
  model: "mock-model",
});
assert.equal(benchmarkReport.exactMatchRate, 1, "완벽 예측의 정확 일치율은 1이어야 합니다.");
assert.equal(benchmarkReport.missingRecallRate, 1, "완벽 예측의 공백 재현율은 1이어야 합니다.");
assert.equal(renderBenchmarkMarkdown(benchmarkReport).includes("100.0%"), true);

// 7. CLI --help, --bundle-only --prompts-dir 및 --apply-results 오프라인 실행 검증
const stamp = Date.now();
const tempOut = resolve(`.tmp/coverage-audit/verify-bundle-${stamp}.json`);
const tempPromptsDir = resolve(`.tmp/coverage-audit/verify-prompts-${stamp}`);
const tempResults = resolve(`.tmp/coverage-audit/verify-results-${stamp}.json`);
const tempApplyOut = resolve(`.tmp/coverage-audit/verify-apply-${stamp}.json`);
const tempApplyMd = tempApplyOut.replace(/\.json$/, ".md");
const latestJsonPath = resolve(".tmp/coverage-audit/latest.json");
const latestMdPath = resolve(".tmp/coverage-audit/latest.md");
const prevLatestJson = existsSync(latestJsonPath) ? readFileSync(latestJsonPath, "utf8") : null;
const prevLatestMd = existsSync(latestMdPath) ? readFileSync(latestMdPath, "utf8") : null;
try {
  const helpOut = execFileSync(process.execPath, ["--import", "tsx", "scripts/agent-coverage.ts", "--help"], {
    encoding: "utf8",
  });
  assert.equal(helpOut.includes("pnpm agent:coverage"), true);

  const cliOut = execFileSync(
    process.execPath,
    [
      "--import", "tsx", "scripts/agent-coverage.ts",
      "--category", "implant", "--bundle-only", "--skip-demand",
      "--output", tempOut, "--prompts-dir", tempPromptsDir,
    ],
    { encoding: "utf8" },
  );
  const parsed = JSON.parse(cliOut.trim()) as { mode: string; categories: string[]; promptFiles?: string[] };
  assert.equal(parsed.mode, "bundle-only");
  assert.deepEqual(parsed.categories, ["implant"]);
  assert.equal(existsSync(tempOut), true, "--bundle-only 출력 파일이 생성되어야 합니다.");
  assert.equal(parsed.promptFiles?.length, 1, "--prompts-dir에 카테고리 프롬프트 파일이 생성되어야 합니다.");

  writeFileSync(tempResults, JSON.stringify([mockRawAudit], null, 2));
  const applyOut = execFileSync(
    process.execPath,
    [
      "--import", "tsx", "scripts/agent-coverage.ts",
      "--apply-results", tempResults, "--bundle", tempOut,
      "--propose-check", "--output", tempApplyOut,
    ],
    { encoding: "utf8" },
  );
  const applyParsed = JSON.parse(applyOut.trim()) as { mode: string; proposalCount: number };
  assert.equal(applyParsed.mode, "apply-results");
  assert.equal(applyParsed.proposalCount, 1);
  assert.equal(existsSync(tempApplyOut) && existsSync(tempApplyMd), true, "--apply-results 리포트 파일이 생성되어야 합니다.");
} finally {
  for (const target of [tempOut, tempPromptsDir, tempResults, tempApplyOut, tempApplyMd]) {
    if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  }
  if (prevLatestJson !== null) writeFileSync(latestJsonPath, prevLatestJson);
  if (prevLatestMd !== null) writeFileSync(latestMdPath, prevLatestMd);
}

console.log(JSON.stringify({
  ok: true,
  categories: bundles.length,
  totalSubGroups,
  publishedDocuments: snapshot.documents.length,
  benchmarkConcepts: baselineTruth.length,
  verifiedProposalKey: proposals[0].proposalKey,
}, null, 2));
