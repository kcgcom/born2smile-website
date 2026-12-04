import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateVercelIgnoreBuild,
  isIgnoredBuildPath,
} from "../scripts/vercel-ignore-build.mjs";

test("문서·스킬·지침·마이그레이션 경로만 빌드 생략 대상으로 분류한다", () => {
  const ignored = [
    "AGENTS.md",
    "app/AGENTS.md",
    "app/(public)/blog/AGENTS.md",
    "CLAUDE.md",
    "README.md",
    "lib/blog/category-hubs/README.md",
    "DESIGN.md",
    ".agents/skills/dental-content/SKILL.md",
    "docs/blog-workflow.md",
    "docs/marketing/compliance.md",
    "supabase/migrations/026_blog_content_revisions.sql",
  ];

  for (const filePath of ignored) {
    assert.equal(isIgnoredBuildPath(filePath), true, `${filePath}는 무시 대상이어야 함`);
  }

  const buildRelevant = [
    "app/(public)/page.tsx",
    "components/ui/Header.tsx",
    "lib/constants.ts",
    "lib/treatments.ts",
    "public/images/og-image.jpg",
    "package.json",
    "pnpm-lock.yaml",
    "next.config.ts",
    "vercel.json",
    "scripts/vercel-ignore-build.mjs",
    "tests/header.spec.ts",
    "sentry-options.ts",
    "",
  ];

  for (const filePath of buildRelevant) {
    assert.equal(isIgnoredBuildPath(filePath), false, `${filePath}는 빌드 대상이어야 함`);
  }
});

test("무시 대상 파일만 변경되면 빌드를 건너뛴다", () => {
  const result = evaluateVercelIgnoreBuild({
    previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
    currentSha: "1f214be000000000000000000000000000000000",
    commitExists: () => true,
    getChangedFiles: () => [
      ".agents/skills/dental-content/SKILL.md",
      ".agents/skills/sentry-monitoring/SKILL.md",
      "AGENTS.md",
      "CLAUDE.md",
    ],
  });

  assert.equal(result.skip, true);
});

test("무시 대상과 앱 코드가 함께 변경되면 빌드를 진행한다", () => {
  const result = evaluateVercelIgnoreBuild({
    previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
    currentSha: "abcdef1000000000000000000000000000000000",
    commitExists: () => true,
    getChangedFiles: () => [
      "AGENTS.md",
      "app/(public)/page.tsx",
    ],
  });

  assert.equal(result.skip, false);
});

test("이전 SHA 누락·동일 SHA·shallow clone 누락·빈 변경·git 오류 시 안전하게 빌드를 진행한다", () => {
  assert.equal(
    evaluateVercelIgnoreBuild({ previousSha: "" }).skip,
    false,
  );

  assert.equal(
    evaluateVercelIgnoreBuild({
      previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
      currentSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
    }).skip,
    false,
  );

  assert.equal(
    evaluateVercelIgnoreBuild({
      previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
      currentSha: "1f214be000000000000000000000000000000000",
      commitExists: () => false,
    }).skip,
    false,
  );

  assert.equal(
    evaluateVercelIgnoreBuild({
      previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
      currentSha: "1f214be000000000000000000000000000000000",
      commitExists: () => true,
      getChangedFiles: () => [],
    }).skip,
    false,
  );

  assert.equal(
    evaluateVercelIgnoreBuild({
      previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
      currentSha: "1f214be000000000000000000000000000000000",
      commitExists: () => true,
      getChangedFiles: () => {
        throw new Error("git diff failed");
      },
    }).skip,
    false,
  );
});
