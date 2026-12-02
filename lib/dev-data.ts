// =============================================================
// 정적 개발 데이터 (수동 관리)
// 빌드 매니페스트와 별도로, 코드 변경 시 수동 업데이트 필요
// =============================================================

// -------------------------------------------------------------
// Next.js 설정 요약
// -------------------------------------------------------------

export const NEXTJS_CONFIG = {
  framework: "Next.js 16 (App Router)",
  deployment: "Vercel (Edge Network + Serverless Functions)",
  region: "icn1 (Seoul)",
  securityHeaders: [
    "Content-Security-Policy",
    "X-Frame-Options: DENY",
    "Strict-Transport-Security (2년, preload)",
    "X-Content-Type-Options: nosniff",
    "Referrer-Policy: strict-origin-when-cross-origin",
    "Permissions-Policy (camera/mic/geo 비활성화)",
  ],
} as const;

// -------------------------------------------------------------
// ESLint 설정 요약
// -------------------------------------------------------------

export const ESLINT_CONFIG = {
  configFile: "eslint.config.mjs (flat config)",
  ruleSets: ["eslint-config-next/core-web-vitals", "eslint-config-next/typescript"],
  ignorePatterns: [".next/", "out/", "build/", "next-env.d.ts"],
} as const;

// -------------------------------------------------------------
// Supabase 테이블 구조
// -------------------------------------------------------------

export interface DatabaseTable {
  name: string;
  primaryKey: string;
  access: string;
  purpose: string;
}

export const DATABASE_TABLES: DatabaseTable[] = [
  {
    name: "blog_posts",
    primaryKey: "slug",
    access: "service_role 전용 (RLS)",
    purpose: "블로그 포스트와 초안 발행 검토 요청",
  },
  {
    name: "blog_content_revisions",
    primaryKey: "id",
    access: "service_role 전용 (RLS)",
    purpose: "검토용 수정안과 적용 상태",
  },
  {
    name: "blog_question_feedback",
    primaryKey: "id (slug + visitor_hash 고유)",
    access: "서버 API 전용 (관리자 응답 제외)",
    purpose: "질문 해결 여부와 선택형 미해결 이유",
  },
  {
    name: "site_config",
    primaryKey: "type",
    access: "service_role 전용 (RLS)",
    purpose: "병원 정보·진료시간·예외 일정·링크·발행 요일",
  },
  {
    name: "api_cache",
    primaryKey: "key",
    access: "service_role 전용 (RLS)",
    purpose: "외부 API 캐시와 관리자 검토 결과",
  },
  {
    name: "research_pages",
    primaryKey: "slug",
    access: "공개 읽기 + service_role 쓰기 (RLS)",
    purpose: "검증 상태를 포함한 연구 자료 페이지",
  },
  {
    name: "content_planner_items",
    primaryKey: "id",
    access: "service_role 전용 (RLS)",
    purpose: "콘텐츠 작업함 제안·승인·진행 상태",
  },
  {
    name: "gsc_index_* / indexnow_submission_state",
    primaryKey: "url / id / scope",
    access: "service_role 전용 (RLS)",
    purpose: "색인 상태·이력·활성 사이트맵 및 IndexNow 접수 기록",
  },
  {
    name: "pagespeed_measurement_runs",
    primaryKey: "strategy",
    access: "service_role 전용 (RLS)",
    purpose: "PageSpeed(Lighthouse) 실행 조정 및 최신 결과",
  },
  {
    name: "searchad_* / datalab_* / keyword_taxonomy_*",
    primaryKey: "id / singleton",
    access: "service_role 전용 (RLS)",
    purpose: "SearchAd·DataLab 스냅샷과 키워드 택소노미·후보",
  },
  {
    name: "admin_staff_accounts / admin_browser_presence",
    primaryKey: "email / (email + browser_id)",
    access: "service_role 전용 (RLS)",
    purpose: "직원 계정 권한·사용 여부와 최근 접속 기록",
  },
];

// -------------------------------------------------------------
// 캐시 TTL 정보
// -------------------------------------------------------------

export interface CacheTtlEntry {
  key: string;
  seconds: number;
  label: string;
}

export const CACHE_TTLS: CacheTtlEntry[] = [
  { key: "POSTHOG", seconds: 300, label: "5분 (CTA·전환·피드백 집계)" },
  { key: "BLOG_POSTS / SITE_CONFIG", seconds: 3600, label: "1시간 (ISR · unstable_cache)" },
  { key: "SEARCH_CONSOLE / BUSINESS_PROFILE", seconds: 21600, label: "6시간" },
  { key: "POSTHOG_READING_FIRST_OBSERVED", seconds: 21600, label: "6시간" },
  { key: "NAVER_DATALAB / SEARCHAD_VOLUME", seconds: 86400, label: "24시간" },
  { key: "GA4", seconds: 600, label: "KST 다음 자정까지 (최소 10분)" },
];

