# 경량 콘텐츠 커버리지 자동 감사

2026-12-09. 9개 키워드 택소노미 카테고리(59개 서브그룹)를 대상으로 **카테고리 전수 원문 대조 + 구조화 판정 + 작업함 승인 대기 제안 + 정기 스케줄 실행**을 지원하는 경량 CLI를 운영한다.

기존 5개 주제 중심의 임베딩 재정렬·수동 개념 라벨링·재평가 화면(`/admin/content/strategy/actions`, `/admin/content/strategy/reevaluation-review`)과 고정 기준선 JSON은 2026-12-09에 제거했다. `lib/content-coverage/`에는 문서→문단 분해에 쓰이는 `evidence.ts`와 `types.ts`만 유지한다.

## 구성 파일

- 원문 분해: `lib/content-coverage/evidence.ts`, `lib/content-coverage/types.ts`
- 핵심 감사 엔진: `scripts/agent/coverage-audit.ts`
- CLI 진입점: `scripts/agent-coverage.ts` (`bun run agent:coverage`)
- 오프라인 계약 검증: `scripts/verify-agent-coverage.ts` (`bun run verify:agent-coverage`)
- Windows 작업 스케줄러 러너(Gemini API 직접 호출용): `scripts/run-coverage-audit-scheduled.ps1`

## 동작 방식과 안전 장치

1. **원문 번들 구성**: `lib/content-coverage/evidence.ts`의 `buildEvidenceSnapshot`으로 공개 블로그(`published: true`, 예약일 `<= 오늘 KST`)와 진료 페이지·FAQ 전체를 추출한다.
   - 카테고리당 직접 소속 글 원문 + 연결 진료 페이지(FAQ 포함)를 통째로 넣고, 타 카테고리 문단 중 서브그룹 키워드가 직접 등장하는 상위 발췌(최대 28건)와 전체 사이트 경량 목차를 함께 전달해 `dental-choice:비용/보험` 같은 교차 카테고리 근거 누락을 줄인다.
2. **환각 방지 및 계약 검증**:
   - 응답은 `zod` 스키마로 검증하고, `evidenceCitations`의 `documentId`가 번들에 실제 존재하지 않으면 자동 제거한다.
   - `direct` 근거 인용 없이 `covered`로 판정된 항목은 신뢰도를 `low`로 낮추고 경고를 남긴다.
   - `product-led`, `brand-led`, `local-navigation`, `service-scope-review` 플래그가 있는 주제는 `not-applicable` / `no-action`으로 보정한다.
   - 신규 블로그(`create-blog`) 제안은 가짜 블로그 URL 대신 기준 진료 페이지(`/treatments/...`) 또는 `/faq`를 `targetPage`로 정규화해 기존 `/api/admin/content-tasks/{id}/draft` 계약과 호환되게 유지한다.
3. **작업함 연동(`--propose`)**:
   - 기본 실행은 `.tmp/coverage-audit/`에 JSON과 마크다운 리포트(`latest.md`, `latest.json` 포함)만 저장하며 DB를 변경하지 않는다.
   - `--propose`를 명시한 경우에만 우선순위 상위 공백/부분 충족 항목을 `POST /api/admin/content-tasks`로 등록한다. 모든 제안은 **승인 대기(`deferred`)**로만 저장되며 자동 승인·발행하지 않는다.
   - 월별 결정적 `proposalKey`(`coverage-audit-v1:<category>:<hash>:<YYYYMM>`)를 사용해 같은 달 중복 등록을 방지한다.
   - `needsClinicalReview: true` 항목에는 `scope`와 `acceptanceCriteria`에 의료진 임상 검토 요구사항을 자동 포함한다.

## CLI 사용법

```powershell
# 도움말
bun run agent:coverage --help

# 1) Gemini API 없이 번들 + 카테고리별 프롬프트 생성 (AI 에이전트 직접 평가용)
bun run agent:coverage --all --bundle-only --skip-demand --prompts-dir .tmp/coverage-audit/monthly-prompts

# 2) 에이전트가 작성한 결과 JSON을 검증·정규화해 리포트(latest.md) 생성
bun run agent:coverage --apply-results .tmp/coverage-audit/monthly-results.json --bundle .tmp/coverage-audit/<bundle>.json --propose-check

# 3) Gemini API(GEMINI_API_KEY)로 특정 카테고리 또는 전체 평가
bun run agent:coverage --category implant --propose-check
bun run agent:coverage --all

# 4) 상위 5건을 공식 사이트 작업함(승인 대기)에 등록
bun run agent:coverage --all --propose --max-proposals 5 --base-url https://www.born2smile.co.kr
```

- 필요한 환경변수:
  - `GEMINI_API_KEY`: Gemini API 직접 호출 시 필요 (`--bundle-only` / `--apply-results`에서는 불필요). AI Studio 크레딧이 소진되면 HTTP 402를 반환한다.
  - `AGENT_CONTENT_SECRET`: 월간 검색량 조회(선택) 및 `--propose` 전송 시 필요.
- 결과 저장 위치: `.tmp/coverage-audit/` (Git 제외 경로). 최신 결과는 `.tmp/coverage-audit/latest.md`와 `latest.json`에 저장한다.

## 정기 자동 실행

1. **추가 API 과금 없이 실행 (Antigravity 월간 자동화)**:
   - 번들·프롬프트 생성(`--bundle-only --prompts-dir`) → 에이전트 평가 → `--apply-results --propose-check`로 `.tmp/coverage-audit/latest.md`와 요약 리포트를 정기 생성한다.
2. **Gemini API 직접 호출 스케줄 (Windows 작업 스케줄러)**:
   ```powershell
   # 즉시 1회 실행
   pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/run-coverage-audit-scheduled.ps1

   # 월 1회(매월 1일 오전 08:30) 등록 / 제거
   pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/run-coverage-audit-scheduled.ps1 -Register -Schedule Monthly -RunAt 08:30
   pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/run-coverage-audit-scheduled.ps1 -Unregister
   ```
