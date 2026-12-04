import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateVercelIgnoreBuild,
  isIgnoredBuildPath,
} from "../scripts/vercel-ignore-build.mjs";

test("비배포 경로(문서·스킬·지침·테스트·supabase)만 빌드 생략 대상으로 분류한다", () => {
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
    "supabase/config.toml",
    "tests/header.spec.ts",
    "tests/vercel-ignore-build.test.ts",
    "playwright.config.ts",
    "playwright.production.config.ts",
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
    "scripts/prepare-snapshots.ts",
    "sentry-options.ts",
    "",
  ];

  for (const filePath of buildRelevant) {
    assert.equal(isIgnoredBuildPath(filePath), false, `${filePath}는 빌드 대상이어야 함`);
  }
});

test("main이 아닌 브랜치나 preview 환경에서는 변경 파일과 무관하게 빌드를 건너뛴다", () => {
  assert.equal(
    evaluateVercelIgnoreBuild({
      vercelEnv: "preview",
      branch: "claude/project-thread-k1xe12",
      previousSha: "",
    }).skip,
    true,
  );

  assert.equal(
    evaluateVercelIgnoreBuild({
      vercelEnv: "production",
      branch: "feat/new-page",
      previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
      commitExists: () => true,
      getChangedFiles: () => ["app/(public)/page.tsx"],
    }).skip,
    true,
  );
});

test("main 운영 배포에서 비배포 파일만 변경되면 빌드를 건너뛴다", () => {
  const result = evaluateVercelIgnoreBuild({
    vercelEnv: "production",
    branch: "main",
    previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
    currentSha: "1f214be000000000000000000000000000000000",
    commitExists: () => true,
    getChangedFiles: () => [
      ".agents/skills/dental-content/SKILL.md",
      "AGENTS.md",
      "tests/header.spec.ts",
      "supabase/migrations/027_indexnow_runs.sql",
    ],
  });

  assert.equal(result.skip, true);
});

test("main 운영 배포에서 비배포 파일과 앱 코드가 함께 변경되면 빌드를 진행한다", () => {
  const result = evaluateVercelIgnoreBuild({
    vercelEnv: "production",
    branch: "main",
    previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
    currentSha: "abcdef1000000000000000000000000000000000",
    commitExists: () => true,
    getChangedFiles: () => [
      "AGENTS.md",
      "tests/header.spec.ts",
      "app/(public)/page.tsx",
    ],
  });

  assert.equal(result.skip, false);
});

test("main에서 이전 SHA 누락·동일 SHA·shallow clone 누락·빈 변경·git 오류 시 안전하게 빌드를 진행한다", () => {
  assert.equal(
    evaluateVercelIgnoreBuild({
      vercelEnv: "production",
      branch: "main",
      previousSha: "",
    }).skip,
    false,
  );

  assert.equal(
    evaluateVercelIgnoreBuild({
      vercelEnv: "production",
      branch: "main",
      previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
      currentSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
    }).skip,
    false,
  );

  assert.equal(
    evaluateVercelIgnoreBuild({
      vercelEnv: "production",
      branch: "main",
      previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
      currentSha: "1f214be000000000000000000000000000000000",
      commitExists: () => false,
    }).skip,
    false,
  );

  assert.equal(
    evaluateVercelIgnoreBuild({
      vercelEnv: "production",
      branch: "main",
      previousSha: "1e8a6360f2bd7ae9a2e73062e7756b1c86c5a072",
      currentSha: "1f214be000000000000000000000000000000000",
      commitExists: () => true,
      getChangedFiles: () => [],
    }).skip,
    false,
  );

  assert.equal(
    evaluateVercelIgnoreBuild({
      vercelEnv: "production",
      branch: "main",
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
