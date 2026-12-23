# Supabase 데이터 아키텍처

블로그 포스트의 Single Source of Truth는 **Supabase**(`blog_posts` 테이블)다. 다만 공개 블로그는 안정적인 정적 생성을 위해 `bun run dev`, `bun run build` 시점에는 빌드 직전 생성한 snapshot(`lib/blog/generated/posts-snapshot.ts`)을 기준으로 렌더링하며, 런타임 공개 조회는 Supabase 우선 + snapshot 폴백 전략을 사용한다.

> 2026-12-20 코드·마이그레이션 기준. 운영 적용 이력은 연결된 프로젝트에서 별도로 확인한다.

## 테이블 구조

### 핵심 콘텐츠·설정

| 테이블 | 키 | 용도 | 접근 |
|--------|---------|------|------|
| `blog_posts` | `slug` | 블로그 포스트와 초안의 발행 검토 요청 시각 | Supabase Admin 전용 |
| `blog_content_revisions` | `id` | 검토용 수정안과 적용 상태 | Supabase Admin 전용 |
| `blog_question_feedback` | `id`, `slug + visitor_hash` 고유 | 질문 해결 여부·구 클라이언트 호환용 선택 이유 | 서버 API 전용 |
| `blog_likes` | `slug` | 폐기된 좋아요 저장소, 025에서 기록 삭제 | 기존 조회만 유지 |
| `site_config` | `type` (`links\|clinic\|hours\|hours-exceptions\|holidays\|insurance-insurers\|schedule\|theme`) | 사이트 설정·공휴일 단일 캐시·공개 보험사 목록·발행 스케줄·시즌 테마 | Supabase Admin 전용 |
| `api_cache` | `key` | 외부 API 캐시와 관리자 검토 결과 | Supabase Admin 전용 |
| `gsc_index_status` / `gsc_index_events` / `gsc_index_monitor_runs` / `gsc_index_sitemap` | `url` / `id` / `singleton` | URL 색인 상태·검사 결과 링크·변경 이력·검사 작업·활성 사이트맵 목록 | Supabase Admin 전용 |
| `indexnow_submission_state` | `scope` | 사이트 및 게시물별 IndexNow 최근·접수 실행 상태 | Supabase Admin 전용 |
| `research_pages` | `slug` | 검증 상태를 포함한 연구 자료 페이지 | 공개 읽기 + Supabase Admin 쓰기 |
| `admin_staff_accounts` | `email` | 직원 권한과 사용 여부 | Supabase Admin 전용 |
| `admin_browser_presence` | `email + browser_id` | 관리자 브라우저의 최근 접속 상태 | Supabase Admin 전용 |
| Storage `dental-insurance-forms` | 버킷 객체 UUID PDF | *(이관됨)* 과거 치과 보험 서식 PDF 버킷. 현재 서식 관리·인쇄는 `clinic-ops`, 공개 `/insurance` 목록은 Supabase `site_config(insurance-insurers)` 사용 | 보관/미사용, Supabase Admin 전용 |

### 콘텐츠 계획

| 테이블 | 키 | 용도 | 접근 |
|--------|---------|------|------|
| `content_planner_items` | `id` | 승인된 콘텐츠 기회와 실행 상태 | Supabase Admin 전용 |

### 검색 데이터·키워드 택소노미

| 테이블 | 키 | 용도 | 접근 |
|--------|---------|------|------|
| `searchad_sync_jobs` | `id` | SearchAd 비동기 수집·후보 분석 작업 상태 | Supabase Admin 전용 |
| `searchad_snapshots` | `id` | 택소노미 버전별 SearchAd 불변 스냅샷 | Supabase Admin 전용 |
| `searchad_snapshot_pointer` | `singleton` | 현재 활성 SearchAd 스냅샷 포인터 | Supabase Admin 전용 |
| `datalab_snapshots` | `id` | 택소노미 버전별 DataLab 단기·장기 스냅샷 | Supabase Admin 전용 |
| `datalab_snapshot_pointer` | `singleton` | 현재 활성 DataLab 스냅샷 포인터 | Supabase Admin 전용 |
| `keyword_taxonomy_versions` | `id` | pending/active/archived 키워드 택소노미 버전 | Supabase Admin 전용 |
| `keyword_taxonomy_candidates` | `id` | SearchAd에서 발견한 키워드 추가 후보와 검토 상태 | Supabase Admin 전용 |

