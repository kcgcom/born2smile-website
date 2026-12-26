# Environment Variables

로컬 개발은 `.env.example`를 `.env.local`로 복사해서 사용합니다.
프로덕션/프리뷰는 Vercel Dashboard → Settings → Environment Variables에서 관리합니다.

## 빠른 기준

- **필수 코어**: Supabase, 관리자 이메일
- **기능별 선택**: GA4 / Search Console / Gemini / Naver / PageSpeed / PostHog / Sentry
- **운영 자동화**: `CRON_SECRET`, `INDEXNOW_KEY`

`점검 → 시스템 상태`(`/admin/system/overview`) 화면의 환경변수 상태는 현재 앱 서버에 값이 설정됐는지 표시합니다. 기능별 변수는 선택으로 표시하며, Vercel 운영 환경에서는 `CRON_SECRET`도 필수로 확인합니다. 새로 추가된 상태 점검 항목은 값 복사 대상에 포함되지 않습니다.

## 변수 목록

| 변수 | 용도 | 필요 시점 |
|------|------|-----------|
| `NEXT_PUBLIC_KAKAO_MAP_APP_KEY` | Kakao Maps SDK | 연락처/지도 노출 시 |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 프로젝트 URL | 필수 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key | 선택 (레거시; 관리자 인증은 자체 OAuth로 분리됨) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Admin key | 필수 |
| `GOOGLE_OAUTH_CLIENT_ID` | 관리자 Google 로그인용 OAuth 2.0 클라이언트 ID | 필수 (리다이렉트 URI: `<origin>/api/admin/auth/callback`) |
| `GOOGLE_OAUTH_CLIENT_SECRET` | 관리자 Google 로그인용 OAuth 2.0 클라이언트 비밀키 | 필수 |
| `ADMIN_SESSION_SECRET` | 관리자 HttpOnly 세션 쿠키 HMAC-SHA256 서명 키 (최소 16자, 32바이트 이상 권장) | 필수 (로테이션 시 전 기기 즉시 로그아웃) |
| `ADMIN_EMAILS` | 원장 계정 이메일 목록 | 필수. 전체 메뉴와 최종 발행 권한 |
| `ADMIN_CLI_SECRET` | 관리자 API의 CLI 인증용 서버 비밀키 | CLI 재검증 등 관리자 작업 시 사용. 호출 대상 서버와 동일한 값 |
| `AGENT_CONTENT_SECRET` | 허용된 조회·작업 제안/보고·비공개 원고/수정안 생성·이미지 업로드용 키 | `agent:task`, `content-tasks` API, `agent:revision`, `POST /api/admin/upload`에 사용. 작업 승인·완료·기존 원본 직접 수정·발행·삭제·적용 권한 없음 |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | GA4/Search Console 서버 인증 JSON | WIF 미설정 환경에서 기존 인증 사용 시 |
| `GCP_PROJECT_ID` | Google Cloud 프로젝트 ID | WIF 사용 시 |
| `GCP_PROJECT_NUMBER` | Workload Identity Pool이 속한 Google Cloud 프로젝트 번호 | WIF 사용 시 |
| `GCP_WORKLOAD_IDENTITY_POOL_ID` | Workload Identity Pool ID | WIF 사용 시 |
| `GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID` | Vercel OIDC 공급자 ID | WIF 사용 시 |
| `GCP_SERVICE_ACCOUNT_EMAIL` | GA4 및 Search Console 조회 권한을 가진 서비스 계정 이메일 | WIF 사용 시 |
| `GA4_PROPERTY_ID` | GA4 속성 ID | `/admin/operations/traffic` 사용 시 |
| `SEARCH_CONSOLE_SITE_URL` | Search Console 속성 URL | `/admin/operations/search` 사용 시 |
| `GOOGLE_BUSINESS_PROFILE_LOCATION_ID` | 조회할 병원 프로필의 위치 ID | 통계의 병원 프로필 성과 사용 시 |
| `GOOGLE_BUSINESS_PROFILE_ACCOUNT_ID` | 조회할 병원 프로필의 계정 ID (선택, 미설정 시 Account Management API로 자동 조회) | 구글 리뷰 현황 조회 시 |
| `GOOGLE_BUSINESS_PROFILE_CLIENT_ID` | Business Profile용 Google OAuth 클라이언트 ID | 병원 프로필 성과 사용 시 |
| `GOOGLE_BUSINESS_PROFILE_CLIENT_SECRET` | Business Profile용 Google OAuth 클라이언트 비밀키 | 병원 프로필 성과 사용 시 |
| `GOOGLE_BUSINESS_PROFILE_REFRESH_TOKEN` | Business Profile API 토큰 갱신에 쓰는 서버 비밀값 | 병원 프로필 성과 사용 시 |
| `NAVER_DATALAB_CLIENT_ID` | DataLab Client ID | 트렌드 사용 시 |
| `NAVER_DATALAB_CLIENT_SECRET` | DataLab Client Secret | 트렌드 사용 시 |
| `NAVER_SEARCHAD_API_KEY` | 검색광고 API Key | 절대 검색량 사용 시 |
| `NAVER_SEARCHAD_SECRET_KEY` | 검색광고 Secret Key | 절대 검색량 사용 시 |
| `NAVER_SEARCHAD_CUSTOMER_ID` | 검색광고 고객 ID | 절대 검색량 사용 시 |
| `PAGESPEED_API_KEY` | PageSpeed Insights API 키 | PageSpeed 조회 시 선택. 설정된 경우 요청에 포함 |
| `CRUX_API_KEY` | Chrome UX Report API로 제한한 Google Cloud API 키 | 관리자 성능 화면에서 전체 사이트의 최신 집계와 주간 추세를 조회할 때 사용 |
| `GEMINI_API_KEY` | Gemini Embedding API 키 | 검색 성과의 의미 기반 키워드 클러스터링 사용 시 |
| `NEXT_PUBLIC_SENTRY_DSN` | Sentry 클라이언트 DSN | 에러 모니터링 사용 시 |
| `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | 클라이언트 trace 샘플링 | Sentry 사용 시 |
| `SENTRY_ORG` | Sentry org slug | 빌드 소스맵 업로드 연동 시 |
| `SENTRY_PROJECT` | Sentry project slug | 빌드 소스맵 업로드 연동 시 |
| `SENTRY_AUTH_TOKEN` | Sentry 빌드 소스맵 업로드 토큰 | 빌드 소스맵 업로드 연동 시 |
| `SENTRY_READ_TOKEN` | 관리자 오류 기록 조회 토큰 (`event:read`) | 관리자 운영 오류 조회 사용 시 |
| `NEXT_PUBLIC_POSTHOG_TOKEN` | PostHog 웹 SDK 토큰 | 전환 측정 사용 시 |
| `NEXT_PUBLIC_POSTHOG_HOST` | PostHog ingest host | 전환 측정 사용 시 |
| `NEXT_PUBLIC_POSTHOG_UI_HOST` | PostHog UI host | 전환 리포트 링크 생성 시 |
| `POSTHOG_PROJECT_ID` | PostHog 프로젝트 ID | 전환 리포트 API 사용 시 |
| `POSTHOG_API_KEY` | PostHog query API key | 전환 리포트 API 사용 시 |
| `POSTHOG_BASE_URL` | PostHog API base URL | 전환 리포트 API 사용 시 |
| `CRON_SECRET` | rebuild/searchad-sync/indexing-monitor cron 인증 토큰 | 운영 자동화 시 필수 |
| `DATABASE_WEBHOOK_SECRET` | Supabase 변경 알림 수신용 서버 비밀키 | DB 변경에 따른 캐시 갱신 사용 시 필수 |
| `INDEXNOW_KEY` | IndexNow 제출 키 | 자동/수동 IndexNow 제출 시 권장 |
| `DATA_GO_KR_SERVICE_KEY` | 공공데이터포털 한국천문연구원 특일 정보 API 키 | `site_config.holidays` 공휴일 자동 동기화 권장(KASI 단일 소스, 미설정·실패 시 기존 Supabase 캐시 폴백) |

통합 에이전트 키 `AGENT_CONTENT_SECRET`과 원장용 `ADMIN_CLI_SECRET`에는 각각 다른 값을 사용한다. 에이전트 키는 허용된 경로와 메서드에만 사용한다. `/api/admin/content-revisions/{id}/apply`와 `/discard`는 관리자 Supabase 로그인 토큰으로 인증한다.

## 운영 자동화 메모

### Vercel Cron

- `vercel.json`: 매일 KST 00:05 `/api/cron/rebuild`, 매일 KST 00:20 `/api/cron/indexing-monitor`, 매주 월요일 KST 00:35 `/api/cron/searchad-sync`. 일정은 UTC로 저장합니다.
- 요청 헤더의 `Authorization: Bearer <CRON_SECRET>`가 일치해야 동작합니다.

### IndexNow

- 서버 라우트(`lib/indexnow.ts`)는 `INDEXNOW_KEY`가 있을 때만 제출합니다.
- 로컬 개발 환경(`NODE_ENV !== "production"`)에서는 자동 제출(글·연구·설정 저장, 예약 크론)을 외부 호출·DB 기록 없이 건너뛰며, 관리자 화면의 **수동 제출(`manual`)**만 허용합니다.
- 공개 키 파일은 `public/<INDEXNOW_KEY>.txt` 형식으로 함께 존재해야 합니다.
- 수동 제출 스크립트는 `bun run submit-indexnow`, `bun run submit-indexnow:all`입니다.
- 기간을 지정하면 한국시간 기준 시작일과 종료일을 포함해 해당 기간에 발행된 글만 선택합니다. `node scripts/submit-indexnow.mjs --from 2026-01-01 --to 2026-01-31 --dry-run`으로 대상 URL을 먼저 확인할 수 있습니다. 실제 제출에는 `--dry-run`을 제거합니다.
- 관리자 색인 화면의 자동 제출 상태를 사용하려면 `027_indexnow_runs.sql` 마이그레이션을 적용합니다. 사이트 전체의 최근 실행과 최근 HTTP 200 접수를 보관합니다. 게시물별로는 마지막 HTTP 200 접수를 보관하고, 제출 시작 시각과 게시물 수정 시각을 비교해 제출 필요 여부를 표시합니다. 수동 CLI 결과는 터미널에 표시됩니다.

## 기능별 메모

### 긴급 공지의 Vercel 직접 게시

원장과 직원은 스태프 메뉴의 휴진일 설정에서 긴급 공지를 게시하거나 내릴 수 있다.
관리자 화면에 접근할 수 없으면 Born2Smile 팀의 Vercel Storage에서
`clinic-hours-fallback`의 Items를 열고 `public_emergency_notice` 항목에 다음 형식으로 저장한다.
종료 시각은 한국 시간 오프셋 `+09:00`을 포함한 ISO 8601 형식으로 입력한다.

```json
{
  "public_emergency_notice": {
    "message": "오늘 전화 연결이 어려워 네이버 예약을 이용해 주세요.",
    "expiresAt": "2026-12-01T18:00:00+09:00"
  }
}
```

기존 항목은 보존하고 실제 상황의 문구와 미래 종료 시각으로 바꾼다.
즉시 내리려면 이 항목만 삭제하거나 값을 `null`로 설정한다.
홈페이지와 문의·예약에서 게시·종료 상태를 확인한다.

### 관리자 업무 권한

관리자 인증은 Supabase Auth와 분리된 Next.js 자체 Google OAuth(`/api/admin/auth/login` → `/api/admin/auth/callback`)와 HMAC-SHA256 서명 HttpOnly 세션 쿠키(`born2smile-admin-session`)를 사용한다. `ADMIN_EMAILS`에 등록된 원장 이메일만 접근할 수 있다. 기본 로그인(체크 해제)은 브라우저 종료 또는 최대 4시간 고정 만료이며, 개인 기기에서 `이 기기에서 로그인 유지`를 선택하면 30일 슬라이딩 세션으로 유지된다. 직원 계정·업무(`/staff`)는 병원 로컬 운영 콘솔(`clinic-ops`, `https://desk.born2smile.co.kr`)로 이전되었다.

