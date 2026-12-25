// =============================================================
// 관리자 환경변수 상태·조회 허용 목록
// =============================================================

export type EnvGroup = "supabase" | "auth" | "google" | "naver" | "posthog" | "sentry" | "kakao" | "infra";

export const ENV_GROUP_LABELS: Record<EnvGroup, string> = {
  supabase: "Supabase",
  auth: "인증",
  google: "Google (GA4·SC·PSI·Gemini)",
  naver: "네이버 (DataLab·검색광고)",
  posthog: "PostHog",
  sentry: "Sentry",
  kakao: "카카오",
  infra: "인프라",
};

export interface EnvVariable {
  key: string;
  label: string;
  required: boolean;
  scope: "public" | "private";
  group: EnvGroup;
  vercelOnly?: boolean;
}

export const ENV_VALUE_VARIABLES: EnvVariable[] = [
  // ── Supabase ──
  { key: "NEXT_PUBLIC_SUPABASE_URL", label: "Supabase URL", required: true, scope: "public", group: "supabase" },
  { key: "NEXT_PUBLIC_SUPABASE_ANON_KEY", label: "Supabase Anon Key", required: false, scope: "public", group: "supabase" },
  { key: "SUPABASE_SERVICE_ROLE_KEY", label: "Supabase Service Role Key", required: true, scope: "private", group: "supabase" },

  // ── 인증 ──
  { key: "ADMIN_EMAILS", label: "원장 이메일", required: true, scope: "private", group: "auth" },

  // ── Google ──
  { key: "GOOGLE_SERVICE_ACCOUNT_KEY", label: "Google 서비스 계정 JSON", required: false, scope: "private", group: "google" },
  { key: "GA4_PROPERTY_ID", label: "GA4 속성 ID", required: false, scope: "private", group: "google" },
  { key: "SEARCH_CONSOLE_SITE_URL", label: "Search Console URL", required: false, scope: "private", group: "google" },
  { key: "PAGESPEED_API_KEY", label: "PageSpeed Insights API Key", required: false, scope: "private", group: "google" },
  { key: "GEMINI_API_KEY", label: "Gemini API Key", required: false, scope: "private", group: "google" },

  // ── 네이버 ──
  { key: "NAVER_DATALAB_CLIENT_ID", label: "네이버 DataLab Client ID", required: false, scope: "private", group: "naver" },
  { key: "NAVER_DATALAB_CLIENT_SECRET", label: "네이버 DataLab Client Secret", required: false, scope: "private", group: "naver" },
  { key: "NAVER_SEARCHAD_API_KEY", label: "네이버 검색광고 API Key", required: false, scope: "private", group: "naver" },
  { key: "NAVER_SEARCHAD_SECRET_KEY", label: "네이버 검색광고 Secret Key", required: false, scope: "private", group: "naver" },
  { key: "NAVER_SEARCHAD_CUSTOMER_ID", label: "네이버 검색광고 Customer ID", required: false, scope: "private", group: "naver" },

  // ── PostHog ──
  { key: "NEXT_PUBLIC_POSTHOG_TOKEN", label: "PostHog 공개 토큰", required: false, scope: "public", group: "posthog" },
  { key: "NEXT_PUBLIC_POSTHOG_HOST", label: "PostHog 수집 호스트", required: false, scope: "public", group: "posthog" },
  { key: "NEXT_PUBLIC_POSTHOG_UI_HOST", label: "PostHog UI 호스트", required: false, scope: "public", group: "posthog" },
  { key: "POSTHOG_PROJECT_ID", label: "PostHog Project ID", required: false, scope: "private", group: "posthog" },
  { key: "POSTHOG_API_KEY", label: "PostHog API Key", required: false, scope: "private", group: "posthog" },
  { key: "POSTHOG_BASE_URL", label: "PostHog App URL", required: false, scope: "private", group: "posthog" },

  // ── Sentry ──
  { key: "NEXT_PUBLIC_SENTRY_DSN", label: "Sentry 오류 수집 DSN", required: false, scope: "public", group: "sentry" },
  { key: "NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE", label: "Sentry Trace Sample Rate", required: false, scope: "public", group: "sentry" },
  { key: "SENTRY_ORG", label: "Sentry 조직", required: false, scope: "private", group: "sentry" },
  { key: "SENTRY_PROJECT", label: "Sentry 프로젝트", required: false, scope: "private", group: "sentry" },
  { key: "SENTRY_AUTH_TOKEN", label: "Sentry 빌드 소스맵 토큰", required: false, scope: "private", group: "sentry", vercelOnly: true },

  // ── 카카오 ──
  { key: "NEXT_PUBLIC_KAKAO_MAP_APP_KEY", label: "카카오맵 앱 키", required: false, scope: "public", group: "kakao" },

  // ── 인프라 ──
  { key: "CRON_SECRET", label: "운영 Vercel Cron 인증 토큰", required: false, scope: "private", group: "infra" },
  { key: "INDEXNOW_KEY", label: "IndexNow API Key", required: false, scope: "private", group: "infra" },
  { key: "DATA_GO_KR_SERVICE_KEY", label: "한국천문연구원 특일 정보 API 키 (임시공휴일 자동화)", required: false, scope: "private", group: "infra" },
];