## RLS 정책

Row Level Security로 보안:

| 테이블 | 읽기 | 쓰기 | 비고 |
|--------|------|------|------|
| `blog_likes` | 기존 조회 유지 | 공개 쓰기 차단 | 025에서 `toggle_like` 실행 권한 회수 |
| `blog_question_feedback` | service_role | service_role | 공개 API에서 관리자 세션을 검증한 뒤 일반 방문자만 저장 |
| `blog_posts` | 차단 | 차단 | Supabase Admin (service_role) 전용 |
| `site_config` | 차단 | 차단 | Supabase Admin (service_role) 전용 |
| `research_pages` | 모든 사용자 | 차단 | 공개 SELECT, 쓰기는 service_role 전용 |
| 나머지 | 차단 | 차단 | RLS 정책 없이 service_role만 접근 |

관리자 API는 `app/api/admin/_lib/auth.ts`에서 Supabase access token, 원장용 CLI 키, 콘텐츠 에이전트 키의 권한을 요청 경로·메서드별로 검증한다. 직원 권한은 `lib/admin-account-store.ts`에서 조회하고 비밀번호 인증 세션을 확인한다. 권한 검증 후 service_role 클라이언트로 접근한다.

## RPC 함수

- `toggle_like(p_slug, p_user_id)`: 폐기됨, 공개 실행 권한 회수
- `get_like(p_slug)`: 구 클라이언트 호환용 읽기 함수
- `get_blog_question_feedback_stats()`: 글별 최종 해결/미해결 응답 집계, service_role만 실행
- `find_admin_staff_auth_user(account_email)`: 직원 비밀번호 설정 시 기존 Supabase Auth 사용자 ID 조회, service_role만 실행
- `record_admin_browser_presence(...)`: 관리자 브라우저 접속 상태를 3분 간격으로 스로틀 기록, service_role만 실행
- `record_indexnow_submission(p_slugs, p_run)`: 사이트·게시물별 IndexNow 실행 결과 원자적 기록, service_role만 실행
- `list_dental_insurance_forms()`: *(이관됨)* 비공개 Storage 버킷 `dental-insurance-forms` 조회용 구 RPC (현재 웹사이트에서 미사용)
- `activate_keyword_taxonomy(...)`: 새 택소노미를 즉시 활성화하고 기존 active 버전을 보관
- `save_pending_keyword_taxonomy(...)`: 검토 중인 택소노미 버전과 승인 후보 저장
- `discard_pending_keyword_taxonomy()`: pending 버전을 폐기하고 연결된 후보 상태 복원
- `refresh_keyword_taxonomy_candidates(...)`: SearchAd 후보를 최신 스냅샷 기준으로 갱신
- `publish_keyword_analysis(...)`: 택소노미와 SearchAd/DataLab 활성 포인터를 원자적으로 게시
- `cleanup_operational_retention()`: `gsc_index_monitor_runs`·`gsc_index_events`·`admin_browser_presence` 보존 기간 초과 이력 정리, `pg_cron` 또는 service_role 전용
- `get_cache_webhook_health(p_lookback_hours)`: `blog_posts`·`site_config`의 `born2smile_cache_webhook` 트리거 활성 상태와 최근 `net._http_response` 실패 요약 조회, service_role 전용

질문 해결 피드백은 공개 브라우저 DB 쓰기를 허용하지 않는다. `/api/blog/feedback`이 관리자 쿠키·토큰을 검증하고 확인 실패도 저장하지 않는다. 택소노미 함수는 public 실행 권한을 회수하고 service_role에만 허용한다.

## 폴백 전략

snapshot(`BLOG_POSTS_SNAPSHOT`)은 `bun run generate-blog-snapshot`으로 생성되며 `bun run dev`, `bun run build`에서 자동 갱신된다.

- 개발/빌드 시 공개 블로그 페이지(`/blog`, `/blog/[category]`, `/blog/[category]/[slug]`, `sitemap.xml`)는 snapshot을 기준으로 정적 생성된다.
- 런타임 공개 블로그 조회는 Supabase 우선이며, 쿼리 실패 시 snapshot으로 자동 폴백한다.
- 관리자 fresh 읽기는 Supabase를 직접 조회하되 일부 조회 함수는 실패·미설정 시 스냅샷으로 폴백한다. 쓰기는 DB에 수행하며 스냅샷 파일을 쓰기 저장소로 사용하지 않는다.
- 기본 런타임 폴백과 `BLOG_PUBLIC_DATA_SOURCE=snapshot` 강제 조회 모드를 구분한다. 빌드·개발은 강제 모드를 설정한다.
- 수동 원고 파일을 합치는 경로는 없다. 스냅샷은 마지막 생성 시점의 복사본이며 Storage 이미지까지 보존하는 전체 백업이 아니다.

