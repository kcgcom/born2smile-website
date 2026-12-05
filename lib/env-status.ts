import {
  ENV_STATUS_ONLY_VARIABLES,
  ENV_VALUE_VARIABLES,
  type EnvGroup,
  type EnvVariable,
} from "./dev-data";

export type RuntimeEnvironment = "local" | "preview" | "production" | "development";

export type EnvVariableStatus =
  | "configured"
  | "satisfied"
  | "not-applicable"
  | "missing";

export interface EvaluatedEnvVariable {
  key: string;
  label: string;
  configured: boolean;
  copyable: boolean;
  required: boolean;
  scope: "public" | "private";
  group: EnvGroup;
  vercelOnly: boolean;
  status: EnvVariableStatus;
  statusNote: string | null;
}

export interface EnvStatusSummary {
  total: number;
  configured: number;
  applicableTotal: number;
  applicableConfigured: number;
  satisfied: number;
  notApplicable: number;
  missingRequired: number;
  missingOptional: number;
  missing: number;
}

export interface EnvStatusResult {
  runtime: {
    environment: RuntimeEnvironment;
    label: string;
  };
  variables: EvaluatedEnvVariable[];
  summary: EnvStatusSummary;
}

const WIF_KEYS = new Set([
  "GCP_PROJECT_ID",
  "GCP_PROJECT_NUMBER",
  "GCP_WORKLOAD_IDENTITY_POOL_ID",
  "GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID",
  "GCP_SERVICE_ACCOUNT_EMAIL",
]);

function isSet(env: Record<string, string | undefined>, key: string): boolean {
  return Boolean(env[key]?.trim());
}

export function detectRuntimeEnvironment(
  env: Record<string, string | undefined>,
): { environment: RuntimeEnvironment; label: string } {
  if (env.VERCEL !== "1") {
    return { environment: "local", label: "로컬 개발" };
  }
  const vercelEnv = env.VERCEL_ENV ?? env.VERCEL_TARGET_ENV;
  if (vercelEnv === "production") {
    return { environment: "production", label: "Vercel 운영" };
  }
  if (vercelEnv === "development") {
    return { environment: "development", label: "Vercel 개발" };
  }
  return { environment: "preview", label: "Vercel 프리뷰" };
}

function resolveVariableStatus(
  variable: EnvVariable,
  configured: boolean,
  required: boolean,
  runtimeEnvironment: RuntimeEnvironment,
  context: {
    hasWifAll: boolean;
    hasWifPartial: boolean;
    hasServiceAccountKey: boolean;
    hasLocalAdc: boolean;
    hasSiteHoursGlobalConfig: boolean;
    hasFallbackGlobalConfig: boolean;
  },
): { status: EnvVariableStatus; statusNote: string | null; required: boolean } {
  if (configured) {
    return { status: "configured", statusNote: null, required };
  }

  // Google WIF 5개 중 일부만 설정된 경우는 실제 인증 오류로 이어지므로 필수 누락으로 표시
  if (WIF_KEYS.has(variable.key) && context.hasWifPartial) {
    return { status: "missing", statusNote: "WIF 일부 누락", required: true };
  }

  // Google 인증 대체 방식 판정 (WIF ↔ JSON 키 ↔ 로컬 ADC)
  if (variable.key === "GOOGLE_SERVICE_ACCOUNT_KEY") {
    if (context.hasWifAll) {
      return { status: "satisfied", statusNote: "WIF 사용 중", required: false };
    }
    if (runtimeEnvironment === "local" && context.hasLocalAdc) {
      return { status: "satisfied", statusNote: "로컬 ADC 사용 중", required: false };
    }
  }

  if (WIF_KEYS.has(variable.key)) {
    if (runtimeEnvironment === "local") {
      return {
        status: "not-applicable",
        statusNote: context.hasLocalAdc ? "운영 전용 · 로컬 ADC" : "운영 전용",
        required: false,
      };
    }
    if (context.hasServiceAccountKey) {
      return { status: "satisfied", statusNote: "JSON 키 사용 중", required: false };
    }
  }

  // 진료시간 사본 Global Config 대체 연결 판정
  if (variable.key === "GLOBAL_CONFIG" && context.hasSiteHoursGlobalConfig) {
    return { status: "satisfied", statusNote: "운영 연결 사용 중", required: false };
  }
  if (
    variable.key === "SITE_HOURS_GLOBAL_CONFIG"
    && runtimeEnvironment === "preview"
    && context.hasFallbackGlobalConfig
  ) {
    return { status: "satisfied", statusNote: "대체 연결 사용 중", required: false };
  }

  // 로컬 개발 환경에서 Vercel 운영 전용 키는 미설정이 정상
  if (runtimeEnvironment === "local" && variable.vercelOnly) {
    return { status: "not-applicable", statusNote: "운영 전용", required: false };
  }

  return { status: "missing", statusNote: null, required };
}

export function evaluateEnvStatus(
  env: Record<string, string | undefined>,
): EnvStatusResult {
  const runtime = detectRuntimeEnvironment(env);
  const valueKeys = new Set(ENV_VALUE_VARIABLES.map((variable) => variable.key));

  const wifConfiguredCount = [...WIF_KEYS].filter((key) => isSet(env, key)).length;
  const context = {
    hasWifAll: wifConfiguredCount === WIF_KEYS.size,
    hasWifPartial: wifConfiguredCount > 0 && wifConfiguredCount < WIF_KEYS.size,
    hasServiceAccountKey: isSet(env, "GOOGLE_SERVICE_ACCOUNT_KEY"),
    hasLocalAdc: isSet(env, "GOOGLE_APPLICATION_CREDENTIALS"),
    hasSiteHoursGlobalConfig: isSet(env, "SITE_HOURS_GLOBAL_CONFIG"),
    hasFallbackGlobalConfig: isSet(env, "GLOBAL_CONFIG"),
  };

  const variables: EvaluatedEnvVariable[] = [
    ...ENV_VALUE_VARIABLES,
    ...ENV_STATUS_ONLY_VARIABLES,
  ].map((variable) => {
    const configured = isSet(env, variable.key);
    const baseRequired =
      variable.required
      || (variable.key === "CRON_SECRET" && runtime.environment === "production");
    const resolved = resolveVariableStatus(
      variable,
      configured,
      baseRequired,
      runtime.environment,
      context,
    );

    return {
      key: variable.key,
      label: variable.label,
      configured,
      copyable: valueKeys.has(variable.key),
      required: resolved.required,
      scope: variable.scope,
      group: variable.group,
      vercelOnly: Boolean(variable.vercelOnly),
      status: resolved.status,
      statusNote: resolved.statusNote,
    };
  });

  const configured = variables.filter((v) => v.status === "configured").length;
  const satisfied = variables.filter((v) => v.status === "satisfied").length;
  const notApplicable = variables.filter((v) => v.status === "not-applicable").length;
  const missingRequired = variables.filter((v) => v.status === "missing" && v.required).length;
  const missingOptional = variables.filter((v) => v.status === "missing" && !v.required).length;
  const applicableTotal = variables.length - satisfied - notApplicable;

  return {
    runtime,
    variables,
    summary: {
      total: variables.length,
      configured,
      applicableTotal,
      applicableConfigured: configured,
      satisfied,
      notApplicable,
      missingRequired,
      missingOptional,
      missing: missingRequired + missingOptional,
    },
  };
}
