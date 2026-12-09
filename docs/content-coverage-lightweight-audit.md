# 경량 콘텐츠 커버리지 자동 감사

2026-12-09. 9개 키워드 택소노미 카테고리(59개 서브그룹)를 대상으로 **카테고리 전수 원문 대조 + Gemini 구조화 판정 + 작업함 승인 대기 제안 + 정기 스케줄 실행**을 지원하는 경량 CLI를 추가했다.

기존 5개 주제 중심의 임베딩 재정렬·수동 라벨링 파이프라인([content-coverage-retrieval-evaluation.md](content-coverage-retrieval-evaluation.md))을 유지하면서, 새 관리자 UI나 DB 마이그레이션 없이 전체 진료·블로그·FAQ로 커버리지 평가를 확장하기 위한 도구다.

## 구성 파일

- 핵심 엔진: `scripts/agent/coverage-audit.ts`
- CLI 진입점: `scripts/agent-coverage.ts` (`pnpm agent:coverage`)
- 오프라인 계약 검증: `scripts/verify-agent-coverage.ts` (`pnpm verify:agent-coverage`)
- 정기 실행·Windows 작업 스케줄러 등록: `scripts/run-coverage-audit-scheduled.ps1`

## 동작 방식과 안전 장치

1. **원문 번들 구성**: 기존 `lib/content-coverage/evidence.ts`의 `buildEvidenceSnapshot`을 재사용해 공개 블로그(`published: true`, 예약일 `<= 오늘 KST`)와 진료 페이지·FAQ 전체를 추출한다.
   - 카테고리당 직접 소속 글 원문 + 연결 진료 페이지(FAQ 포함)를 통째로 넣고, 타 카테고리 문단 중 서브그룹 키워드가 직접 등장하는 상위 발췌(최대 28건)와 전체 사이트 경량 목차를 함께 전달해 `dental-choice:비용/보험` 같은 교차 카테고리 근거 누락을 줄인다.
   - 현재 규모(공개 문서 약 110건) 기준 카테고리당 약 67~110k자(9개 카테고리 합계 ~770k자)로, `gemini-2.5-flash` 기준 1회 전체 스캔이 1M 컨텍스트 대비 여유롭고 비용이 매우 작다.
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
pnpm agent:coverage --help

# 1) 기존 5개 주제(24개 개념) 사람 검토 기준선 대비 정확도 벤치마크
pnpm agent:coverage --benchmark

# 2) 특정 카테고리만 평가 (리포트만 생성)
pnpm agent:coverage --category implant
pnpm agent:coverage --category implant,orthodontics --propose-check

# 3) 9개 카테고리(59개 서브그룹) 전체 평가 (리포트만 생성)
pnpm agent:coverage --all

# 4) Gemini API 호출 없이 원문·키워드 번들과 카테고리별 프롬프트 생성 (AI 에이전트 직접 분석용)
pnpm agent:coverage --all --bundle-only --skip-demand --output .tmp/coverage-audit/bundle.json --prompts-dir .tmp/coverage-audit/prompts

# 4-1) 에이전트가 작성한 결과 JSON을 검증·정규화해 리포트(latest.md) 생성
pnpm agent:coverage --apply-results .tmp/coverage-audit/agent-results.json --bundle .tmp/coverage-audit/bundle.json --propose-check

