---
name: website-ui-audit
description: 서울본치과 웹사이트의 접근성, 반응형 레이아웃, 디자인 일관성을 감사할 때 사용한다. 단순 색상·문구 변경에는 적용하지 않는다.
---

# 웹사이트 UI 감사

- 공개 UI의 기준은 [DESIGN.md](../../../DESIGN.md), 실제 색상·간격 토큰과 폰트는 [globals.css](../../../app/globals.css)와 [fonts.ts](../../../lib/fonts.ts)다. 헤더·플로팅 CTA의 포커스·Escape·본문 가림은 [레이아웃 지침](../../../components/layout/AGENTS.md)을 함께 확인한다.
- 관리자·직원 UI는 [AdminChrome](../../../components/admin/AdminChrome.tsx)과 [관리자 UI 지침](../../../components/admin/AGENTS.md)을 기준으로 삼는다.
- 주요 UI 회귀 기준은 [헤더 테스트](../../../tests/header.spec.ts), [터치 영역 테스트](../../../tests/mobile-touch-targets.spec.ts), [데스크톱 플로팅 CTA 테스트](../../../tests/desktop-floating-cta.spec.ts), [예약·전화 링크 테스트](../../../tests/naver-booking.spec.ts), [관리자 UX 테스트](../../../tests/admin-ux.spec.ts)에서 확인한다.
- 감사 요청에서는 문제 위치(파일·뷰포트)·원인·권장 수정안을 심각도순으로 보고하며, 별도 수정 지시 없이 코드를 변경하지 않는다.
- 로컬 서버나 테스트 환경이 가능하면 모바일(360px)·데스크톱(1280px+) 실화면 캡처를 직접 확인해 텍스트 찌그러짐·줄바꿈·정렬을 함께 보고한다.
