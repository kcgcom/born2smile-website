# app/admin/

- `layout.tsx`는 관리자·직원 영역의 검색 노출을 막고 워크스페이스 `<main>` 컨테이너를 제공한다. 공개 UI·분석 스크립트는 `app/(public)/layout.tsx`로 분리되어 있다.
- `login/page.tsx`는 원장의 Google 로그인 화면이다. 기존 직원 전용 페이지(`/staff`)는 병원 로컬 운영 콘솔(`https://desk.born2smile.co.kr`)로 이전되어 현재 `/staff` 및 `/staff/*`는 이전 안내 화면만 제공한다.
- `(dashboard)/layout.tsx`가 `AuthGuard`와 `AdminWorkspaceShell`을 적용한다. 로그인 화면까지 이 가드로 감싸지 않는다.
- `preview/[category]/[slug]/page.tsx`는 초안 미리보기 경로다. 공개 블로그의 발행일·발행 상태 필터와 미리보기 권한을 혼동하지 않는다.
- 클라이언트 가드는 UI 접근 제어다. 데이터 변경 권한은 관리자 API에서 다시 검증한다.
- 로그인·로그아웃 변경은 `lib/admin-session.ts`, `lib/admin-google-oauth.ts`, `lib/admin-auth.ts`, `app/api/admin/auth/*`, `components/admin/WorkspaceLogin.tsx`, `components/admin/AuthGuard.tsx`, `components/admin/AdminAuthProvider.tsx`를 함께 확인한다. 서버 권한은 `lib/admin-role-server.ts`, `lib/server-admin-check.ts`, `app/api/admin/_lib/auth.ts`에서 확인한다.
