# 관리자 워크스페이스

- `/admin` 진입은 `proxy.ts`에서 인증 쿠키를 확인한 뒤 `/admin/operations/overview`로 연결한다.
- `layout.tsx`는 `AuthGuard` 안에 `AdminWorkspaceShell`을 배치한다.
- 페이지 디렉터리는 `operations/`, `content/`, `system/` URL 경로를 유지한다(구 `analysis/`·`system/settings`·`operations/indexnow`·`system/errors` 경로는 `next.config.ts`에서 리다이렉트). 메뉴 계층은 단독 `홈` + 3대분류(`분석`·`콘텐츠`·`점검`) + 단독 `설정`(`병원 정보` | `계정 관리`)이며 `lib/admin-navigation.ts`와 `components/admin/AdminWorkspaceShell.tsx`, 실제 page 파일을 함께 대조한다.
- `components/`는 화면 구현과 공유 UI를 담는다. 페이지에는 조합·라우팅을, 데이터·폼 로직에는 기존 컴포넌트와 훅을 사용한다.
- 포스트 편집·생성은 `content/posts/[slug]/page.tsx`, `content/posts/new/page.tsx`를 확인한다. 존재하지 않는 예전 growth 경로를 새 링크에 사용하지 않는다.
- 원장은 `content/tasks/page.tsx`의 검토 필요 단계에서 검토 대기 수정안을 확인한다. `content/review/page.tsx`는 기존 주소를 작업함의 수정안 영역으로 연결한다. `operations/accounts/page.tsx`는 원장용 직원 계정 상태·비밀번호·접속 관리 화면이다.
