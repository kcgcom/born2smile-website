// =============================================================
// dev / build / dev:live 공용 스냅샷 오케스트레이터
// 독립 스냅샷은 병렬 실행하고, posts-snapshot 의존 스크립트는
// 블로그 스냅샷 완료 직후 병렬 실행한다.
// 실행: node --import tsx scripts/prepare-snapshots.ts --mode=dev|build|dev-live
// =============================================================

import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

type SnapshotMode = "dev" | "build" | "dev-live";

interface ScriptTask {
  script: string;
  args?: string[];
  env?: Record<string, string>;
}

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const activeChildren = new Set<ChildProcess>();
const activePromises = new Set<Promise<void>>();
let aborted = false;

function parseMode(argv: string[]): SnapshotMode {
  const modeArg = argv.find((arg) => arg.startsWith("--mode="))?.slice("--mode=".length);
  if (modeArg === "dev" || modeArg === "build" || modeArg === "dev-live") {
    return modeArg;
  }
  throw new Error(`Invalid or missing --mode flag (expected dev|build|dev-live, got ${modeArg ?? "none"})`);
}

function abortActiveChildren() {
  if (aborted) return;
  aborted = true;
  for (const child of activeChildren) {
    if (!child.killed && child.exitCode === null) {
      child.kill();
    }
  }
}

function runTsxScript({ script, args = [], env }: ScriptTask): Promise<void> {
  if (aborted) return Promise.resolve();
  const scriptPath = path.resolve(SCRIPTS_DIR, script);
  const promise = new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", scriptPath, ...args], {
      stdio: "inherit",
      env: env ? { ...process.env, ...env } : process.env,
    });
    activeChildren.add(child);
    child.on("error", (error) => {
      activeChildren.delete(child);
      reject(error);
    });
    child.on("close", (code, signal) => {
      activeChildren.delete(child);
      if (code === 0 || aborted) {
        resolve();
        return;
      }
      reject(
        new Error(
          signal
            ? `${script} terminated by signal ${signal}`
            : `${script} exited with code ${code ?? 1}`,
        ),
      );
    });
  });
  activePromises.add(promise);
  void promise.finally(() => activePromises.delete(promise)).catch(() => {});
  return promise;
}

async function runBlogChain(required: boolean): Promise<void> {
  await runTsxScript({
    script: "generate-blog-snapshot.ts",
    env: required ? { BLOG_SNAPSHOT_REQUIRED: "true" } : undefined,
  });
  if (aborted) return;
  await Promise.all([
    runTsxScript({ script: "generate-blog-meta.ts" }),
    runTsxScript({ script: "generate-dev-manifest.ts" }),
  ]);
}

async function main() {
  const mode = parseMode(process.argv.slice(2));
  const onSignal = (signal: NodeJS.Signals) => {
    console.error(`[prepare-snapshots] received ${signal}, stopping active snapshot scripts...`);
    abortActiveChildren();
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);

  const tasks: Promise<void>[] = [
    runBlogChain(mode === "build"),
    runTsxScript({ script: "generate-research-snapshot.ts" }),
    runTsxScript({ script: "generate-keyword-taxonomy-snapshot.ts" }),
  ];

  if (mode === "build") {
    tasks.unshift(
      runTsxScript({
        script: "generate-site-config-snapshot.ts",
        args: ["--force", "--required"],
      }),
    );
  } else if (mode === "dev") {
    tasks.unshift(
      runTsxScript({ script: "generate-site-config-snapshot.ts" }),
    );
  }

  let firstError: unknown = null;
  const tracked = tasks.map((task) =>
    task.catch((error) => {
      if (firstError === null) firstError = error;
      abortActiveChildren();
    }),
  );

  await Promise.allSettled(tracked);
  if (activePromises.size > 0) {
    await Promise.allSettled([...activePromises]);
  }
  process.off("SIGINT", onSignal);
  process.off("SIGTERM", onSignal);

  if (firstError !== null) throw firstError;
  if (aborted) process.exit(1);
}

main().catch((error) => {
  console.error("[prepare-snapshots]", error instanceof Error ? error.message : error);
  process.exit(1);
});