관련 코드: `lib/blog-supabase.ts`

## 캐싱

`unstable_cache` + `revalidateTag` 조합 (`app/api/admin/_lib/cache.ts`).

| 대상 | TTL | 비고 |
|------|-----|------|
| GA4 트래픽 | KST 다음 자정까지, 최소 10분 | `secondsUntilMidnightKST` |
| Search Console | 6시간 | 서버 캐시 |
| DataLab | 24시간 | 서버 캐시 |
| PageSpeed | KST 날짜별 갱신 | mobile·desktop 전략별 최근 성공 결과를 `api_cache`에 유지한다. 이전 결과는 stale로 표시하며 백그라운드에서 갱신한다. 같은 인스턴스 동시 요청은 메모리 `Map`으로 합치고, 자동 측정 선점·5분 실패 쿨다운은 `api_cache`의 `psi-auto-lock-*` 키로 관리한다. |
| 검색광고 검색량 | 수집·게시 시 갱신 | SearchAd 스냅샷과 활성 포인터 사용 |
| 블로그 목록 (공개) | 1시간 | ISR `revalidate: 3600` |
| 블로그 상세 (공개) | 코드의 `CACHE_TTL` 기준 | 글별 태그를 사용하며 상세 본문과 메타데이터 조회를 재사용 |
| 블로그 목록 (관리자) | 서버 조회 캐시 없음 | `getAllPostMetasFresh` 직접 조회 |
| 질문 해결 응답 집계 | 코드의 `CACHE_TTL.POSTHOG` 기준 | `unstable_cache` |
| 사이트 설정 | 1시간 | `unstable_cache` |

CRUD 후 즉시 만료(`{ expire: 0 }`) 기준으로 태그·경로 재검증을 요청한다. 공개 블로그 변경은 목록·카테고리(이동 시 이전 카테고리 포함)·상세·OG 이미지·연관 진료 페이지·사이트맵·RSS(`/feed.xml`)를 함께 갱신하며, 비공개 초안 생성·수정·삭제는 공개 캐시를 불필요하게 무효화하지 않는다. DB 저장 성공 뒤 캐시 무효화만 실패한 경우 예외를 Sentry에 기록하고 `cacheRefreshPending` 상태로 분리해 관리자 화면에서 수동 재갱신할 수 있게 한다. 검색광고 데이터는 `lib/admin-searchad-snapshots.ts`의 수집 작업이 API에서 가져오고, SearchAd/DataLab 스냅샷과 활성 포인터를 게시한다. 소비 경로는 활성 스냅샷을 읽으며, 삭제된 일별 api_cache 래퍼를 사용하지 않는다. 수집 일정과 수동 갱신은 조회 응답 캐시와 구분한다.

## 마이그레이션

