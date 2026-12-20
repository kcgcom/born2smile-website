# born2smile-website

서울본치과 웹사이트. 한국어 전용, 김포 지역 검색을 위한 Next.js App Router 앱이며 Vercel에 배포한다.

## 작업 원칙

- 공통 규칙은 이 파일이 단일 소스다. 수정할 디렉터리의 하위 `AGENTS.md`도 읽고, 문서가 코드와 다르면 `package.json`·설정·실제 구현을 우선한다.
- 시작 시 `git status --short`로 기존 변경을 확인하고 보존한다. 요청과 무관한 수정·커밋·되돌리기를 하지 않는다.
- 복잡·모호·고위험 작업은 구현 전 코드·문서를 조사하고, 직접 확인할 수 없는 중요한 미확정 사항만 추천안과 근거를 제시해 질문한다.
- 구현 요청은 수정·검증까지 완료한다. 리뷰·조사 요청에서는 결과를 보고하며 코드 수정·발행 권한까지 추정하지 않는다.
- 마케팅 작업에는 [마케팅 준수 정책](docs/marketing/compliance.md)을 적용한다. 스킬에 포함된 배포·DB 변경·외부 전송 절차도 사용자 승인 범위 안에서만 실행한다.

## 구현 기준

- `Bun` 사용. Tailwind CSS 4 토큰은 `app/globals.css`의 `@theme inline`에 두며 별도 `tailwind.config`를 만들지 않는다.
- Supabase Admin/service-role 키는 서버 전용이며, 병원 정보 기본값(`lib/constants.ts`)은 운영 설정(`lib/site-config-supabase.ts`)이 덮어쓸 수 있으므로 실제 소비 경로를 함께 확인한다.
- 예약 발행·운영 날짜는 KST 기준이다. 메타데이터·canonical·사이트맵·JSON-LD·리다이렉트 변경 시 서로 일치하는지 확인한다.
- 한국어 UI, 시맨틱 HTML, 키보드 조작, 포커스 표시, `prefers-reduced-motion`을 유지한다.

## 검증

- 앱 코드 변경 후 `bunx tsc --noEmit`, `bun run lint`, `bun run build`를 실행하고 각 성공 여부를 구분해 보고한다.
- UI·라우팅 변경은 관련 Playwright spec(`bunx playwright test tests/<파일>.spec.ts`), 전체 회귀는 `bun run test:e2e`를 실행한다. 서버 재사용·`fixture` env·CI 조건은 `playwright.config.ts`를 따른다.
- 로컬 개발 서버를 시작하면 [HTTPS 개발 도메인](https://born2smile.dev.born2smile.co.kr/)의 홈페이지 응답을 확인해 안내하며, 실패 시 로컬 HTTP 응답과 HTTPS 오류를 함께 보고한다(`README.md` 참고).
- 문서·지침·스킬만 바꾼 경우 경로·링크·명령·스킬 메타데이터·diff를 검증하며 앱 빌드는 생략한다. `.agents/skills`를 수정한 뒤에는 `bun run sync:skills`로 `.claude/skills` 미러를 갱신하고 `bun run verify:skills`로 확인한다.
- 스냅샷·환경·기존 변경에서 비롯된 실패는 요청한 수정과 구분해 보고하며, 검사를 우회하거나 통과하지 않은 검사를 통과했다고 적지 않는다.

## 배포와 데이터

- 운영 배포는 승인된 `main` 반영(push/merge → GitHub·Vercel 자동 배포)만 사용한다. `vercel --prod`나 대시보드 수동 배포로 우회하지 않는다.
- 로컬 검증·커밋·Preview 배포·`main` 반영(운영 배포)·DB 마이그레이션 운영 적용은 각각 별도 승인 범위다.
- `.env.local`, 토큰, service-role 키, 환자·관리자 개인정보를 출력하거나 커밋하지 않는다.
- 원내 직원 전용 업무(`/staff`: 후기 안내·보험 서식·진료시간/휴진/긴급공지 관리)는 병원 내 로컬 운영 플랫폼(`clinic-ops`, `https://desk.born2smile.co.kr`)으로 이전되었다. 현재 `/staff` 및 `/staff/*`는 이전 안내 화면만 제공하며, 병원정보·링크·진료시간·예외일정·공휴일·긴급공지·공개 보험사 목록은 `/api/internal/clinic-status`로 연동된다.
- 커밋 요청 시 한국어 conventional commit 메시지를 사용한다 (`feat:`, `fix:`, `docs:` 등).

## 필요한 문서 찾기

- 디렉터리별 구현 규칙은 각 하위 `AGENTS.md`(`app/`, `components/`, `hooks/`, `lib/`, `scripts/`, `docs/`)를 읽는다.
- 시작 안내는 `README.md`, 환경변수는 `.env.example`·`docs/environment-variables.md`, 도메인 문서 목록은 `docs/AGENTS.md`를 참고한다.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
