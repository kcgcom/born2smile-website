# 관리자 공통 UI

- `AdminAuthProvider.tsx`가 관리자 표시 상태와 세션 감지를 공유한다. `hooks/useAdminAuth.ts`는 이를 재노출한다. 컴포넌트마다 중복 세션 구독을 추가하지 않는다.
- `AuthGuard.tsx`는 대시보드 진입을 보호하고 `AdminWorkspaceShell.tsx`는 현재 경로에 따른 워크스페이스 UI를 제공한다.
- 원장 메뉴는 단독 `홈`(`/admin/operations/overview`) + 3대분류(`분석`·`콘텐츠`·`점검`) + 단독 `설정` 좌측 사이드바(모바일은 상단 1줄 바 `홈` + 3대분류 1단계 드롭다운 + `설정` 아이콘 버튼)로 구성하며, 동질 화면 2~3개짜리 항목만 페이지 내 1단 탭을 둔다. 기존 `/staff` 및 `/staff/*`는 사내 로컬 운영 콘솔(`https://desk.born2smile.co.kr`)로 이전되어 이전 안내 화면만 제공한다.
- `분석`은 검색·프로필(`검색` | `프로필`), 방문·전환(`방문` | `전환`), 블로그(`읽기·방문` | `공유` | `검색`)로 구성한다. `콘텐츠`는 트렌드(단독), 작업함(단독), 포스트(`목록` | `발행 일정` | `이미지`)로 구성한다.
- `점검`은 사이트맵·색인(`사이트맵` | `색인`), 성능, 시스템(오류 기록 + 공개 캐시 관리 + 환경변수 상태 단일 화면)로 구성한다. 단독 `설정`은 페이지 내 1단 탭(`병원 정보` | `시즌 테마`)으로 구성한다. 홈(`/admin/operations/overview`)에서도 색인 상세로 이동할 수 있다.
- 공개 화면의 관리자 진입 버튼은 `components/layout/Header.tsx`에 통합한다. 블로그 편집 모드·관리자 경로에서의 숨김 동작을 보존한다.
- `AdminChrome.tsx`의 버튼·링크·표면·상태 UI를 재사용한다.
- `InlineBlogEditButton.tsx`, `InlineResearchEditButton.tsx`의 편집은 공개 표시와 분리하고, 저장 실패 시 작성 내용을 보존한다.
- `PublishPopup.tsx`, `AdminDraftBar.tsx`는 발행 흐름에 연결된다. 날짜 추천과 발행 요청은 `hooks/usePublishPopup.ts`도 함께 확인한다.
- 브라우저의 localStorage 플래그는 성능·표시 최적화용이다. 서버 접근은 관리자 API의 인증을 거쳐야 한다.
