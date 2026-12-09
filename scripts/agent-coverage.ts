import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { KEYWORD_CATEGORY_SLUGS, type KeywordCategorySlug } from "../lib/admin-naver-datalab-keywords";
import { BLOG_POSTS_SNAPSHOT } from "../lib/blog/generated/posts-snapshot";
import type { BlogPost } from "../lib/blog/types";
import { COVERAGE_TOPIC_SPECS } from "../lib/content-coverage/topic-specs";
import { getTodayKST } from "../lib/date";
import { validateBaseUrl } from "./agent/context";
import {
  benchmarkTopicResponseSchema,
  buildBenchmarkPrompt,
  buildBenchmarkTopicBundle,
  buildCategoryAuditBundle,
  buildCategoryAuditPrompt,
  buildTaskProposals,
  callGeminiJson,
  categoryAuditResponseSchema,
  createSiteEvidenceSnapshot,
  DEFAULT_GEMINI_MODEL,
  evaluateBenchmarkResults,
  extractDemandByTopic,
  parseCategoryArg,
  renderAuditMarkdown,
  renderBenchmarkMarkdown,
  summarizeFullAudit,
  validateAndNormalizeCategoryAudit,
  type CategoryAuditBundle,
  type CategoryAuditReport,
  type FullCoverageAuditReport,
  type TaskProposalPayload,
  type TopicDemandSignal,
} from "./agent/coverage-audit";

const HELP = `사용법: pnpm agent:coverage [옵션]

모드 (하나 선택):
  --all                   9개 택소노미 카테고리(59개 서브그룹) 전체 평가
  --category <slug,...>   지정 카테고리만 평가 (예: implant 또는 implant,orthodontics)
                          허용: ${KEYWORD_CATEGORY_SLUGS.join(", ")}
  --benchmark             기존 5개 주제(24개 개념) 사람 검토 기준선 대비 정확도 벤치마크
  --apply-results <json>  에이전트가 평가한 결과 JSON을 검증·정규화해 리포트 생성 (--bundle 필수)

실행 옵션:
  --bundle-only           Gemini API 호출 없이 원문·키워드 번들 JSON만 저장
  --prompts-dir <dir>     --bundle-only 시 카테고리별 프롬프트 .txt 파일도 함께 저장
  --bundle <path.json>    --apply-results 시 참조할 번들 JSON 경로
  --model <name>          Gemini 모델명 또는 기록용 평가자명 (기본: ${DEFAULT_GEMINI_MODEL})
  --output <path.json>    결과 JSON 경로 (기본: .tmp/coverage-audit/...)
  --skip-demand           월간 검색량 스냅샷 API 조회 생략 (로컬 스냅샷만 사용)
  --base-url <origin>     검색량 조회 및 --propose 전송 대상 (기본: http://localhost:3000)

작업함 제안 옵션 (기본은 리포트만 생성):
  --propose-check         작업함 제안 페이로드만 생성·검증하고 외부 전송하지 않음
  --propose               우선순위 상위 공백 항목을 /api/admin/content-tasks(승인 대기)로 등록
  --max-proposals <N>     작업함 등록 최대 건수 1~15 (기본: 5)

환경변수:
  GEMINI_API_KEY          LLM 평가 시 필요 (--bundle-only에서는 불필요)
  AGENT_CONTENT_SECRET    검색량 조회(선택) 및 --propose 전송 시 필요`;

function loadEnvSafely() {
  for (const name of [".env.local", ".env"]) {
    if (existsSync(name)) loadEnvFile(name);
  }
}

function resolveSafeOutputPath(rawPath: string | undefined, prefix: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const output = resolve(rawPath ?? `.tmp/coverage-audit/${prefix}-${stamp}.json`);
  const rel = relative(process.cwd(), output);
  if (isAbsolute(rel) || rel.startsWith("..") || !output.endsWith(".json") || existsSync(output)) {
    throw new Error("출력 경로는 작업 폴더 안의 새 .json 파일이어야 합니다.");
  }
  return output;
}

function resolveSafeDirPath(rawDir: string): string {
  const target = resolve(rawDir);
  const rel = relative(process.cwd(), target);
  if (isAbsolute(rel) || rel.startsWith("..")) {
    throw new Error("디렉터리 경로는 작업 폴더 내부여야 합니다.");
  }
  return target;
}