### GA4 및 Search Console의 Vercel 인증

1. Vercel 프로젝트의 OIDC를 활성화하고, Google Cloud에서 Vercel 발급자를 신뢰하는 Workload Identity Pool과 OIDC 공급자를 구성한다. 공급자의 허용 대상(audience)은 Vercel 팀에 맞추고, 서비스 계정의 `roles/iam.workloadIdentityUser`는 연결할 Vercel 프로젝트와 환경의 정확한 subject에만 부여한다. [Vercel 설정 가이드](https://vercel.com/docs/oidc/gcp)
2. Vercel의 해당 환경에 위 표의 `GCP_*` 다섯 값을 설정한다. 앱은 값이 모두 설정되면 WIF를 사용하며, 일부만 설정된 경우 설정 오류를 반환한다. 다섯 값이 모두 비어 있으면 기존 JSON 키 또는 Application Default Credentials를 사용한다.
3. 배포 후 새로 조회한 GA4 보고서, Search Console 검색 성과와 사이트맵, 색인 모니터의 URL 검사 결과를 확인한다. 기존 키를 다른 작업에서 사용 중인지 확인한 뒤 Vercel에서 `GOOGLE_SERVICE_ACCOUNT_KEY`를 제거하고 Google Cloud에서 해당 키를 폐기한다.

### Google Business Profile 성과

- 분석 → 검색·프로필 → 프로필은 선택 기능이다. Google Cloud 프로젝트에서 [Business Profile API 접근 권한](https://developers.google.com/my-business/content/prereqs)을 확인하고 Business Profile Performance API를 활성화한다.
- 병원 프로필 정보 일치 점검을 쓰려면 My Business Business Information API를, 리뷰 현황을 쓰려면 My Business Account Management API(또는 `GOOGLE_BUSINESS_PROFILE_ACCOUNT_ID` 직접 지정)와 My Business v4 리뷰 조회 권한을 함께 활성화한다. 일부 부가 API가 비활성화되어 있어도 핵심 성과 지표는 정상 표시된다.
- 병원 프로필을 관리할 권한이 있는 Google 계정으로 [OAuth 동의](https://developers.google.com/my-business/content/implement-oauth)를 받고, `https://www.googleapis.com/auth/business.manage` 범위의 오프라인 갱신 토큰을 발급한다.
- 서버 환경에 `GOOGLE_BUSINESS_PROFILE_CLIENT_ID`, `GOOGLE_BUSINESS_PROFILE_CLIENT_SECRET`, `GOOGLE_BUSINESS_PROFILE_REFRESH_TOKEN`, `GOOGLE_BUSINESS_PROFILE_LOCATION_ID`를 설정한다. `GOOGLE_BUSINESS_PROFILE_LOCATION_ID`에는 API의 `locations/{locationId}`에서 숫자 부분을 입력한다.
- 연결 후 `분석 → 검색·프로필 → 프로필`에서 집계 지연을 고려한 한국시간 3일 전 기준 최근 30·90·180일 성과·일별 추이·기기/채널 비중·월별 유입 검색어·리뷰 현황·사이트 설정 일치 점검을 확인한다.

### 네이버 검색광고 API

- `hintKeywords`는 공백 없는 형태로 요청합니다. (`normalizeKeyword()`가 자동 처리)
- 수집 작업이 SearchAd/DataLab 스냅샷을 게시하고 활성 포인터를 갱신합니다. `lib/admin-searchad-snapshots.ts`와 `vercel.json`을 기준으로 확인합니다.
- 시크릿 문자열에 trailing newline이 섞일 수 있어 `.trim()` 처리합니다.

### PostHog

- 브라우저 추적에는 `NEXT_PUBLIC_POSTHOG_TOKEN`, `NEXT_PUBLIC_POSTHOG_HOST`가 필요합니다.
- 관리자 전환 리포트 API에는 `POSTHOG_PROJECT_ID`, `POSTHOG_API_KEY`, `POSTHOG_BASE_URL`이 추가로 필요합니다.
- `POSTHOG_BASE_URL`이 없으면 `NEXT_PUBLIC_POSTHOG_UI_HOST` 또는 `NEXT_PUBLIC_POSTHOG_HOST`에서 유도합니다.
- 본문 읽기와 카드 노출·클릭 이벤트는 공통 PostHog 연결 설정과 수집 제외 조건을 따릅니다.

### Sentry

- `next.config.ts`, `instrumentation.ts`, `app/error.tsx`, `app/global-error.tsx`가 Sentry 설정을 사용합니다.
- `next.config.ts`에서 환경 이름을 결정해 브라우저·서버·Edge 오류와 Vercel 릴리스 배포 기록에 공통으로 적용합니다. Vercel 운영 배포는 `production`, 프리뷰와 커스텀 배포는 `preview`, 로컬 실행은 `development`입니다. Vercel 시스템 환경 변수 `VERCEL`, `VERCEL_ENV`를 사용하며, `VERCEL_ENV`가 비어 있으면 `VERCEL_TARGET_ENV`를 확인합니다. Sentry 환경 이름은 별도 환경 변수 설정 없이 빌드에서 결정하며, 로컬 `development` 환경은 항상 비활성화됩니다(`PHASE_DEVELOPMENT_SERVER`에서는 `withSentryConfig` 래핑과 `instrumentation.ts`의 서버·Edge Sentry 초기화를 함께 생략하고, `bun run build`·Vercel 배포에서만 적용).
- 원장 화면의 `홈`(`/admin/operations/overview`)과 `점검 → 시스템`(`/admin/system/overview`)는 `SENTRY_READ_TOKEN`으로 `SENTRY_ORG`, `SENTRY_PROJECT`의 `production` 환경에서 미해결 오류를 조회합니다. 이 변수가 비어 있으면 `SENTRY_AUTH_TOKEN`을 사용합니다. 조회 토큰에는 `event:read` 권한이 필요합니다. [Sentry 이슈 조회 API](https://docs.sentry.io/api/events/list-an-organizations-issues/)
- `SENTRY_SLACK_WEBHOOK_SECRET`·`SLACK_ALERTS_WEBHOOK_URL`은 서버 전용 `/api/webhooks/sentry-slack`에서 Sentry Legacy Webhook 이벤트를 받아 Slack `#alerts-sites` 채널로 중계할 때 사용합니다.
- `/admin/system/monitoring`은 `PerformanceTab`의 PageSpeed 화면입니다.
- 브라우저 초기화는 `instrumentation-client.ts`, 공통 옵션은 `sentry-options.ts`, 서버·Edge 초기화는 해당 sentry 설정 파일을 확인합니다.

### Grafana Cloud Synthetic Monitoring

- 외부 가용성 모니터링은 Grafana Cloud Synthetic Monitoring으로 운영합니다.
- 서울·도쿄 HTTP 가용성(10~15분)과 서울 브라우저 핵심 화면 스모크 점검(1시간)이 Grafana Cloud에서 자동 실행됩니다.
- 원장 화면의 `점검 → 시스템 상태`(`/admin/system/overview`)에서 모니터 상태·최근 실패 로그(`/api/admin/synthetics-status`)와 Grafana Cloud 대시보드 바로가기를 확인할 수 있습니다.
- `GRAFANA_SM_TOKEN`, `GRAFANA_SM_API_URL`, `GRAFANA_URL`, `GRAFANA_API_TOKEN`은 서버 전용 `/api/admin/synthetics-status`에서 Synthetic Monitoring 체크 목록과 Prometheus(`probe_success`, `probe_duration_seconds`)·Loki 실패 로그 조회에 사용합니다.

## 빌드·도구 전용 설정

아래 값은 일반 운영 비밀키 목록과 구분합니다. 전체 요구사항은 호출 코드와 package.json이 기준이며 `.env.example`는 시작용 예시입니다.

| 변수 | 동작 |
|---|---|
| `BLOG_PUBLIC_DATA_SOURCE` | `snapshot`이면 공개 조회에 생성 스냅샷 사용. dev/build가 설정 |
| `BLOG_SNAPSHOT_REQUIRED` | `true`이면 스냅샷 조회 실패 시 중단. build가 설정 |
| `SITE_CONFIG_DATA_SOURCE` | `snapshot`은 설정 스냅샷, `live`는 Supabase, `fixture`는 테스트 기본값을 사용. 설정하지 않은 런타임은 Supabase 조회가 기본 |
| `SITE_HOURS_GLOBAL_CONFIG` | 운영 진료시간 사본과 긴급 공지를 읽는 Vercel Global Config 연결 문자열. 서버 전용 |
| `GLOBAL_CONFIG` | Preview의 Global Config 연결 문자열. `SITE_HOURS_GLOBAL_CONFIG`가 없을 때 사용. 서버 전용 |
| `SITE_HOURS_GLOBAL_CONFIG_TEAM_ID` | 진료시간 사본과 긴급 공지 저장소가 속한 Vercel 팀 ID |
| `SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN` | 해당 팀의 Global Config 항목을 쓸 수 있는 Vercel API 토큰. 서버 전용 |
| `VERCEL_GIT_COMMIT_SHA` | 배포별 공개 블로그 캐시 키 분리 |
| `VERCEL_ENV`, `NODE_ENV`, `CI` | 실행 환경·모니터링·빌드 설정 분기 |

NEXT_PUBLIC 접두사 값은 브라우저 노출을 전제로 합니다. service-role 키, CLI 인증키, 외부 API 비밀키를 이 접두사로 옮기지 않습니다. env-value 관리자 API는 허용 목록의 실제 값을 반환하므로 조사 결과·로그·문서에 응답 값을 복사하지 않습니다.
