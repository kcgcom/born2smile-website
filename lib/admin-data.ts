// =============================================================
// 관리자 대시보드 데이터 모듈
// 개선 항목과 블로그 통계
// =============================================================

// -------------------------------------------------------------
// 개선 항목 데이터
// -------------------------------------------------------------

export type Priority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
export type ImprovementStatus = "done" | "pending" | "owner-decision";

export interface ImprovementItem {
  id: string;
  title: string;
  priority: Priority;
  status: ImprovementStatus;
  description: string;
}

export const IMPROVEMENT_LAST_SYNC = "2026-12-03";

export const IMPROVEMENT_ITEMS: ImprovementItem[] = [
  // 최근 개선 항목은 우선순위별 목록에서 먼저 표시한다.
  { id: "h40", title: "관리자 메뉴 좌측 사이드바·모바일 1줄 드롭다운 개편", priority: "HIGH", status: "done", description: "기존 상단 3단 가로 탭을 단독 홈 + 3대분류(분석·콘텐츠·점검) + 단독 설정 좌측 사이드바와 모바일 1줄 바(홈·3대분류 드롭다운·설정 아이콘)로 전환. 동질 2화면(설정 포함)만 페이지 내 1단 탭을 유지하고 단일 브랜드 블루 강조색, 내부 전용 배지, 1024px 반응형 그리드를 정리" },
  { id: "h39", title: "공개 캐시 무효화 안정화와 웹훅 감시·수동 복구", priority: "HIGH", status: "done", description: "DB 저장과 공개 캐시 무효화 상태를 분리하고 born2smile_cache_webhook 트리거·실패 감시 RPC와 관리자 수동 재갱신 흐름을 확장" },
  { id: "h38", title: "안정성 가드·CrUX 기기별/TTFB 분석·보존 정리 자동화", priority: "HIGH", status: "done", description: "Supabase 타임아웃·캐시 용량 가드, 비-JWT 인증 사전 차단, 미저장 이탈 방지 확대, CrUX 기기별·TTFB 성능 분석, Vercel Cron 안정화 및 Supabase pg_cron 보존 정리를 추가" },
  { id: "m60", title: "코드베이스 구조 리팩터링과 스냅샷 병렬화", priority: "MEDIUM", status: "done", description: "대형 관리자 컴포넌트·API 도메인 서비스 분리, 블로그 편집기 지연 로딩, 스냅샷 병렬 오케스트레이터 도입, 잔여 any 제거 및 공개·관리자·직원 라우트 정리" },
  { id: "h37", title: "관리자 첫 화면과 색인 요약 최적화", priority: "HIGH", status: "done", description: "관리자 첫 화면의 로딩 상태를 정리하고, 오늘 할 일의 색인 카드는 요약 전용 응답을 사용하도록 변경" },
  { id: "h36", title: "운영 오류 모니터링", priority: "HIGH", status: "done", description: "운영 개요에 미해결 오류를 표시하고 시스템 메뉴에 Sentry 오류 기록을 추가. 환경 이름과 운영 이슈 조회 토큰을 구분" },
  { id: "h35", title: "직원 업무와 관리자 권한 분리", priority: "HIGH", status: "done", description: "원장 Google 로그인과 직원 비밀번호 로그인을 분리. 원장은 계정·접속 상태를 관리하고 직원은 별도 업무 화면을 사용" },
  { id: "h34", title: "진료시간 장애 대비와 휴진일 설정", priority: "HIGH", status: "done", description: "공개 진료시간 장애 대비 사본과 재동기화 기능을 마련하고 직원 휴진일 설정 동선을 정리" },
  { id: "h33", title: "에이전트 콘텐츠 작업함과 수정안 검토", priority: "HIGH", status: "done", description: "작업 제안·승인·진행 보고와 수정안 검토를 작업함에서 연결. 원본 버전이 달라지면 적용 전에 충돌을 알림" },
  { id: "m59", title: "미사용 코드와 운영 문서 정리", priority: "MEDIUM", status: "done", description: "호출처 없는 관리자 API 메서드와 이전 화면 코드, 중복 분석 문서를 정리. 현행 측정 명세와 감사·평가 기록을 보존" },
  { id: "m58", title: "색인 검사와 제출 상태 확인", priority: "MEDIUM", status: "done", description: "활성 사이트맵 목록의 동기화 상태와 검사 결과를 구분하고, 포스트별 IndexNow 제출 상태를 확인할 수 있게 함" },
  { id: "m57", title: "직원 보험 양식과 환자 안내", priority: "MEDIUM", status: "done", description: "보험 양식 원본·안내 주소 등록과 PDF 미리보기, 병원 정보 자동 입력, 환자 안내 링크를 직원 업무 화면에 연결" },
  { id: "m56", title: "긴급 공지 설정", priority: "MEDIUM", status: "done", description: "관리자와 직원이 긴급 공지 문구와 표시 날짜를 설정하고 공개 배너에 반영할 수 있게 함" },
  { id: "m55", title: "네이버·구글 리뷰 안내", priority: "MEDIUM", status: "done", description: "환자용 리뷰 안내 페이지와 직원용 공유 링크를 추가하고 네이버·구글 후기 작성 경로를 제공" },
  { id: "m54", title: "글별 성과와 읽기 측정", priority: "MEDIUM", status: "done", description: "포스트 성과 패널과 방문·읽기 분석에서 검색, 방문, 읽기, 질문 해결 피드백을 확인할 수 있게 함" },

  // =================================================================
  // CRITICAL
  // =================================================================
  { id: "c1", title: "CSP + HTTP 보안 헤더", priority: "CRITICAL", status: "done", description: "CSP, X-Frame-Options, HSTS, nosniff, Referrer-Policy, Permissions-Policy" },
  { id: "c2", title: "JSON-LD 이미지 URL 수정", priority: "CRITICAL", status: "done", description: "/opengraph-image → /images/og-image.jpg 경로 수정" },
  { id: "c3", title: "React 안티패턴 수정", priority: "CRITICAL", status: "done", description: "Header setState 렌더 중 호출 → useEffect, Share 버튼 setTimeout 누수 → useRef cleanup" },
  { id: "c4", title: "Supabase RLS 보안 규칙 설정", priority: "CRITICAL", status: "done", description: "공개 콘텐츠 조회와 관리자 데이터 접근을 분리. 질문 해결 피드백은 검증된 서버 API를 통해 저장" },

  // =================================================================
  // HIGH
  // =================================================================
  { id: "h1", title: "이미지 최적화 (next/image)", priority: "HIGH", status: "done", description: "모든 이미지를 next/image로 변환, lazy loading" },
  { id: "h2", title: "시맨틱 HTML + ARIA", priority: "HIGH", status: "done", description: "시맨틱 태그, ARIA 라벨, skip link, 키보드 접근성" },
  { id: "h3", title: "JSON-LD 구조화 데이터", priority: "HIGH", status: "done", description: "Dentist, BlogPosting, FAQ, Breadcrumb, AggregateRating, CollectionPage" },
  { id: "h4", title: "색상 대비 WCAG AA", priority: "HIGH", status: "done", description: "text-gray-400→500, text-size-adjust: 100%, 모든 텍스트/배경 4.5:1 이상" },
  { id: "h5", title: "Sitemap + robots.txt", priority: "HIGH", status: "done", description: "동적 sitemap (개별 lastModified), 블로그 포스트 포함, /admin disallow" },
  { id: "h6", title: "블로그 시스템 구축", priority: "HIGH", status: "done", description: "포스트 발행, 카테고리/태그, 예약 발행, 무한 스크롤" },
  { id: "h7", title: "모바일 반응형 최적화", priority: "HIGH", status: "done", description: "모바일 퍼스트, 터치 타겟 44px, FloatingCTA 내비게이션" },
  { id: "h8", title: "Framer Motion / FAQ 최적화", priority: "HIGH", status: "done", description: "Header: CSS grid 애니메이션, FAQ: native details/summary 전환" },
  { id: "h9", title: "Supabase 인증 클라이언트 지연 초기화", priority: "HIGH", status: "done", description: "브라우저 인증 클라이언트를 첫 사용 시 생성하고 이후 재사용" },
  { id: "h10", title: "질문 해결 피드백 직접 접근 제한", priority: "HIGH", status: "done", description: "피드백 테이블의 브라우저 직접 읽기·쓰기를 제한하고 이전 좋아요 RPC의 실행 권한을 회수" },
  { id: "h11", title: "블로그 카드 인터랙티브 수정", priority: "HIGH", status: "done", description: "Link/button 중첩 → z-index 분리, 키보드 내비 정상화" },
  { id: "h12", title: "aria-live 영역 추가", priority: "HIGH", status: "done", description: "블로그 필터 결과 aria-live='polite', 빈 결과 role='status'" },
  { id: "h13", title: "스크롤 이벤트 스로틀링", priority: "HIGH", status: "done", description: "Header scroll: requestAnimationFrame + passive: true" },
  { id: "h14", title: "별점/전화 버튼 접근성", priority: "HIGH", status: "done", description: "별점 aria-label, 전화 버튼 min-h-[44px] 터치 타겟" },
  { id: "h15", title: "관리자 대시보드", priority: "HIGH", status: "done", description: "Supabase Auth Google 로그인, 이메일 화이트리스트, 개선 현황/블로그 통계" },
  { id: "h16", title: "페이지별 OG 이미지 차별화", priority: "HIGH", status: "done", description: "opengraph-image.tsx로 동적 OG 이미지 생성 — 진료 과목별(6종) + 블로그 카테고리별(7종) + 블로그 포스트별 제목 표시" },
  { id: "h17", title: "모바일 메뉴 포커스 트랩", priority: "HIGH", status: "done", description: "메뉴 오픈 시 Tab 키 이탈 방지 + Escape 키 닫기" },
  { id: "h18", title: "네이버 진료예약 운영 확정", priority: "HIGH", status: "done", description: "온라인 진료예약은 네이버 예약으로 운영. 홈페이지와 상담 안내에서 네이버 예약으로 연결" },

  // =================================================================
  // MEDIUM
  // =================================================================
  { id: "m1", title: "블로그 질문 해결 피드백", priority: "MEDIUM", status: "done", description: "좋아요를 글 하단의 해결·미해결 응답으로 대체. 글별 응답 건수를 관리자 화면에 표시" },
  { id: "m2", title: "카카오맵 통합", priority: "MEDIUM", status: "done", description: "주소 기반 geocoding + 폴백 좌표, HTTPS 명시" },
  { id: "m3", title: "환자 후기 섹션", priority: "MEDIUM", status: "done", description: "네이버/구글 리뷰 6개 표시, JSON-LD Review 스키마" },
  { id: "m4", title: "블로그 공유 버튼 통합", priority: "MEDIUM", status: "done", description: "Web Share API + 클립보드 폴백, 코드 중복 제거" },
  { id: "m5", title: "예약 발행 + IndexNow", priority: "MEDIUM", status: "done", description: "Vercel Cron 기반 예약 발행 재검증 + 새 포스트 자동 검색엔진 알림" },
  { id: "m6", title: "로컬 폰트 최적화", priority: "MEDIUM", status: "done", description: "Pretendard, Noto Serif KR woff2, Gowun Batang preload: false" },
  { id: "m7", title: "진료↔블로그 교차 참조", priority: "MEDIUM", status: "done", description: "진료 상세에 관련 블로그 포스트 표시, 날짜순 정렬" },
  { id: "m8", title: "코드 중복 제거", priority: "MEDIUM", status: "done", description: "formatDate → lib/format.ts, NAV_ITEMS → lib/constants.ts 중앙화" },
  { id: "m9", title: "메타데이터 자동 생성", priority: "MEDIUM", status: "done", description: "빌드 시 포스트에서 메타 자동 추출, readTime 자동 계산" },
  { id: "m10", title: "블로그 랜덤 셔플 표시", priority: "MEDIUM", status: "done", description: "SSR 최신순 + CSR Fisher-Yates 셔플" },
  { id: "m11", title: "BlogPosting headline 제한", priority: "MEDIUM", status: "done", description: "JSON-LD headline .slice(0, 110) 적용" },
  { id: "m12", title: "MedicalWebPage 스키마 보강", priority: "MEDIUM", status: "done", description: "medicalAudience: Patient, specialty: Dentistry 추가" },
  { id: "m13", title: "블로그 허브 CollectionPage", priority: "MEDIUM", status: "done", description: "CollectionPage + ItemList JSON-LD 스키마 추가" },
  { id: "m14", title: "Contact 페이지 SEO", priority: "MEDIUM", status: "done", description: "김포치과 예약, 김포한강신도시 치과 등 로컬 키워드 포함" },
  { id: "m15", title: "Sitemap 개별 lastModified", priority: "MEDIUM", status: "done", description: "PAGE_MODIFIED 객체로 페이지별 개별 날짜 적용" },
  { id: "m16", title: "textZoom 보정 스크립트", priority: "MEDIUM", status: "done", description: "Android WebView 폰트 크기 역보정" },
  { id: "m17", title: "무한 스크롤 로딩/완료 상태", priority: "MEDIUM", status: "done", description: "로딩 스피너 + 완료 메시지 + 전체 글 수 표시" },
  { id: "m18", title: "OG 메타데이터 보강", priority: "MEDIUM", status: "done", description: "/about, /treatments 페이지 openGraph + twitter 메타데이터" },
  { id: "m20", title: "Framer Motion 페이지 애니메이션", priority: "MEDIUM", status: "done", description: "FadeIn, StaggerContainer, StaggerItem 컴포넌트" },
  { id: "m21", title: "FloatingCTA 모바일 내비", priority: "MEDIUM", status: "done", description: "하단 고정 5버튼 네비게이션 바, 골드 색상 상담 버튼" },
  { id: "m22", title: "관리자 인증 시스템", priority: "MEDIUM", status: "done", description: "Supabase Auth Google 로그인, 이메일 화이트리스트, 관리자 콘솔 보호 레이어" },
  { id: "m23", title: "GitHub Actions SHA 해시 고정", priority: "MEDIUM", status: "done", description: "actions/checkout@v4 태그 → SHA 해시로 공급망 보안 강화" },
  { id: "m24", title: "poweredByHeader: false", priority: "MEDIUM", status: "done", description: "next.config.ts에 X-Powered-By 헤더 비활성화" },
  { id: "m25", title: "관리자 SNS 링크 설정 화면", priority: "MEDIUM", status: "done", description: "관리자 병원 설정에서 카카오 채널, 인스타그램, 네이버 블로그, 지도 링크를 관리" },
  { id: "m26", title: "상담용 카카오톡 채널 운영 여부", priority: "MEDIUM", status: "owner-decision", description: "상담에 사용할 공식 채널과 공개 여부 확인. URL을 설정하면 공개 상담 동선에 표시" },
  { id: "m27", title: "네이버 지도 링크", priority: "MEDIUM", status: "done", description: "네이버 지도 URL 반영 완료 — Footer 아이콘 활성화" },
  { id: "m28", title: "인스타그램 공개 연동 여부", priority: "MEDIUM", status: "owner-decision", description: "홈페이지에 연결할 공식 계정과 공개 여부 확인. URL을 설정하면 푸터에 표시" },

  // =================================================================
  // LOW
  // =================================================================
  { id: "l1", title: "웹마스터 인증", priority: "LOW", status: "done", description: "Bing BingSiteAuth.xml + Naver naver*.html 인증 파일" },
  { id: "l2", title: "Vercel 마이그레이션", priority: "LOW", status: "done", description: "Firebase App Hosting → Vercel 전환 완료" },
  { id: "l3", title: "prefers-reduced-motion 지원", priority: "LOW", status: "done", description: "모션 감소 설정 시 애니메이션 비활성화" },
  { id: "l4", title: "ESLint + TypeScript strict", priority: "LOW", status: "done", description: "core-web-vitals 규칙, any 타입 0건" },
  { id: "l5", title: "서울 리전 배포", priority: "LOW", status: "done", description: "Vercel Serverless Functions icn1(서울) 리전" },
  { id: "l6", title: "Permissions-Policy 헤더", priority: "LOW", status: "done", description: "camera, microphone, geolocation 비활성화" },
  { id: "l7", title: "키보드 접근성 스타일", priority: "LOW", status: "done", description: "focus-visible 2px solid primary, 탭 순서 정상" },
  { id: "l8", title: "Gowun Batang preload 최적화", priority: "LOW", status: "done", description: "홈페이지 전용 폰트 preload: false 설정" },
  { id: "l9", title: "관련 포스트 날짜순 정렬", priority: "LOW", status: "done", description: "getRelatedBlogPosts() 최신 포스트 우선 정렬" },
  { id: "l10", title: "스크롤 smooth reduced-motion", priority: "LOW", status: "done", description: "window.scrollTo smooth 스크롤 reduced-motion 적용" },
  { id: "l11", title: "PretendardVariable 폰트 서브셋", priority: "LOW", status: "done", description: "KS X 1001 2,350자 서브셋 적용 완료 (PretendardVariable.woff2 455KB, weight 45–920)" },
  { id: "l12", title: "블로그 dateModified 필드", priority: "LOW", status: "done", description: "인프라 준비 완료 (sitemap, JSON-LD 지원). 포스트 수정 시 dateModified 필드 추가하면 자동 반영" },
  { id: "l13", title: "areaServed 확장", priority: "LOW", status: "done", description: "JSON-LD에 장기동, 우편번호 10089 추가" },
  { id: "l14", title: "target='_blank' 새 탭 표시", priority: "LOW", status: "done", description: "Footer, 리뷰 외부 링크에 '(새 창)' 또는 aria-label 보충" },
  { id: "l15", title: "Footer 헤딩 계층 수정", priority: "LOW", status: "done", description: "Footer h3 → h2로 변경 (최상위 섹션 헤딩)" },
  { id: "l16", title: "의사 프로필 사진 추가", priority: "LOW", status: "owner-decision", description: "한국 의료 사이트 최고 신뢰 신호 — 사진 제공 필요" },

  // =================================================================
  // 추가 개선 항목 — 2026-02-20 종합 분석
  // =================================================================
  { id: "h19", title: "error.tsx / not-found.tsx 페이지", priority: "HIGH", status: "done", description: "404/에러 페이지에 사이트 헤더/푸터/한국어 표시" },
  { id: "h20", title: "JSON.parse 에러 처리", priority: "HIGH", status: "done", description: "Supabase Admin, GA4, SC 환경변수 파싱 실패 시 서버 크래시 방지" },
  { id: "h21", title: "UTC/KST 날짜 불일치 수정", priority: "HIGH", status: "done", description: "9곳 getTodayKST() 유틸리티 통일 — 예약 발행 시점 정확도 개선" },
  { id: "h22", title: "BlogContent Framer Motion 경량화", priority: "HIGH", status: "done", description: "블로그 목록에서 framer-motion 풀 번들 제거 — 클라이언트 번들 ~30KB 절감" },
  { id: "h23", title: "히어로 LCP 최적화", priority: "HIGH", status: "done", description: "h1/p 애니메이션 딜레이 제거 — LCP ~400ms 개선" },
  { id: "m29", title: "블로그 검색 debounce", priority: "MEDIUM", status: "done", description: "250ms debounce로 키 입력 시 과도한 필터링 방지" },
  { id: "m30", title: "블로그 자세히 읽기 aria-hidden", priority: "MEDIUM", status: "done", description: "스크린 리더가 비인터랙티브 텍스트를 건너뛰도록 개선" },
  { id: "m31", title: "About 진료시간 테이블 접근성", priority: "MEDIUM", status: "done", description: "caption, thead, th scope 추가" },
  { id: "m32", title: "calcChange() 중복 제거", priority: "MEDIUM", status: "done", description: "admin-analytics, admin-search-console → admin-utils 공통 모듈" },
  { id: "m33", title: "loading.tsx 서스펜스 바운더리", priority: "MEDIUM", status: "done", description: "blog/[slug], treatments/[slug] 네비게이션 시 즉각 로딩 표시" },
  { id: "m34", title: "블로그 셔플 CLS 개선", priority: "MEDIUM", status: "done", description: "일별 고정 시드 셔플로 SSR/CSR 콘텐츠 일치" },
  { id: "m35", title: "CTA 배너 공통 컴포넌트", priority: "MEDIUM", status: "done", description: "3곳 중복 CTA → CTABanner 컴포넌트 추출" },
  { id: "l17", title: "robots.txt /api 경로 차단", priority: "LOW", status: "done", description: "크롤러가 Admin API 경로에 접근하지 않도록 /api/ disallow 추가" },
  { id: "l18", title: "sitemap lastModified 갱신", priority: "LOW", status: "done", description: "PAGE_MODIFIED 날짜를 최신 변경일(2026-02-20)로 업데이트" },

  // =================================================================
  // 추가 개선 항목 — 2026-02-25 치과 선택 키워드 기반 개선
  // 환자 의사결정 여정: 정보 탐색(기존) → 치과 선택(신규) → 방문/전환
  // =================================================================

  // ── HIGH: 데이터 인프라 + 핵심 SEO ──
  { id: "h24", title: "트렌드 탭 '치과선택' 키워드 카테고리", priority: "HIGH", status: "done", description: "키워드 택소노미에 8번째 카테고리 추가. 서브그룹: 지역 검색(김포치과 추천, 김포 임플란트 잘하는 곳), 신뢰/비교(치과 고르는 법, 동네치과 vs 대학병원), 긴급/증상(이가 흔들려요, 잇몸 출혈 응급), 비용/보험(치과 비용 평균, 건강보험 적용), 후기/평판(치과 후기, 치과 리뷰 보는 법). 트렌드 탭에서 치과 선택 키워드의 검색량 추이와 콘텐츠 갭 분석 가능" },
  { id: "h25", title: "진료 과목 페이지 지역 SEO 메타데이터", priority: "HIGH", status: "done", description: "각 진료 과목 페이지(/treatments/[slug])의 title·description·OG에 '김포' 지역명 포함. 예: '김포 임플란트 | 서울본치과' → 검색엔진에서 '김포 임플란트' 검색 시 진료 페이지 직접 노출. JSON-LD MedicalProcedure에 availableIn(김포한강신도시) 추가" },

  // ── MEDIUM: 콘텐츠 전략 + 신뢰 강화 ──
  { id: "m36", title: "증상별 블로그 콘텐츠 + 응급 CTA", priority: "MEDIUM", status: "done", description: "증상형 블로그 포스트 발행 완료 — 흔들리는 치아, 잇몸 출혈, 치아 파절/외상 응급 대처 콘텐츠 구축. 블로그 공통 CTA와 연계해 상담 동선 제공" },
  { id: "m37", title: "치과 선택 가이드 블로그 시리즈", priority: "MEDIUM", status: "done", description: "치과 선택 의사결정형 콘텐츠 발행 완료 — 과잉진료가 걱정될 때 치과 선택 기준, 치과 후기 보는 법, 동네치과 vs 대학병원, 김포 임플란트 치과 선택 가이드" },
  { id: "m38", title: "의료진 소개의 전문 분야 설명 보강", priority: "MEDIUM", status: "pending", description: "학력·자격·학회 활동과 진료 철학은 공개 중. 전문 분야별 소개 문구와 추가 이력 보강이 남아 있음" },
  { id: "m39", title: "공개 후기 영역의 추가 구성", priority: "MEDIUM", status: "pending", description: "네이버·구글 후기 작성 안내는 연결됨. 공개 후기 수·평점 표기와 진료별 후기 구성은 검토가 남아 있음" },

  // ── LOW: 보조 콘텐츠 ──
  { id: "l19", title: "진료 과목 FAQ 선택 관련 질문 추가", priority: "LOW", status: "done", description: "각 진료 과목 FAQ에 치과 선택 관련 질문 추가: '임플란트 잘하는 치과 고르는 기준은?', '교정 치과 선택 시 확인할 점은?' 등. FAQ 스키마로 검색 결과 리치 스니펫 확장 + 선택 의도 키워드 커버" },

  // =================================================================
  // 추가 개선 항목 — 2026-02-25 전환율·SEO·데이터 개선 아이디어
  // =================================================================

  // ── 완료 ──
  { id: "h26", title: "블로그 맥락형 CTA 배너", priority: "HIGH", status: "done", description: "블로그 포스트 하단 CTA를 카테고리→진료 매핑으로 맥락화. 임플란트 포스트→'임플란트 상담' CTA, 건강상식→일반 CTA 유지" },
  { id: "h27", title: "진료 과목 HowTo 스키마", priority: "HIGH", status: "done", description: "치료 과정 steps[]를 HowTo JSON-LD로 변환. Google 검색 리치 스니펫에 단계별 과정 표시" },

  // ── 미완료 — 추후 구현 ──
  { id: "m40", title: "진료 과목 간 교차 링크", priority: "MEDIUM", status: "done", description: "진료 페이지 하단에 '함께 알아보면 좋은 진료' 섹션. 내부 링크 강화 → 체류 시간 증가 + SEO" },
  { id: "m41", title: "시간대별 CTA 차별화", priority: "MEDIUM", status: "done", description: "데스크톱 플로팅 버튼에 진료 상태 표시 — 진료 중(초록)/점심(노랑)/종료(회색), 1분 갱신" },
  { id: "m42", title: "블로그 목차(TOC) 자동 생성", priority: "MEDIUM", status: "done", description: "heading 블록을 기준으로 앵커 링크 목차 표시. 체류 시간 증가 + Google passage ranking 개선" },
  { id: "m43", title: "카테고리 허브 페이지 지역 SEO", priority: "MEDIUM", status: "done", description: "/blog/[category] 허브 페이지 title/desc/keywords에 '김포' 지역 키워드 포함" },
  { id: "m44", title: "검색 의도(Search Intent) 분류", priority: "MEDIUM", status: "done", description: "57개 키워드 서브그룹에 SearchIntent 태깅(정보형/비교검토/전환형/탐색형). 콘텐츠 전략 탭에 의도별 필터·컬럼·산점도 툴팁 추가" },
  { id: "m45", title: "SC 쿼리 × 트렌드 키워드 교차 분석", priority: "MEDIUM", status: "pending", description: "Search Console 유입 쿼리와 DataLab 시장 수요 교차 비교. '수요 높지만 유입 없는' 기회 키워드 식별" },
  { id: "l20", title: "계절성 트렌드 패턴 감지", priority: "LOW", status: "done", description: "SEASONAL_KEYWORDS 기반 계절성 감지 + strategy-panels 월별 패턴 모멘텀 힌트 + seasonal-campaign 액션 타입 연동" },
  { id: "l22", title: "RSS 피드 + 네이버 서치어드바이저 제출", priority: "LOW", status: "done", description: "/feed.xml RSS 2.0 피드 (최신 50개 블로그, 카테고리 태그, 1시간 ISR). layout.tsx RSS 자동 발견 link 태그 추가" },
  { id: "l21", title: "전체 FAQ 독립 페이지", priority: "LOW", status: "done", description: "6개 진료 과목 FAQ를 모은 /faq 독립 페이지. '치과 자주 묻는 질문' 키워드 타겟" },

  // =================================================================
  // 추가 개선 항목 — 2026-03-29 GEO/SEO + 법적 대응
  // =================================================================
  { id: "h28", title: "GEO JSON-LD 엔티티 그래프 강화", priority: "HIGH", status: "done", description: "Clinic @id(/#organization) 추가 → WebSite·Physician 엔티티 연결. Physician image 추가. sameAs 2→4개 (googleBusiness, naverPlace). sitemap 블로그 lastmod 최신 포스트 날짜 자동 계산" },
  { id: "m46", title: "개인정보처리방침 페이지", priority: "MEDIUM", status: "done", description: "개인정보보호법 대응 — /privacy 독립 페이지. Footer 링크 추가. 수집 항목, 보유 기간, 위탁 현황, 열람 청구 절차 포함" },
  { id: "l23", title: "llms.txt AI 모델 가이드", priority: "LOW", status: "done", description: "App Router의 /llms.txt에서 병원과 진료 정보, 공개 콘텐츠 구조를 안내" },
  { id: "l24", title: "관리자 인증 스피너 최적화", priority: "LOW", status: "done", description: "localStorage 플래그 선확인으로 인증 완료 시 스피너 스킵 — 관리자 페이지 진입 체감 속도 개선" },
  { id: "l25", title: "블로그 페이지 관리자 버튼 → 블로그 탭 직접 링크", priority: "LOW", status: "done", description: "/blog/* 경로에서 관리자 플로팅 버튼 클릭 시 /admin/content/posts 직접 이동 — 블로그 관리 동선 단축" },

  // =================================================================
  // 추가 개선 항목 — 2026-04~07 운영·분석·콘텐츠 고도화
  // =================================================================

  // ── HIGH: 분석 인프라 ──
  { id: "h29", title: "Gemini Embedding 기반 의미 키워드 클러스터링", priority: "HIGH", status: "done", description: "Search Console 유입 쿼리를 Gemini 임베딩으로 벡터화 → 의미 유사도 기반 자동 클러스터링. 검색성과 탭에서 키워드 그룹별 트렌드 분석 가능" },
  { id: "h30", title: "관리자 메뉴와 URL 구조 개편", priority: "HIGH", status: "done", description: "운영·분석·콘텐츠·시스템 기능을 경로별로 배치하고 직원 업무 메뉴를 별도 화면으로 제공" },
  { id: "h31", title: "AI 블로그 작성·운영실 기능 제거", priority: "HIGH", status: "done", description: "AI 자동 생성 기능과 운영실 전체 제거 — 수동 에디터 중심 단순화. 불필요 DB 테이블·API·컴포넌트 일괄 정리" },

  // ── MEDIUM: 콘텐츠·이미지 운영 ──
  { id: "m47", title: "블로그 이미지 WebP 자동 최적화", priority: "MEDIUM", status: "done", description: "업로드 시 자동 WebP 변환. 파일 용량 절감 + Core Web Vitals LCP 개선" },
  { id: "m48", title: "블로그 공유 추적 및 관리자 리포트", priority: "MEDIUM", status: "done", description: "공유 이벤트 트래킹 + 관리자 대시보드에서 포스트별 공유 현황 리포트 표시" },
  { id: "m49", title: "블로그 글별 방문 성과 테이블", priority: "MEDIUM", status: "done", description: "GA4 데이터 기반 포스트별 방문수·체류시간 테이블 + 정렬 기능. 콘텐츠 성과 한눈에 파악" },
  { id: "m50", title: "관리자 이미지 관리 강화", priority: "MEDIUM", status: "done", description: "이미지 확대 미리보기, 이전/다음 탐색, 사용 여부 필터, 삭제 흐름 개선" },
  { id: "m51", title: "콘텐츠 전략과 근거 검토 동선", priority: "MEDIUM", status: "done", description: "콘텐츠 전략에서 개념별 근거 검토와 추천 작업으로 이동하고, 변경 후 재평가를 별도 화면에서 확인" },

  // =================================================================
  // 추가 개선 항목 — 2026-07-11 API·관리자 성능 정리
  // =================================================================
  { id: "h32", title: "관리자 성능 탭 PSI 로딩 최적화", priority: "HIGH", status: "done", description: "모바일 우선 로딩, 데스크톱 지연 요청, 메뉴 프리페치, 전략별 Supabase 캐시, Next.js after() 백그라운드 갱신으로 첫 진입 대기 단축" },
  { id: "m52", title: "관리자 API 중복 제거 및 현황 자동화", priority: "MEDIUM", status: "done", description: "미사용 API 4개 제거, 블로그 캐시 무효화 공통화, 빌드 매니페스트에서 API 메서드·인증 여부 자동 수집" },
  { id: "m53", title: "트렌드 API 모드 통합", priority: "MEDIUM", status: "done", description: "strategy-overview를 trend-summary로 통합하고 volume·trend·strategy 모드로 정리. 입력 검증과 응답 타입 일치" },
  { id: "l26", title: "Noto Serif KR LCP 최적화", priority: "LOW", status: "done", description: "히어로 제목용 338KB 폰트 preload 해제. fallback 텍스트를 먼저 표시해 모바일 LCP 개선" },
];

export interface ImprovementStats {
  total: number;
  done: number;
  pending: number;
  ownerDecision: number;
  byPriority: { priority: Priority; total: number; done: number }[];
}

export function getImprovementStats(): ImprovementStats {
  const total = IMPROVEMENT_ITEMS.length;
  const done = IMPROVEMENT_ITEMS.filter((i) => i.status === "done").length;
  const pending = IMPROVEMENT_ITEMS.filter((i) => i.status === "pending").length;
  const ownerDecision = IMPROVEMENT_ITEMS.filter((i) => i.status === "owner-decision").length;

  const priorities: Priority[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
  const byPriority = priorities.map((p) => {
    const items = IMPROVEMENT_ITEMS.filter((i) => i.priority === p);
    return {
      priority: p,
      total: items.length,
      done: items.filter((i) => i.status === "done").length,
    };
  });

  return { total, done, pending, ownerDecision, byPriority };
}
