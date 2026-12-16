# Claude Code 프로젝트 안내

프로젝트 공통 작업 지침은 [AGENTS.md](AGENTS.md)를 읽고 따른다. 수정할 디렉터리의 하위 `AGENTS.md`도 확인한다.

이 파일에는 공통 규칙·파일 목록·의존성 버전·배포 절차를 복제하지 않는다. 작업 방식 변경은 해당 `AGENTS.md`, 사용자용 설명은 해당 문서에서 수정한다.

- 시작 방법과 프로젝트 구조: [README.md](README.md)
- 디자인 기준: [DESIGN.md](DESIGN.md)
- 상세 문서 위치: [AGENTS.md의 문서 안내](AGENTS.md#필요한-문서-찾기)
- 프로젝트 스킬: Claude Code 자동 인식을 위해 [.claude/skills/](.claude/skills/)에 미러를 두며, 원본은 [.agents/skills/](.agents/skills/)가 단일 소스다. 스킬을 추가·수정한 뒤에는 `bun run sync:skills`로 동기화한다.

사용자 요청과 실제 작업에 필요한 도구만 선택한다. 로컬 도구 설정·권한·실행 기록은 프로젝트 공통 지침과 구분한다.