// -------------------------------------------------------------
// 환경변수 허용 목록
// -------------------------------------------------------------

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
}

export const ENV_VALUE_VARIABLES: EnvVariable[] = [
  // ── Supabase ──
  { key: "NEXT_PUBLIC_SUPABASE_URL", label: "Supabase URL", required: true, scope: "public", group: "supabase" },
  { key: "NEXT_PUBLIC_SUPABASE_ANON_KEY", label: "Supabase Anon Key", required: true, scope: "public", group: "supabase" },
  { key: "SUPABASE_SERVICE_ROLE_KEY", label: "Supabase Service Role Key", required: true, scope: "private", group: "supabase" },

  // ── 인증 ──
  { key: "ADMIN_EMAILS", label: "원장 이메일", required: true, scope: "private", group: "auth" },
  { key: "ADMIN_CONTENT_EMAILS", label: "이전 직원 이메일 목록", required: false, scope: "private", group: "auth" },
  { key: "ADMIN_STAFF_EMAILS", label: "직원 계정 이메일", required: false, scope: "private", group: "auth" },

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
  { key: "SENTRY_AUTH_TOKEN", label: "Sentry 빌드 소스맵 토큰", required: false, scope: "private", group: "sentry" },

  // ── 카카오 ──
  { key: "NEXT_PUBLIC_KAKAO_MAP_APP_KEY", label: "카카오맵 앱 키", required: false, scope: "public", group: "kakao" },

  // ── 인프라 ──
  { key: "CRON_SECRET", label: "운영 Vercel Cron 인증 토큰", required: false, scope: "private", group: "infra" },
  { key: "INDEXNOW_KEY", label: "IndexNow API Key", required: false, scope: "private", group: "infra" },
];

// 상태에만 표시하며 실제 값 조회 권한은 부여하지 않는다.
export const ENV_STATUS_ONLY_VARIABLES: EnvVariable[] = [
  { key: "ADMIN_CLI_SECRET", label: "원장 CLI 인증 키", required: false, scope: "private", group: "auth" },
  { key: "AGENT_CONTENT_SECRET", label: "콘텐츠 에이전트 인증 키", required: false, scope: "private", group: "auth" },
  { key: "GCP_PROJECT_ID", label: "Google WIF 프로젝트 ID", required: false, scope: "private", group: "google" },
  { key: "GCP_PROJECT_NUMBER", label: "Google WIF 프로젝트 번호", required: false, scope: "private", group: "google" },
  { key: "GCP_WORKLOAD_IDENTITY_POOL_ID", label: "Google WIF 풀 ID", required: false, scope: "private", group: "google" },
  { key: "GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID", label: "Google WIF 공급자 ID", required: false, scope: "private", group: "google" },
  { key: "GCP_SERVICE_ACCOUNT_EMAIL", label: "Google WIF 서비스 계정", required: false, scope: "private", group: "google" },
  { key: "GOOGLE_BUSINESS_PROFILE_LOCATION_ID", label: "병원 프로필 위치 ID", required: false, scope: "private", group: "google" },
  { key: "GOOGLE_BUSINESS_PROFILE_CLIENT_ID", label: "병원 프로필 OAuth 클라이언트 ID", required: false, scope: "private", group: "google" },
  { key: "GOOGLE_BUSINESS_PROFILE_CLIENT_SECRET", label: "병원 프로필 OAuth 클라이언트 비밀키", required: false, scope: "private", group: "google" },
  { key: "GOOGLE_BUSINESS_PROFILE_REFRESH_TOKEN", label: "병원 프로필 갱신 토큰", required: false, scope: "private", group: "google" },
  { key: "CRUX_API_KEY", label: "Chrome UX Report API 키", required: false, scope: "private", group: "google" },
  { key: "SENTRY_READ_TOKEN", label: "Sentry 운영 오류 조회 토큰", required: false, scope: "private", group: "sentry" },
  { key: "DATABASE_WEBHOOK_SECRET", label: "DB 캐시 갱신 웹훅 인증 키", required: false, scope: "private", group: "infra" },
  { key: "SITE_HOURS_GLOBAL_CONFIG", label: "진료시간·긴급 공지 사본 연결", required: false, scope: "private", group: "infra" },
  { key: "GLOBAL_CONFIG", label: "Global Config 대체 연결", required: false, scope: "private", group: "infra" },
  { key: "SITE_HOURS_GLOBAL_CONFIG_TEAM_ID", label: "진료시간 사본 Vercel 팀 ID", required: false, scope: "private", group: "infra" },
  { key: "SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN", label: "진료시간 사본 쓰기 토큰", required: false, scope: "private", group: "infra" },
];
