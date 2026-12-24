import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateEnvStatus } from "../lib/env-status";
import { ENV_STATUS_ONLY_VARIABLES, ENV_VALUE_VARIABLES } from "../lib/dev-data";

const ALL_ENV_VARIABLES = [...ENV_VALUE_VARIABLES, ...ENV_STATUS_ONLY_VARIABLES];

function buildFullLocalEnv(): Record<string, string> {
  const env: Record<string, string> = {
    GOOGLE_APPLICATION_CREDENTIALS: "C:/local/adc.json",
  };
  for (const variable of ALL_ENV_VARIABLES) {
    if (!variable.vercelOnly && variable.key !== "GOOGLE_SERVICE_ACCOUNT_KEY") {
      env[variable.key] = "configured-value";
    }
  }
  return env;
}

function buildFullProductionEnv(): Record<string, string> {
  const env: Record<string, string> = {
    VERCEL: "1",
    VERCEL_ENV: "production",
  };
  for (const variable of ALL_ENV_VARIABLES) {
    if (variable.key !== "GOOGLE_SERVICE_ACCOUNT_KEY" && variable.key !== "GLOBAL_CONFIG") {
      env[variable.key] = "configured-value";
    }
  }
  return env;
}

test("로컬 개발 환경에서는 운영 전용 키와 로컬 ADC 대체 키를 누락으로 보지 않는다", () => {
  const result = evaluateEnvStatus(buildFullLocalEnv());
  const expectedVercelOnlyCount = ALL_ENV_VARIABLES.filter((v) => v.vercelOnly).length;

  assert.equal(result.runtime.environment, "local");
  assert.equal(result.runtime.label, "로컬 개발");
  assert.equal(result.summary.missingRequired, 0);
  assert.equal(result.summary.missingOptional, 0);
  assert.equal(result.summary.applicableConfigured, result.summary.applicableTotal);
  assert.equal(result.summary.satisfied, 1);
  assert.equal(result.summary.notApplicable, expectedVercelOnlyCount);
  assert.equal(
    result.variables.filter((v) => v.vercelOnly).every((v) => v.status === "not-applicable"),
    true,
  );

  const serviceAccount = result.variables.find((v) => v.key === "GOOGLE_SERVICE_ACCOUNT_KEY")!;
  assert.equal(serviceAccount.status, "satisfied");
  assert.equal(serviceAccount.statusNote, "로컬 ADC 사용 중");

  const gcpProject = result.variables.find((v) => v.key === "GCP_PROJECT_ID")!;
  assert.equal(gcpProject.status, "not-applicable");
  assert.equal(gcpProject.statusNote, "운영 전용 · 로컬 ADC");

  const webhookSecret = result.variables.find((v) => v.key === "DATABASE_WEBHOOK_SECRET")!;
  assert.equal(webhookSecret.status, "not-applicable");
  assert.equal(webhookSecret.statusNote, "운영 전용");
});

test("Vercel 운영 환경에서는 WIF와 운영 Global Config로 대체된 키를 충족 상태로 표시한다", () => {
  const result = evaluateEnvStatus(buildFullProductionEnv());

  assert.equal(result.runtime.environment, "production");
  assert.equal(result.runtime.label, "Vercel 운영");
  assert.equal(result.summary.missingRequired, 0);
  assert.equal(result.summary.missingOptional, 0);
  assert.equal(result.summary.notApplicable, 0);
  assert.equal(result.summary.satisfied, 2);
  assert.equal(result.summary.applicableConfigured, result.summary.applicableTotal);

  const serviceAccount = result.variables.find((v) => v.key === "GOOGLE_SERVICE_ACCOUNT_KEY")!;
  assert.equal(serviceAccount.status, "satisfied");
  assert.equal(serviceAccount.statusNote, "WIF 사용 중");

  const fallbackGlobalConfig = result.variables.find((v) => v.key === "GLOBAL_CONFIG")!;
  assert.equal(fallbackGlobalConfig.status, "satisfied");
  assert.equal(fallbackGlobalConfig.statusNote, "운영 연결 사용 중");

  const cronSecret = result.variables.find((v) => v.key === "CRON_SECRET")!;
  assert.equal(cronSecret.required, true);
  assert.equal(cronSecret.status, "configured");
});

test("Vercel 운영에서 WIF 일부만 설정되거나 CRON_SECRET이 빠지면 필수 누락으로 감지한다", () => {
  const env = buildFullProductionEnv();
  delete env.CRON_SECRET;
  delete env.GCP_WORKLOAD_IDENTITY_POOL_ID;
  delete env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID;

  const result = evaluateEnvStatus(env);

  assert.equal(result.summary.missingRequired, 3);
  const poolId = result.variables.find((v) => v.key === "GCP_WORKLOAD_IDENTITY_POOL_ID")!;
  assert.equal(poolId.status, "missing");
  assert.equal(poolId.required, true);
  assert.equal(poolId.statusNote, "WIF 일부 누락");

  const cronSecret = result.variables.find((v) => v.key === "CRON_SECRET")!;
  assert.equal(cronSecret.status, "missing");
  assert.equal(cronSecret.required, true);
});