| 범위 | 마이그레이션 |
|------|-------------|
| 초기 블로그·좋아요·설정·API 캐시 | `001_initial_schema.sql`, `002_blog_category_slugs.sql` |
| 블로그 이미지 Storage 정책 | `007_blog_images_storage.sql` |
| 연구 자료와 검증 상태 | `008_research_pages.sql`, `009_research_verified.sql` |
| 제거된 AI 기능 정리 | `010_drop_ai_ops.sql`, `011_drop_ai_write_logs.sql` |
| 콘텐츠 플래너 | `012_content_planner.sql`, `019_content_planner_faq.sql` |
| SearchAd 수집·스냅샷 | `013_searchad_snapshots.sql`, `018_candidate_analysis_status.sql` |
| 키워드 택소노미·후보 거버넌스 | `014_keyword_taxonomy.sql`~`017_candidate_pending_version.sql`, `020_reset_empty_taxonomy_identity.sql` |
| DataLab 스냅샷과 분석 게시 | `015_keyword_analysis_publish.sql` |
| 수정일 정리·reviewed_date 제거 | `021_cleanup_blog_date_modified.sql`~`023_cleanup_march25_blog_date_modified.sql` |
| Search Console 색인 모니터 | `024_gsc_index_monitor.sql` |
| 질문 해결 피드백 및 기존 좋아요 삭제 | `025_blog_question_feedback.sql` |
| 블로그 수정안과 원본 버전·생명주기 관리 | `026_blog_content_revisions.sql`, `20261222223000_blog_content_revision_lifecycle.sql` |
| IndexNow 실행·게시물별 접수 상태 | `027_indexnow_runs.sql` |
| 연구 자료 조회·캐시 페이로드 최적화 | `20261122002356_reduce_cache_and_research_payloads.sql` |
| 원고 검토·직원 계정·브라우저 접속 관리 | `20261122061923_add_blog_publication_review.sql`, `20261122061940_admin_accounts_and_presence.sql`, `20261122061943_admin_staff_password_lookup.sql` |
| PageSpeed 측정 조정·대상 페이지 확장·필드 데이터 정리 및 레거시 락 테이블·RPC 제거 | `20261122061953_coordinate_pagespeed_measurements.sql`, `20261122070941_optimize_api_cache.sql`, `20261122072047_keep_latest_pagespeed_results.sql`, `20261124235239_extend_pagespeed_to_selected_pages.sql`, `20261125073602_remove_pagespeed_field_data.sql`, `20261208031600_drop_pagespeed_measurement_runs.sql` |
| 색인 활성 사이트맵 추적 및 검사 결과 링크 저장 | `20261124235140_track_active_gsc_sitemap.sql`, `20261128234409_store_gsc_inspection_result_link.sql` |
| 관리자 브라우저 접속 기록 스로틀링 | `20261125014607_throttle_admin_browser_presence.sql` |
| 치과 보험 서식 Storage 버킷·출처 메타데이터 | `20261126234604_dental_insurance_forms.sql`, `20261127015400_dental_insurance_form_sources.sql` |
| 진료시간 기본값과 날짜별 예외 일정 분리 | `20261129001146_separate_site_hours_exceptions.sql` |
| 운영 누적 이력 보존 정리 함수·주간 `pg_cron` 등록 | `20261201072601_schedule_retention_cleanup.sql` |
| DB 캐시 웹훅 트리거·`pg_net` 실패 요약 조회 RPC | `20261202060000_cache_webhook_health_rpc.sql` |
| 공휴일 단일 원천(`site_config.holidays`) 유형 추가 | `20261220082000_add_site_config_holidays_type.sql` |
| 공개 보험사 서식 목록(`site_config.insurance-insurers`) 유형 추가 | `20261220091000_add_site_config_insurance_insurers_type.sql` |
| 시즌 테마 제어(`site_config.theme`) 유형 추가 | `20261223203000_add_site_config_theme_type.sql` |

`003_ai_write_logs.sql`~`006_ai_ops_low_traffic.sql`은 과거 기능의 이력이다. 해당 테이블은 `010_drop_ai_ops.sql`과 `011_drop_ai_write_logs.sql`에서 삭제되므로 현재 스키마에 포함하지 않는다.

## DB 변경에 따른 공개 캐시 갱신

운영 Supabase에서는 `public.blog_posts`와 `public.site_config`에 각각 `born2smile_cache_webhook` 트리거가 활성화되어 있다. 두 트리거는 `INSERT`, `UPDATE`, `DELETE` 후 행 단위로 `born2smile_internal.send_cache_webhook()`을 실행한다. 같은 테이블에 대시보드에서 Database Webhook을 추가하면 이벤트가 중복 전송될 수 있다.

기본 진료시간은 `site_config.hours`, 날짜별 예외 일정(정기 공휴일 제외한 Delta)은 `site_config.hours-exceptions`, KASI/Google 공식 공휴일은 `site_config.holidays`, 공개 `/insurance` 보험사 서식 목록은 `site_config.insurance-insurers`에 저장한다. `clinic-ops`(`https://desk.born2smile.co.kr`)는 `/api/internal/clinic-status`로 병원 정보(`fax` 포함)·SNS 링크·진료시간·예외 일정·공휴일·보험사 목록을 연동한다. [예외 일정 이관](../supabase/migrations/20261129001146_separate_site_hours_exceptions.sql), [공휴일 유형 추가](../supabase/migrations/20261220082000_add_site_config_holidays_type.sql), [보험사 목록 유형 추가](../supabase/migrations/20261220091000_add_site_config_insurance_insurers_type.sql)