# 5) 전체 평가 후 상위 5건을 공식 사이트 작업함(승인 대기)에 등록
pnpm agent:coverage --all --propose --max-proposals 5 --base-url https://www.born2smile.co.kr
```

- 필요한 환경변수:
  - `GEMINI_API_KEY`: LLM 평가 실행 시 필요 (`--bundle-only`에서는 불필요). AI Studio 크레딧이 소진되면 HTTP 402를 반환한다.
  - `AGENT_CONTENT_SECRET`: 월간 검색량 조회(선택) 및 `--propose` 전송 시 필요.
- 결과 저장 위치: `.tmp/coverage-audit/` (Git 제외 경로). 최신 결과는 `.tmp/coverage-audit/latest.md`와 `latest.json`(벤치마크는 `latest-benchmark.md`)에 덮어쓴다.

## 정기 자동 실행 (Windows 작업 스케줄러)

`scripts/run-coverage-audit-scheduled.ps1`는 실행 전 `pnpm generate-blog-snapshot`으로 최신 공개 글을 반영하고(실패 시 경고 후 기존 스냅샷 유지), `pnpm agent:coverage --all`을 실행해 `.tmp/coverage-audit/scheduler.log`와 `latest.md`를 갱신한다.

```powershell
# 즉시 1회 테스트 실행 (리포트만 생성)
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/run-coverage-audit-scheduled.ps1

# 월 1회(매월 1일 오전 08:30) 리포트 자동 생성 등록
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/run-coverage-audit-scheduled.ps1 -Register -Schedule Monthly -RunAt 08:30

# 주 1회(매주 월요일 오전 08:30) + 공식 사이트 작업함 승인 대기 제안 포함 등록
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/run-coverage-audit-scheduled.ps1 -Register -Schedule Weekly -RunAt 08:30 -Propose -BaseUrl https://www.born2smile.co.kr -MaxProposals 5

# 등록된 작업 제거
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/run-coverage-audit-scheduled.ps1 -Unregister
```

## 기존 `lib/content-coverage/` 정리 검토

현재 코드베이스 의존성 점검 기준 정리 가능 범위와 보류 범위는 다음과 같다.

| 구분 | 대상 모듈·경로 | 현재 상태 | 권장 조치 |
|---|---|---|---|
| **공용 유지 (필수)** | `lib/content-coverage/evidence.ts`, `types.ts` | 경량 감사(`agent:coverage`)와 기존 엔진이 함께 사용 | **유지** |
| **벤치마크 기준 유지** | `topic-specs.ts`, `concept-review.ts`, `concept-satisfaction.ts`, `generated/concept-review-baseline.json`, `generated/concept-review-seed.json`, `generated/concept-search-resolution.json` | `--benchmark`와 `verify-content-coverage-contract`의 회귀 검증 기준선 | **유지** (`lib/AGENTS.md` 규칙상 기준선 JSON 임의 삭제 금지) |
| **프로덕션 미사용 (1차 정리 후보)** | `lib/content-coverage/lexical-retrieval.ts` | 앱·API 어디에서도 import하지 않음 (`retrieval-evaluation.ts` 타입 참조 및 계약 테스트 전용) | `verify-content-coverage-contract` 정리 시 함께 제거 가능 |
| **관리자 화면 활성 의존 (2차 정리 후보)** | `action-workflow-store.ts`, `action-recommendation*.ts`, `action-value.ts`, `topic-expansion.ts`, `concept-review-store.ts`, `reevaluation-store.ts`, `operational-evidence.ts`, `concept-shadow-retrieval.ts`, `semantic-retrieval.ts`, `retrieval-evaluation.ts`, `scripts/process-content-coverage-reevaluations.ts`, `/admin/content/strategy/actions`, `/admin/content/strategy/reevaluation-review` | 관리자 행동추천·재평가 화면 및 `content-planner` API 완료 훅에서 여전히 참조 중 | 경량 감사 `--benchmark` 검증 및 1~2회 정기 운영 후, 기존 5개 주제 전용 화면을 폐기하기로 결정할 때 일괄 정리 |

따라서 지금 단계에서는 기존 관리자 화면과 기준선 계약을 깨지 않고 보존하며, **`GEMINI_API_KEY` 크레딧 충전 후 `--benchmark` 정확도 확인 → 1~2회 정기 리포트 운영 확인**을 거친 뒤 2차 정리 후보의 폐기 여부를 확정하는 것이 안전하다.
