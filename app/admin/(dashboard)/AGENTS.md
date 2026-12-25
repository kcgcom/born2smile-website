# 관리자 워크스페이스

- `/admin` 진입은 `proxy.ts`에서 인증 쿠키를 확인한 뒤 `/admin/operations/overview`로 연결한다.
- `layout.tsx`는 `AuthGuard` 안에 `AdminWorkspaceShell`을 배치한다.
- 페이지 디렉터리는 `operations/`, `content/`, `system/` URL 경로를 유지한다(구 `analysis/`·`system/settings`·`operations/indexnow`·`system/errors`·`operations/accounts` 경로는 `next.config.ts`에서 리다이렉트). 메뉴 계층은 단독 `홈` + 3대분류(`분석`·`콘텐츠`·`점검`) + 단독 `설정`이며 `lib/admin-navigation.ts`와 `components/admin/AdminWorkspaceShell.tsx`, 실제 page 파일을 함께 대조한다.
- `components/`는 화면 구현과 공유 UI를 담는다. 페이지에는 조합·라우팅을, 데이터·폼 로직에는 기존 컴포넌트와 훅을 사용한다.
- 포스트 편집·발행은 공개 글(`/blog/{category}/{slug}`) 및 미리보기(`/admin/preview/{category}/{slug}`)의 인라인 편집기를 사용한다. 존재하지 않는 예전 growth 경로를 새 링크에 사용하지 않는다.
- 원장은 `content/revisions/page.tsx`에서 검토 대기 수정안과 발행 요청 초안을 확인하고, `content/tasks/page.tsx`에서 제안·작업 진행 상태를 관리한다.