// 상태에만 표시하며 실제 값 조회 권한은 부여하지 않는다.
export const ENV_STATUS_ONLY_VARIABLES: EnvVariable[] = [
  { key: "GOOGLE_OAUTH_CLIENT_ID", label: "관리자 Google OAuth Client ID", required: true, scope: "private", group: "auth" },
  { key: "GOOGLE_OAUTH_CLIENT_SECRET", label: "관리자 Google OAuth Client Secret", required: true, scope: "private", group: "auth" },
  { key: "ADMIN_SESSION_SECRET", label: "관리자 세션 서명 키", required: true, scope: "private", group: "auth" },
  { key: "ADMIN_CLI_SECRET", label: "원장 CLI 인증 키", required: false, scope: "private", group: "auth" },
  { key: "AGENT_CONTENT_SECRET", label: "콘텐츠 에이전트 인증 키", required: false, scope: "private", group: "auth" },
  { key: "GCP_PROJECT_ID", label: "Google WIF 프로젝트 ID", required: false, scope: "private", group: "google", vercelOnly: true },
  { key: "GCP_PROJECT_NUMBER", label: "Google WIF 프로젝트 번호", required: false, scope: "private", group: "google", vercelOnly: true },
  { key: "GCP_WORKLOAD_IDENTITY_POOL_ID", label: "Google WIF 풀 ID", required: false, scope: "private", group: "google", vercelOnly: true },
  { key: "GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID", label: "Google WIF 공급자 ID", required: false, scope: "private", group: "google", vercelOnly: true },
  { key: "GCP_SERVICE_ACCOUNT_EMAIL", label: "Google WIF 서비스 계정", required: false, scope: "private", group: "google", vercelOnly: true },
  { key: "GOOGLE_BUSINESS_PROFILE_LOCATION_ID", label: "병원 프로필 위치 ID", required: false, scope: "private", group: "google" },
  { key: "GOOGLE_BUSINESS_PROFILE_ACCOUNT_ID", label: "병원 프로필 계정 ID (리뷰용 선택)", required: false, scope: "private", group: "google" },
  { key: "GOOGLE_BUSINESS_PROFILE_CLIENT_ID", label: "병원 프로필 OAuth 클라이언트 ID", required: false, scope: "private", group: "google" },
  { key: "GOOGLE_BUSINESS_PROFILE_CLIENT_SECRET", label: "병원 프로필 OAuth 클라이언트 비밀키", required: false, scope: "private", group: "google" },
  { key: "GOOGLE_BUSINESS_PROFILE_REFRESH_TOKEN", label: "병원 프로필 갱신 토큰", required: false, scope: "private", group: "google" },
  { key: "CRUX_API_KEY", label: "Chrome UX Report API 키", required: false, scope: "private", group: "google" },
  { key: "SENTRY_READ_TOKEN", label: "Sentry 운영 오류 조회 토큰", required: false, scope: "private", group: "sentry" },
  { key: "SENTRY_SLACK_WEBHOOK_SECRET", label: "Sentry Slack 중계 웹훅 인증 키", required: false, scope: "private", group: "sentry" },
  { key: "SLACK_ALERTS_WEBHOOK_URL", label: "Slack 알림 채널 Incoming Webhook", required: false, scope: "private", group: "infra" },
  { key: "GRAFANA_SM_TOKEN", label: "Grafana Synthetic Monitoring API 토큰", required: false, scope: "private", group: "infra" },
  { key: "GRAFANA_SM_API_URL", label: "Grafana Synthetic Monitoring 백엔드 주소", required: false, scope: "private", group: "infra" },
  { key: "GRAFANA_URL", label: "Grafana Cloud 스택 주소", required: false, scope: "private", group: "infra" },
  { key: "GRAFANA_API_TOKEN", label: "Grafana Cloud 조회 서비스 계정 토큰", required: false, scope: "private", group: "infra" },
  { key: "DATABASE_WEBHOOK_SECRET", label: "DB 캐시 갱신 웹훅 인증 키", required: false, scope: "private", group: "infra", vercelOnly: true },
  { key: "SITE_HOURS_GLOBAL_CONFIG", label: "진료시간·긴급 공지 사본 연결", required: false, scope: "private", group: "infra", vercelOnly: true },
  { key: "GLOBAL_CONFIG", label: "Global Config 대체 연결", required: false, scope: "private", group: "infra", vercelOnly: true },
  { key: "SITE_HOURS_GLOBAL_CONFIG_TEAM_ID", label: "진료시간 사본 Vercel 팀 ID", required: false, scope: "private", group: "infra", vercelOnly: true },
  { key: "SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN", label: "진료시간 사본 쓰기 토큰", required: false, scope: "private", group: "infra", vercelOnly: true },
];
