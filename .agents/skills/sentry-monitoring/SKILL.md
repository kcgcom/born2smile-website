---
name: sentry-monitoring
description: 서울본치과 웹사이트(born2smile/website)의 Sentry 오류를 조회·분류·점검하거나 해결(Resolve)할 때 사용한다.
---

# 서울본치과 Sentry 오류 점검

- **대상**: 조직 `born2smile`, 프로젝트 `website`만 조회한다. 같은 조직의 다른 프로젝트는 명시적 요청 없이 조회·변경하지 않는다. Sentry MCP 도구가 있으면 우선 사용하고, 관리자 화면 조회 계약은 [sentry-issues API](../../../app/api/admin/sentry-issues/route.ts)와 [환경변수 문서](../../../docs/environment-variables.md)를 따른다.
- **운영 장애 기준**: `environment:production is:unresolved`. `preview`·`development` 이벤트는 분리해 보고한다.
- **분류**: 최신 `culprit`만 보지 말고 이슈 내 이벤트의 `transaction`, 발생 시각(KST), 반복 횟수, 영향 사용자 수로 일시적 지연과 반복 장애를 구분한다.
  - `SupabaseTimeoutError`/`TIMEOUT`: [supabase-admin.ts](../../../lib/supabase-admin.ts)의 10초 제한과 호출 라우트의 쿼리 부하(N+1, 동시 호출, 대용량 응답)를 확인한다. 같은 시각 여러 단순 `SELECT` 라우트가 함께 만료되면 일시적 DB/네트워크 지연 가능성이 높다.
  - 그 밖의 예외: 스택트레이스의 발생 파일과 최근 릴리스 변경을 대조해 재현 여부와 수정 필요성을 판정한다.
- **조치**: 조회·요약 요청에서는 이슈 상태를 바꾸거나 코드를 수정하지 않고 원인·심각도·권장 조치를 보고한다. Resolve는 원인 확인과 수정·검증(또는 일시적 오류 확인) 후 사용자 승인 하에 하고, 이슈 활동 코멘트(`reason`)에 근거와 조치를 남긴다.
