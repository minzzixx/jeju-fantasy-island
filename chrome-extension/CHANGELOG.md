# 변경 이력

버전 규칙: `주.부.수정` (예: 1.1.0)
- **주**: 이전 양식/파일과 호환되지 않는 변경
- **부**: 기능 추가
- **수정**: 버그 수정

버전을 올릴 때는 아래 세 곳을 함께 고칩니다.
1. `manifest.json` 의 `version`, `version_name`
2. 이 파일 맨 위에 새 항목 추가
3. 엑셀 양식 구조(열)를 바꿨다면 `tools/survey-data.json` 의 `templateVersion` 과 `xlsx.js` 의 `SUPPORTED_TEMPLATE_MAJOR`

배포용 zip 은 `powershell -ExecutionPolicy Bypass -File tools/package-extension.ps1` 로 만들면
`dist/jeju-form-filler-v<버전>.zip` 처럼 버전이 파일명에 붙습니다.

---

## 1.1.0 — 엑셀 양식 지원
- 엑셀(.xlsx) 양식 업로드 지원 (외부 라이브러리 없이 직접 해석)
- 팝업에서 엑셀 양식 다운로드 버튼 추가 (`templates/survey_template.xlsx`)
- 엑셀에서 문항별 필수 여부(O/X), 체크박스 최대 선택 수, 단답형 유형 지원
- 업로드한 엑셀의 오류(유형 오타, 선택지 누락 등)를 미리 알려 주고, 오류가 있으면 입력을 막음
- 팝업에 확장프로그램 버전 표시, 양식 버전 확인(`양식 버전 1.0`)
- 입력 안정화: 제목이 비워지던 문제, 새 문항이 중간에 끼어들던 문제 수정
- .md 파일은 계속 지원

## 1.0.0 — 최초 버전
- `설문지.md` 를 올리면 열려 있는 구글 폼 편집 화면에 문항 자동 입력
