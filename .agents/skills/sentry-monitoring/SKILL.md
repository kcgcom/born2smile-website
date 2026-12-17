---
name: sentry-monitoring
description: 서울본치과 웹사이트(born2smile/website)의 Sentry 오류를 조회·분류·점검하거나 해결(Resolve)할 때 사용한다.
---

# 서울본치과 Sentry 오류 점검

## 조회 범위와 도구

- **대상 프로젝트 고정**: 조직 `born2smile`(리전 `https://us.sentry.io`), 프로젝트 `website`만 조회한다. 같은 조직의 다른 프로젝트(`eunkyobaek` 등)는 명시적 요청 없이 조회·변경하지 않는다.
- **도구 우선순위**: 연결된 Sentry MCP 도구(Antigravity에서는 `sentry_sentry`)를 우선 사용한다. 관리자 화면 조회 계약은 [sentry-issues API](../../../app/api/admin/sentry-issues/route.ts)와 [환경변수 문서](../../../docs/environment-variables.md)를 따른다.
- **환경 구분**: 운영 장애 판단은 `environment:production is:unresolved`를 기준으로 한다. [sentry-options.ts](../../../sentry-options.ts)의 `isSentryEnabled`는 `development`가 아닐 때 활성화되므로 `preview`·`development` 이벤트는 운영과 분리해 보고한다.

## 점검 및 분류 기준

1. **이슈 내부 이벤트 확인**: 최신 `culprit`만 보지 않고 이슈 내 이벤트 목록(`transaction`, 발생 시각 KST, 릴리스, 반복 횟수, 영향 사용자 수)으로 일시적 지연과 반복 장애를 구분한다.
2. **현재 코드·커밋 대조**: 스택트레이스 대상 파일과 `git log` / `git show`·최근 릴리스 변경을 대조해 이미 수정·제거된 코드의 잔여 이슈인지, 현재 코드의 진행 중 버그인지 판정한다.
3. **분류 기준**:
   - **`SupabaseTimeoutError` / `TIMEOUT` (`SupabaseError`)**: [supabase-admin.ts](../../../lib/supabase-admin.ts)의 10초 제한과 호출 라우트의 쿼리 부하(N+1, 동시 호출, 대용량 응답)를 확인한다. 같은 시각 여러 단순 `SELECT` 라우트가 함께 만료되면 일시적 DB/네트워크 지연 가능성이 높다.
   - **그 밖의 예외**: 스택트레이스 발생 파일과 최근 변경을 대조해 재현 여부와 수정 필요성을 판정한다.
4. **수집·스크러빙 설정 확인**: 클라이언트 초기화는 [instrumentation-client.ts](../../../instrumentation-client.ts), 서버 초기화는 [instrumentation.ts](../../../instrumentation.ts), PII 제거·Supabase 에러 변환·`/api/` 트랜잭션 그룹핑은 [sentry-options.ts](../../../sentry-options.ts), 환경 판별은 [next.config.ts](../../../next.config.ts)를 기준으로 확인한다.

## 조치와 보안 원칙

- **정기 점검·조사 모드**: 조회·요약 요청에서는 이슈 상태를 임의로 변경(Resolve/Ignore)하거나 코드를 수정하지 않고 원인·심각도·권장 조치를 보고한다.
- **Resolve/Ignore 기준**: 원인 확인과 필요한 수정·검증(또는 일시적 오류 확인)이 끝난 뒤 사용자 승인 하에 처리하며, 이슈 활동 코멘트(`reason`)에 근거 커밋·확인 결과를 남긴다.
- **보안·PII**: `.env.local`, 토큰, DSN 키, 관리자·환자 개인정보를 출력·커밋·보고서에 포함하지 않는다. `.env.local`의 `SENTRY_READ_TOKEN`은 관리자 대시보드 읽기 전용으로 유지하고, 이슈 상태 변경 등 쓰기 작업은 Sentry MCP 인증을 사용한다.
