# Sentry · Checkly 오류 모니터링 현황 및 향후 과제

> 작성 시점: 2026-12-24 KST. 이 문서는 현재 구현된 모니터링 구성과 2026-12-23~24 점검 결과, 향후 무인 대응 자동화 검토 내용을 정리한 기록입니다. 설계안·후보 항목은 아직 구현되지 않았으며 운영 보장 사항이 아닙니다.

## 1. 현재 구현 상태

### 1.1 Sentry (앱 내부 오류)

- **대상**: 조직 `born2smile`, 프로젝트 `website` (`production` 환경)
- **원장 화면 조회**: `/admin/system/overview` → `/api/admin/sentry-issues` (`SENTRY_READ_TOKEN` 또는 `SENTRY_AUTH_TOKEN` 사용, 상세는 [환경변수 문서](environment-variables.md) 참고)
- **일일 점검 자동화**: 로컬 Antigravity 스케줄(`sentry-daily-check`, 매일 08:00 KST)에서 `born2smile/website`와 `eunkyo-website`를 함께 점검

### 1.2 Checkly (외부 가용성 · 스모크)

- **대상**: Vercel Marketplace Checkly 연동 (`born2smile` 리소스)
  - `born2smile.co.kr uptime` (15분 주기)
  - `born2smile.co.kr core smoke` (3시간 주기, 서울 `ap-northeast-2` · 도쿄 `ap-northeast-1`)
- **원장 화면 API 연동 (구현·배포 완료, 커밋 `64a538b`)**:
  - 타입·포맷·오류 추출 유틸: [lib/admin-checkly.ts](../lib/admin-checkly.ts)
  - 원장 전용 API 라우트: [app/api/admin/checkly-status/route.ts](../app/api/admin/checkly-status/route.ts) (`CHECKLY_API_KEY` · `CHECKLY_ACCOUNT_ID` 사용, 장애 모니터는 최근 실패 결과 1건의 리전·시각·오류 메시지 추출)
  - 시스템 상태 UI: [ChecklyStatusSection.tsx](../app/admin/(dashboard)/components/ChecklyStatusSection.tsx), [MonitoringOverview.tsx](../app/admin/(dashboard)/components/MonitoringOverview.tsx)
  - 단위 테스트: [tests/admin-checkly.test.ts](../tests/admin-checkly.test.ts)

## 2. 2026-12-23~24 Checkly 점검 및 정책 결정

- **발생 이력**: `born2smile.co.kr core smoke`에서 12월 20일~24일 간헐적 `Minified React error #418` (hydration mismatch) 실패가 있었으나 12월 24일 10:40 KST(`ap-northeast-2`, `ap-northeast-1`) 복구 알림 이후 정상 상태.
- **Checkly 요금제 리전 제약**:
  - 12월 16일 트라이얼 전환 이후 기존 서울(`ap-northeast-2`)·도쿄(`ap-northeast-1`) 리전은 실행이 유지되고 있으나, 체크 설정(예: 스모크 스크립트 로그 보강)을 편집·저장하려면 현재 요금제 허용 리전(`us-east-1`, `us-west-1`, `eu-central-1`, `eu-west-2`, `ap-southeast-1`, `ap-southeast-2` 중 2~3개)으로 변경해야 함.
  - **결정**: 한국 사용자 기준 가용성 모니터링이 우선이므로 Checkly 체크를 수정하지 않고 기존 서울·도쿄 설정을 유지한다.

## 3. 향후 이어서 작업할 과제 (미구현)

### 3.1 `eunkyo-website` Checkly API 연동

- `born2smile-website` 커밋 `64a538b`와 동일한 패턴으로 `/api/admin/checkly-status` 및 관리자 시스템 상태 UI, 단위 테스트, 환경변수 목록을 적용한다.

### 3.2 무인 감시 · 예외 기반 자동 대응 설계 (검토 중)

- **배경 및 제외 방향**:
  - 원내 `desk.born2smile.co.kr`(`clinic-ops`)에 직원용 경고를 띄우면 진료·접수 업무를 방해할 수 있어 제외.
  - Discord 등 상시 메신저는 알림 피로도가 높아 제외.
  - PC의 Antigravity 앱이 꺼져 있어도 감시가 멈추지 않도록 상시 서버 기반 경량 워커를 우선 검토.
- **목표 동작 원칙 (Exception-only + 생존 확인)**:
  - **단기 주기 (예: 15분) — Checkly**: 모든 모니터 정상이면 무음 종료, 신규 미복구 장애 감지 시에만 중복 방지 상태 기록 후 1차 분석·보고.
  - **장기 주기 (예: 6~12시간 또는 일 1회) — Sentry**: 신규/미해결 운영 오류 발견 시에만 상세 분석·보고.
  - **일일 1회 생존 확인**: 감시 워커 정상 가동 여부를 1~2줄로 간단히 기록.
  - **권한 경계**: 코드·커밋·운영 배포·Sentry Resolve는 자동 실행하지 않고 원인 분석 및 수정안 보고까지만 수행.
- **후보 아키텍처 (택1 또는 조합)**:
  1. **Proxmox LXC 201 (`workspace`, Ubuntu 26.04.1 LTS) 기반**:
     - 경량 타이머 스크립트가 API를 폴링하고, 장애 감지 시에만 같은 LXC의 `agy` CLI (`agy -p`)를 호출해 1차 분석 수행.
     - *주의*: LXC 202(`clinic-ops`)는 운영 서버이므로 AI CLI/저장소 클론을 두지 않는다. LXC 201에 `agy login --no-browser` 적용 시 재부팅·새 세션에서도 `agy login --status`가 유지되는지 키링 동작을 먼저 검증해야 한다.
  2. **클라우드 경량 감시 + 로컬 분석 (추후 재검토)**:
     - Vercel Cron(또는 Checkly/Sentry 웹훅)으로 Supabase `monitoring_incidents`에 중복 제거 후 적재·백업 알림만 보내고, 실제 코드 분석은 로컬 Antigravity에서 처리하는 방식.
