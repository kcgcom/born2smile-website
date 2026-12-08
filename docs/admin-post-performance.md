# 포스트 성과 패널과 운영 개요

포스트 성과와 운영 개요의 현재 코드 동작을 설명한다.

## 포스트 성과 패널

포스트 목록의 각 글에서 **성과** 버튼을 누르거나 `/admin/content/posts?performance=<slug>`로 진입한다. 수정·예약 입력 상태는 그대로 두고 모달을 연다. Escape·닫기 후 포커스를 돌려주며, 본문·제목 편집과 실제 페이지/미리보기로 이동할 수 있다.

- 공개 글만 분석을 조회한다. 초안·예약 글은 공개 전 안내를 표시하고 외부 성과 API를 호출하지 않는다.
- 검색·GA4 방문·PostHog 읽기는 선택한 글을 직접 필터링한다. 상위 글 목록에 없다는 이유로 0을 만들지 않는다.
- 30일/90일 선택은 검색 반영 지연을 고려해 KST 오늘의 3일 전까지 동일한 날짜 범위를 사용한다. 검색 API는 PT, GA4는 속성 시간대, PostHog는 KST로 집계하므로 이를 화면에 표시하며 출처를 섞어 전환율을 만들지 않는다.
- DB 누적 해결·미해결·총 응답과 응답 중 해결 비율은 기간별 분석과 별도 구역에 둔다. 응답 없음은 0% 대신 ‘응답 없음’이다.
- 읽기 표본 수와 추정 읽기율, 본문 방문 중 공유 동작, 글 이용 후 문의 시도를 함께 본다. 문의 시도는 통화·예약 완료나 인과 효과가 아니다.
- 출처별 미설정/오류/정상 조회를 구분한다. 한 출처가 실패해도 다른 출처는 표시하고, 실패를 0으로 바꾸지 않는다. 기간이 바뀌면 이전 기간 수치를 숨긴다.
- 카드 노출·클릭은 `분석 → 블로그 성과 → 읽기·방문`(`/admin/operations/blog`)에서 확인한다. [카드 측정 계약](customer-analytics-card-measurement.md)

## 운영 개요

`/admin/operations/overview`에서는 처리할 오류와 검토할 콘텐츠를 확인할 수 있다.

1. **작업함 확인**에는 검토 대기 수정안, 승인 대기 제안, 막힌 작업을 표시한다.
2. **운영·색인 점검**에는 데이터 조회 실패, 색인 검사 실패·확인 필요, Sentry의 미해결 운영 오류를 표시한다.
3. **검토할 콘텐츠**에는 미발행 초안, 반복된 미해결 응답, 검색 클릭 감소 후보를 표시한다. 각 글의 편집 또는 성과 패널로 연결한다.

원장은 홈(`/admin/operations/overview`)에서 검토 대기 원고와 콘텐츠 작업함을 열 수 있다. 하단에는 상세 분석 바로가기가 있다. 구글 지도·병원 프로필 성과는 `분석 → 검색·지도 → 지도·병원 프로필`에서 확인한다. [연결 설정](environment-variables.md#google-business-profile-성과)

후보 선정은 운영용 초기 기준이며 통계적 유의성이나 콘텐츠 품질 판정이 아니다.

- 미해결 후보: 누적 응답 5건 이상, 미해결 3건 이상인 공개 글. 최대 3개를 보여준다.
- 검색 후보: 최근 30일과 이전 30일 모두 기록이 있는 글 중 이전 클릭 10회 이상, 5회 이상 감소, 30% 이상 감소. 현재도 공개된 글만 최대 3개 표시한다.
- 현재 기간에서 사라진 행을 임의로 0으로 바꿔 검색 감소 후보를 만들지 않는다. API 결과가 잘린 경우에도 후보 판정을 보류한다.
- 자료 조회에 실패하면 검토 후보를 판단할 수 없다고 표시한다.

검토 완료 표시, 본문 수정 전후 응답 분리, 자동 글 점수·노출 순위 변경은 이번 범위가 아니다.

## 구현과 검증 경계

- [글별 조회 API](../app/api/admin/blog-posts/[slug]/performance/route.ts): 관리자 인증 후 slug·기간 검증, DB의 현재 글 상태 조회, 기존 캐시 헬퍼 재사용. 부분 실패 결과는 정상 결과로 캐시하지 않는다.
- [성과 집계](../lib/admin-post-performance.ts): 공급자별 병렬 조회, 누적 응답과 기간별 데이터 분리.
- [성과 패널](../app/admin/%28dashboard%29/components/blog/PostPerformancePanel.tsx): 선택 시 지연 로드, 공통 모달 키보드 동작 재사용.
- [운영 개요](../app/admin/%28dashboard%29/components/GrowthOverviewPanel.tsx), [후보 기준](../lib/admin-overview.ts), [검색 변화 API](../app/api/admin/search-attention/route.ts).

날짜 정의 참고: [Search Console 조회 날짜](https://developers.google.com/webmaster-tools/v1/searchanalytics/query), [GA4 응답 시간대](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/ResponseMetaData).
