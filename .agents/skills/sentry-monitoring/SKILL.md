---
name: sentry-monitoring
description: 서울본치과 웹사이트(born2smile/website)의 Sentry 오류를 조회·분류·점검하거나 해결(Resolve)할 때 사용한다.
---

# 서울본치과 Sentry 오류 점검

## 조회 범위와 도구

- **대상 프로젝트 고정**: 조직 `born2smile`, 프로젝트 `website`만 조회한다. 같은 조직의 다른 프로젝트(`eunkyobaek` 등)는 명시적 요청 없이 조회·변경하지 않는다.
- **도구 우선순위**: Sentry MCP 플러그인(`sentry_sentry`)을 우선 사용한다. 관리자 화면 조회 계약과 환경변수 기준은 [sentry-issues API](../../../app/api/admin/sentry-issues/route.ts)와 [환경변수 문서](../../../docs/environment-variables.md)를 따른다.
- **환경 구분**: 운영 장애 판단은 `environment:production is:unresolved`를 기준으로 한다. `preview`·`development` 이벤트는 운영 장애와 분리해 보고한다.

## 점검 및 분류 기준

1. **이슈 내부 이벤트 확인**: 최신 `culprit`만 보지 않고 이슈에 포함된 이벤트들의 `transaction`, 발생 시각(KST), 반복 횟수, 영향 사용자 수를 함께 확인해 일시적 지연인지 반복 장애인지 구분한다.
2. **Supabase 타임아웃(`SupabaseTimeoutError` / `TIMEOUT`)**: [supabase-admin.ts](../../../lib/supabase-admin.ts)의 10초 제한과 호출 라우트의 쿼리 부하(N+1, 동시 호출, 대용량 응답)를 확인한다. 단일 시각에 여러 단순 `SELECT` 라우트가 동시에 만료된 경우 일시적 DB/네트워크 지연 가능성이 높다.
3. **일반 코드·외부 API 예외**: 스택트레이스 기준 발생 파일과 최근 릴리스 변경을 대조해 재현 여부와 코드 수정 필요성을 판정한다.
4. **수집 품질 확인**: [sentry-options.ts](../../../sentry-options.ts)의 PII 제거, `/api/...` 라우트별 fingerprint 분리, 로컬 `development` 기본 비활성화(`NEXT_PUBLIC_SENTRY_ENABLE_DEV=true` opt-in)가 유지되는지 점검한다.

## 조치와 보안 원칙

- **정기 점검·조사 모드**: 이슈 조회·요약 요청에서는 이슈 상태를 임의로 변경(Resolve/Ignore)하거나 코드를 수정하지 않고 원인·심각도·권장 조치를 보고한다.
- **Resolve 기준**: 원인 확인과 필요한 코드 수정·검증(또는 일시적 오류 확인)이 끝난 뒤 사용자 승인 하에 Resolve하며, 활동 코멘트(`reason`)에 확인 근거와 조치 내용을 남긴다.
- **보안·PII**: `.env.local`, 토큰, DSN 키, 관리자·환자 이메일 등 개인정보를 출력·커밋·보고서에 포함하지 않는다.
