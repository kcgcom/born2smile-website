# 관리자 공통 UI

- `AdminAuthProvider.tsx`가 관리자 표시 상태와 세션 감지를 공유한다. `hooks/useAdminAuth.ts`는 이를 재노출한다. 컴포넌트마다 중복 세션 구독을 추가하지 않는다.
- `AuthGuard.tsx`는 대시보드 진입을 보호하고 `AdminWorkspaceShell.tsx`는 현재 경로에 따른 워크스페이스 UI를 제공한다.
- 원장 메뉴는 운영(`/admin/operations/*`)·콘텐츠(`/admin/content/*`)·시스템(`/admin/system/*`) 3축으로 구성한다. 원장과 직원은 스태프 메뉴의 휴진일 설정에서 같은 기능으로 긴급 공지와 날짜별 예외 일정을 관리한다. `/staff`의 홈에서는 병원 정보와 기본 진료시간을 조회하고, 환자안내는 리뷰 안내를 연다.
- 콘텐츠의 작업함에서 작업 목록·수정안 검토, 추천 작업, 기회 분석, 검색 트렌드·키워드를 연다. 게시물 관리에서 포스트, 발행 일정, 이미지를 연다. 메뉴에서 포스트로 이동하면 발행 상태 필터를 적용한다.
- 운영의 설정에서 병원 정보·진료시간과 계정·접속 관리를 연다. 시스템은 모니터링 요약에서 시작하며 성능·오류 기록·색인 상태·IndexNow 상세로 이동할 수 있다. 개발에서 프로젝트 현황과 레퍼런스를 연다. 운영의 TODAY에서도 색인 상세로 이동할 수 있다.
- `AdminFloatingButton.tsx`는 공개 화면의 관리자 진입 버튼이다. 블로그 편집 모드·관리자 경로에서의 숨김 동작을 보존한다.
- `AdminChrome.tsx`의 버튼·링크·표면·상태 UI를 재사용한다.
- `InlineBlogEditButton.tsx`, `InlineResearchEditButton.tsx`의 편집은 공개 표시와 분리하고, 저장 실패 시 작성 내용을 보존한다.
- `PublishPopup.tsx`, `AdminDraftBar.tsx`는 발행 흐름에 연결된다. 날짜 추천과 발행 요청은 `hooks/usePublishPopup.ts`도 함께 확인한다.
- 브라우저의 localStorage 플래그는 성능·표시 최적화용이다. 서버 접근은 관리자 API의 인증을 거쳐야 한다.