function resolveSafeExistingJsonPath(rawPath: string): string {
  const target = resolve(rawPath);
  const rel = relative(process.cwd(), target);
  if (isAbsolute(rel) || rel.startsWith("..") || !target.endsWith(".json") || !existsSync(target)) {
    throw new Error(`작업 폴더 안의 기존 .json 파일을 찾을 수 없습니다: ${rawPath}`);
  }
  return target;
}

async function fetchDemandSnapshot(
  baseUrl: string,
  token: string | undefined,
): Promise<{ status: "ready" | "unavailable"; map: Map<string, TopicDemandSignal> }> {
  if (!token) return { status: "unavailable", map: new Map() };
  try {
    const origin = validateBaseUrl(baseUrl);
    const response = await fetch(`${origin}/api/admin/naver-datalab/trend-summary?mode=volume&period=3m&detail=short`, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    if (!response.ok) return { status: "unavailable", map: new Map() };
    const payload: unknown = await response.json();
    const map = extractDemandByTopic(payload);
    return { status: map.size > 0 ? "ready" : "unavailable", map };
  } catch {
    return { status: "unavailable", map: new Map() };
  }
}

async function submitProposals(
  proposals: TaskProposalPayload[],
  baseUrl: string,
  token: string,
): Promise<Array<{ proposalKey: string; status: "created" | "replayed" | "conflict" | "error"; id?: string; reviewUrl?: string; httpStatus?: number }>> {
  const origin = validateBaseUrl(baseUrl);
  const results: Array<{ proposalKey: string; status: "created" | "replayed" | "conflict" | "error"; id?: string; reviewUrl?: string; httpStatus?: number }> = [];
  for (const proposal of proposals) {
    try {
      const response = await fetch(`${origin}/api/admin/content-tasks`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(proposal),
      });
      if (response.status === 409) {
        results.push({ proposalKey: proposal.proposalKey, status: "conflict", httpStatus: 409 });
        continue;
      }
      if (!response.ok) {
        results.push({ proposalKey: proposal.proposalKey, status: "error", httpStatus: response.status });
        continue;
      }
      const payload = await response.json() as {
        replayed?: boolean;
        reviewUrl?: string;
        data?: { id?: string };
      };
      results.push({
        proposalKey: proposal.proposalKey,
        status: payload.replayed ? "replayed" : "created",
        id: payload.data?.id,
        reviewUrl: payload.reviewUrl,
        httpStatus: response.status,
      });
    } catch {
      results.push({ proposalKey: proposal.proposalKey, status: "error" });
    }
  }
  return results;
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv.includes("--help")) {
    console.log(HELP);
    return;
  }

  const flags = new Set<string>();
  const values = new Map<string, string>();
  const booleanFlags = new Set(["--all", "--benchmark", "--bundle-only", "--skip-demand", "--propose", "--propose-check"]);
  const valueFlags = new Set(["--category", "--model", "--output", "--base-url", "--max-proposals", "--prompts-dir", "--apply-results", "--bundle"]);

  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    if (booleanFlags.has(raw)) {
      flags.add(raw);
      continue;
    }
    const [key, ...inline] = raw.split("=");
    if (!valueFlags.has(key) || values.has(key)) {
      throw new Error(`알 수 없거나 중복된 옵션입니다: ${raw}. --help를 확인하세요.`);
    }
    const value = inline.length > 0 ? inline.join("=") : argv[++i];
    if (!value || value.startsWith("--")) {
      throw new Error(`${key} 옵션의 값이 필요합니다.`);
    }
    values.set(key, value);
  }

  const isBenchmark = flags.has("--benchmark");
  const isAll = flags.has("--all");
  const rawCategory = values.get("--category");
  const applyResultsPath = values.get("--apply-results");
  const modeCount = [isBenchmark, isAll, Boolean(rawCategory), Boolean(applyResultsPath)].filter(Boolean).length;
  if (modeCount !== 1) {
    throw new Error("--all, --category, --benchmark, --apply-results 중 정확히 하나를 지정하세요.");
  }

  const bundleOnly = flags.has("--bundle-only");
  const promptsDirRaw = values.get("--prompts-dir");
  const bundleInputPath = values.get("--bundle");
  const propose = flags.has("--propose");
  const proposeCheck = flags.has("--propose-check");
  if (promptsDirRaw && !bundleOnly) {
    throw new Error("--prompts-dir는 --bundle-only와 함께 사용해야 합니다.");
  }
  if (applyResultsPath && !bundleInputPath) {
    throw new Error("--apply-results 모드에서는 --bundle <번들.json>이 필요합니다.");
  }
  if (applyResultsPath && bundleOnly) {
    throw new Error("--apply-results와 --bundle-only는 함께 사용할 수 없습니다.");
  }
  if (bundleOnly && (propose || proposeCheck)) {
    throw new Error("--bundle-only는 --propose / --propose-check와 함께 사용할 수 없습니다.");
  }
  if (isBenchmark && (propose || proposeCheck)) {
    throw new Error("--benchmark 모드에서는 --propose를 사용할 수 없습니다.");
  }

  const maxProposals = Number(values.get("--max-proposals") ?? "5");
  if (!Number.isInteger(maxProposals) || maxProposals < 1 || maxProposals > 15) {
    throw new Error("--max-proposals는 1~15 사이의 정수여야 합니다.");
  }

  const model = values.get("--model") ?? DEFAULT_GEMINI_MODEL;
  const baseUrl = validateBaseUrl(values.get("--base-url") ?? "http://localhost:3000");
  const generatedAt = new Date().toISOString();
  const asOfDateKst = getTodayKST();

  if (!bundleOnly || !flags.has("--skip-demand")) {
    loadEnvSafely();
  }

  if (applyResultsPath) {
    const safeBundlePath = resolveSafeExistingJsonPath(bundleInputPath!);
    const safeResultsPath = resolveSafeExistingJsonPath(applyResultsPath);
    const bundlePayload = JSON.parse(readFileSync(safeBundlePath, "utf8")) as {
      asOfDateKst?: string;
      demandStatus?: FullCoverageAuditReport["demandStatus"];
      bundles?: CategoryAuditBundle[];
    };
    if (!Array.isArray(bundlePayload.bundles) || bundlePayload.bundles.length === 0) {
      throw new Error("번들 JSON에 bundles 배열이 없습니다.");
    }
    const rawResultsJson: unknown = JSON.parse(readFileSync(safeResultsPath, "utf8"));
    const rawItems = Array.isArray(rawResultsJson) ? rawResultsJson : [rawResultsJson];
    const parsedByCategory = new Map<string, ReturnType<typeof categoryAuditResponseSchema.parse>>();
    for (const item of rawItems) {
      const parsed = categoryAuditResponseSchema.parse(item);
      parsedByCategory.set(parsed.category, parsed);
    }

    const categoryReports: CategoryAuditReport[] = [];
    for (const bundle of bundlePayload.bundles) {
      const matched = parsedByCategory.get(bundle.category);
      if (!matched) {
        throw new Error(`결과 JSON에 카테고리 평가가 누락되었습니다: ${bundle.category}`);
      }
      categoryReports.push(validateAndNormalizeCategoryAudit(bundle, matched));
    }

    const reportModel = values.get("--model") ?? "antigravity-agent (bundle-only)";
    const fullReport = summarizeFullAudit(categoryReports, {
      generatedAt,
      asOfDateKst: bundlePayload.asOfDateKst ?? asOfDateKst,
      model: reportModel,
      demandStatus: bundlePayload.demandStatus ?? "skipped",
    });
    const proposals = (propose || proposeCheck)
      ? buildTaskProposals(fullReport, { maxProposals })
      : undefined;

    let proposalResults: Awaited<ReturnType<typeof submitProposals>> | undefined;
    if (propose && proposals && proposals.length > 0) {
      const agentToken = process.env.AGENT_CONTENT_SECRET;
      if (!agentToken) throw new Error("--propose 실행에는 AGENT_CONTENT_SECRET이 필요합니다.");
      proposalResults = await submitProposals(proposals, baseUrl, agentToken);
    }

    const outputJson = resolveSafeOutputPath(values.get("--output"), "audit");
    mkdirSync(dirname(outputJson), { recursive: true });
    const markdown = renderAuditMarkdown(fullReport, proposals);
    const outputMd = outputJson.replace(/\.json$/, ".md");
    writeFileSync(outputJson, `${JSON.stringify({ ...fullReport, proposals, proposalResults }, null, 2)}\n`, { flag: "wx" });
    writeFileSync(outputMd, markdown, { flag: "wx" });
    writeFileSync(resolve(".tmp/coverage-audit/latest.json"), `${JSON.stringify({ ...fullReport, proposals, proposalResults }, null, 2)}\n`);
    writeFileSync(resolve(".tmp/coverage-audit/latest.md"), markdown);

    console.log(JSON.stringify({
      mode: "apply-results",
      model: reportModel,
      asOfDateKst: fullReport.asOfDateKst,
      demandStatus: fullReport.demandStatus,
      summary: fullReport.summary,
      proposalCount: proposals?.length ?? 0,
      proposalResults,
      outputJson: relative(process.cwd(), outputJson),
      outputMd: relative(process.cwd(), outputMd),
    }));
    return;
  }

  const posts = BLOG_POSTS_SNAPSHOT as unknown as BlogPost[];
  const snapshot = createSiteEvidenceSnapshot(posts, generatedAt, asOfDateKst);

  if (isBenchmark) {
    const bundles = COVERAGE_TOPIC_SPECS.map((spec) => buildBenchmarkTopicBundle(spec, snapshot));
    const outputJson = resolveSafeOutputPath(values.get("--output"), "benchmark");
    mkdirSync(dirname(outputJson), { recursive: true });

    if (bundleOnly) {
      writeFileSync(outputJson, `${JSON.stringify({ generatedAt, asOfDateKst, bundles }, null, 2)}\n`, { flag: "wx" });
      let promptFiles: string[] | undefined;
      if (promptsDirRaw) {
        const promptsDir = resolveSafeDirPath(promptsDirRaw);
        mkdirSync(promptsDir, { recursive: true });
        promptFiles = bundles.map((entry) => {
          const filePath = join(promptsDir, `prompt-bench-${entry.spec.id}.txt`);
          writeFileSync(filePath, buildBenchmarkPrompt(entry.spec, entry.directDocuments, entry.crossCategoryHits));
          return relative(process.cwd(), filePath);
        });
      }
      console.log(JSON.stringify({ mode: "benchmark-bundle", topics: bundles.length, output: relative(process.cwd(), outputJson), promptFiles }));
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("GEMINI_API_KEY가 설정되지 않았습니다.");

    const predictions = new Map<string, ReturnType<typeof benchmarkTopicResponseSchema.parse>>();
    const validDocMaps = new Map<string, Map<string, string>>();

    for (const entry of bundles) {
      const validDocs = new Map<string, string>();
      for (const doc of entry.directDocuments) validDocs.set(doc.documentId, doc.path);
      for (const hit of entry.crossCategoryHits) validDocs.set(hit.documentId, hit.path);
      validDocMaps.set(entry.spec.id, validDocs);

      const prompt = buildBenchmarkPrompt(entry.spec, entry.directDocuments, entry.crossCategoryHits);
      const response = await callGeminiJson({
        prompt,
        schema: benchmarkTopicResponseSchema,
        apiKey,
        model,
      });
      predictions.set(entry.spec.id, response);
    }

    const report = evaluateBenchmarkResults(predictions, validDocMaps, { generatedAt, model });
    const markdown = renderBenchmarkMarkdown(report);
    const outputMd = outputJson.replace(/\.json$/, ".md");
    writeFileSync(outputJson, `${JSON.stringify(report, null, 2)}\n`, { flag: "wx" });
    writeFileSync(outputMd, markdown, { flag: "wx" });
    writeFileSync(resolve(".tmp/coverage-audit/latest-benchmark.json"), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(resolve(".tmp/coverage-audit/latest-benchmark.md"), markdown);

    console.log(JSON.stringify({
      mode: "benchmark",
      model,
      totalConcepts: report.totalConcepts,
      exactMatches: report.exactMatches,
      exactMatchRate: report.exactMatchRate,
      missingRecallRate: report.missingRecallRate,
      overestimatedCount: report.overestimatedCount,
      underestimatedCount: report.underestimatedCount,
      outputJson: relative(process.cwd(), outputJson),
      outputMd: relative(process.cwd(), outputMd),
    }));
    return;
  }

  const categories: KeywordCategorySlug[] = isAll ? [...KEYWORD_CATEGORY_SLUGS] : parseCategoryArg(rawCategory!);
  let demandStatus: "ready" | "skipped" | "unavailable" = "skipped";
  let demandMap = new Map<string, TopicDemandSignal>();

  if (!flags.has("--skip-demand")) {
    const demand = await fetchDemandSnapshot(baseUrl, process.env.AGENT_CONTENT_SECRET);
    demandStatus = demand.status;
    demandMap = demand.map;
  }

  const bundles = categories.map((category) =>
    buildCategoryAuditBundle(category, snapshot, { demandByTopic: demandMap, asOfDateKst }),
  );

  const outputJson = resolveSafeOutputPath(values.get("--output"), bundleOnly ? "bundle" : "audit");
  mkdirSync(dirname(outputJson), { recursive: true });

  if (bundleOnly) {
    writeFileSync(outputJson, `${JSON.stringify({ generatedAt, asOfDateKst, demandStatus, bundles }, null, 2)}\n`, { flag: "wx" });
    let promptFiles: string[] | undefined;
    if (promptsDirRaw) {
      const promptsDir = resolveSafeDirPath(promptsDirRaw);
      mkdirSync(promptsDir, { recursive: true });
      promptFiles = bundles.map((bundle) => {
        const filePath = join(promptsDir, `prompt-${bundle.category}.txt`);
        writeFileSync(filePath, buildCategoryAuditPrompt(bundle));
        return relative(process.cwd(), filePath);
      });
    }
    console.log(JSON.stringify({
      mode: "bundle-only",
      categories: bundles.map((item) => item.category),
      subGroupCount: bundles.reduce((sum, item) => sum + item.subGroups.length, 0),
      demandStatus,
      output: relative(process.cwd(), outputJson),
      promptFiles,
    }));
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY가 설정되지 않았습니다.");

  const categoryReports: CategoryAuditReport[] = [];
  for (const bundle of bundles) {
    const prompt = buildCategoryAuditPrompt(bundle);
    const raw = await callGeminiJson({
      prompt,
      schema: categoryAuditResponseSchema,
      apiKey,
      model,
    });
    categoryReports.push(validateAndNormalizeCategoryAudit(bundle, raw));
  }

  const fullReport = summarizeFullAudit(categoryReports, { generatedAt, asOfDateKst, model, demandStatus });
  const proposals = (propose || proposeCheck)
    ? buildTaskProposals(fullReport, { maxProposals })
    : undefined;

  let proposalResults: Awaited<ReturnType<typeof submitProposals>> | undefined;
  if (propose && proposals && proposals.length > 0) {
    const agentToken = process.env.AGENT_CONTENT_SECRET;
    if (!agentToken) throw new Error("--propose 실행에는 AGENT_CONTENT_SECRET이 필요합니다.");
    proposalResults = await submitProposals(proposals, baseUrl, agentToken);
  }

  const markdown = renderAuditMarkdown(fullReport, proposals);
  const outputMd = outputJson.replace(/\.json$/, ".md");

  writeFileSync(outputJson, `${JSON.stringify({ ...fullReport, proposals, proposalResults }, null, 2)}\n`, { flag: "wx" });
  writeFileSync(outputMd, markdown, { flag: "wx" });
  writeFileSync(resolve(".tmp/coverage-audit/latest.json"), `${JSON.stringify({ ...fullReport, proposals, proposalResults }, null, 2)}\n`);
  writeFileSync(resolve(".tmp/coverage-audit/latest.md"), markdown);

  console.log(JSON.stringify({
    mode: "audit",
    model,
    asOfDateKst,
    demandStatus,
    summary: fullReport.summary,
    proposalCount: proposals?.length ?? 0,
    proposalResults,
    outputJson: relative(process.cwd(), outputJson),
    outputMd: relative(process.cwd(), outputMd),
  }));
}

void main().catch((error) => {
  const message = error instanceof Error ? error.message : "커버리지 감사 실행에 실패했습니다.";
  console.error(message);
  process.exitCode = 1;
});