함수는 Supabase Vault에서 비밀값을 읽어 `pg_net`으로 `https://www.born2smile.co.kr/api/webhooks/database`에 JSON POST를 보낸다. 수신 라우트는 `Authorization: Bearer <비밀값>`을 Vercel 서버 환경변수 `DATABASE_WEBHOOK_SECRET`과 대조한다. 점검할 때 비밀값과 인증 헤더 원문은 출력하지 않는다.

1. Supabase의 `pg_trigger`에서 두 트리거의 활성 상태와 이벤트를 확인한다. 함수의 대상 URL이 운영 주소와 일치하는지, Vault에 비밀값이 등록되어 있는지 확인한다.
2. `net._http_response`에서 전송 시각의 HTTP 상태와 타임아웃 여부를 확인한다. 이 테이블은 다른 `pg_net` 요청의 응답도 보관하므로, 해당 웹훅의 결과인지 확인하려면 전송 시각과 Vercel의 수신 경로 로그를 대조한다. `204`는 수신 라우트가 이벤트를 받아 처리했다는 뜻이고, `401`이면 Vault와 운영 배포의 비밀값 설정을 확인한다.
3. 페이지 반영은 별도로 확인한다. 테스트 환경에서 병원 설정 변경과 공개 글의 수정·카테고리 이동·삭제를 재현하고, 해당 공개 페이지를 다시 요청해 변경 사항이 반영되는지 확인한다.

변경 전후 행 중 하나라도 발행 상태인 글은 글·OG 이미지·카테고리·연관 진료 페이지·목록·사이트맵·RSS 캐시를 갱신한다. 병원 설정 변경은 해당 유형의 태그를 만료하고, 발행 요일 외 설정은 루트 레이아웃과 `/llms.txt`도 재검증한다. 웹훅 수신 라우트에서 캐시 무효화가 실패하면 Sentry에 기록하고 HTTP 500을 반환한다. 매일 KST 00:05 `/api/cron/rebuild`와 `/admin/system/overview`는 `get_cache_webhook_health(24)`로 트리거 비활성·최근 24시간 실패 건수를 확인하며, 이상 감지 시 Sentry 경고를 남긴다. 수동 복구는 `/api/admin/revalidate`(블로그·병원 설정·연구 자료 화이트리스트)로 수행하고, 웹훅 전송 실패에 대비해 기존 시간 기반 재검증을 유지한다.
## 색인 검사 사이트맵 목록

색인 검사 작업과 관리자 화면은 `gsc_index_sitemap`의 활성 URL 목록을 함께 읽는다. 목록이 바뀌거나 마지막 검증일에서 KST 기준 7일이 지나면 공개 사이트맵을 현재 배포의 고정 URL 및 Supabase의 공개 글 목록과 대조한다. 보류 중인 목록은 다음 작업에서 다시 대조한다. 검증 실패 시 이전 목록으로 검사하고, 관리자 화면에서 목록 동기화 상태를 별도로 표시한다. 제거된 URL은 활성 목록에서만 빠지며 검사 상태와 이력은 보존한다.

배포 시 `20261124235140_track_active_gsc_sitemap.sql`을 새 앱 버전보다 먼저 적용한다. 이전 버전이 그 사이 목록을 갱신할 수 있으므로 가능한 한 같은 배포 작업에서 전환한다. 새 버전의 첫 정상 작업은 활성 목록을 다시 검증한다.

이전 앱 버전은 `gsc_index_status.last_seen_in_sitemap_at`의 최신 그룹을 읽는다. 이전 버전으로 되돌릴 때는 실행 중인 색인 작업이 없는 상태에서 아래 쿼리로 활성 목록의 타임스탬프 그룹을 복원하고, 복원한 그룹과 활성 목록의 URL 집합이 같은지 확인한다. 활성 목록이 비어 있으면 이 복원 절차로 진행할 수 있는지 먼저 확인한다.

```sql
with active as (
  select urls
  from public.gsc_index_sitemap
  where singleton and cardinality(urls) > 0
), marker as (
  select greatest(clock_timestamp(), max(last_seen_in_sitemap_at) + interval '1 microsecond') as seen_at
  from public.gsc_index_status
)
update public.gsc_index_status as status
set last_seen_in_sitemap_at = marker.seen_at
from active cross join marker
where status.url = any(active.urls);
```
