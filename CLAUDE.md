# CLAUDE.md — 환상의 섬, 제주 · 오름 탐험대

이 프로젝트를 이어서 작업할 때(새 대화창·클라우드 포함) 가장 먼저 읽는 파일이에요.

## 프로젝트
제주 콘텐츠 AI 부트캠프 자율주제. 아이가 실제 제주 오름을 다녀오면 게임 속 '환상의 섬'의 오름이 깨어나는 3D 힐링 게임 + 규칙 기반 '할망' 코스 추천 대화. **사용자와는 항상 한국어로 대화해요.**

- 대상: 아이와 보호자. 보호자 설문에서 나온 "아이에게 맞는 오름 고르기 어려움"을 풀어요(설문 숫자는 가상·테스트 응답).
- 주요 기능: 캐릭터(사람·노루·고라니)와 옷, 이웃·제주마·흑돼지, 할망 코스 추천, 오름 깨우기(도착 인증은 시연용 버튼), 발자국 방명록(정해진 스티커), 계절·날씨·낮밤, 밤에 한라산에서 날아오는 노루·고라니.

## 무엇을 참고하면 좋은지
| 알고 싶은 것 | 볼 파일 |
|---|---|
| 날짜별로 한 일, 남은 일 | `개발일지.md` |
| 새 대화창에 붙여 넣을 프롬프트, 지금 상태 | `continue.md` |
| 점검 결과, 올라가지 않는 파일 | `docs/개발기록.md` |
| 기획 전체(9-7~9-15장이 최근 작업) | `docs/기획서.md` |
| 오름 자료, 신화 동화 | `오름자료_정리.md`, `신화동화_정리.md` |
| DB 구조와 접근 규칙 | `docs/supabase_schema.sql` |
| 발표 대본 | `docs/발표대본_PPT용.md` |
| 실기기 확인 순서 | `docs/폰확인_체크리스트.md` |

## 주소
- 배포(Vercel, 주 주소): https://jeju-fantasy-island.vercel.app/prototype/village3d.html
- 관리자: https://jeju-fantasy-island.vercel.app/prototype/admin.html
- GitHub Pages: https://minzzixx.github.io/jeju-fantasy-island/prototype/village3d.html
- 저장소(공개): https://github.com/minzzixx/jeju-fantasy-island · APK: Releases v1.0
- `main`에 푸시하면 Vercel이 자동 배포해요. 푸시 후 `git push origin main:feature/healing-reader-snow-deer`도 같이 해요(사용자 습관).

## 구조
- `prototype/village3d.html` 3D 게임(three.js 0.170, CRLF), `oreum-data.js`(전역 `OREUMS` 8개), `halmang-chat.js`(규칙 기반 챗봇, 외부 AI 호출 없음), `supa.js`(Supabase 클라이언트 `window.cloud`), `admin.html`, `manifest.webmanifest`, `sw.js`, `icons/`
- `android/` WebView APK 프로젝트, `.github/workflows/android.yml` 자동 빌드
- `docs/` 기획서·QR 이미지·Supabase 스키마(`supabase_schema.sql`), `tools/` 생성 스크립트(PowerShell)
- 발표 자료: `docs/발표자료/환상의섬_발표자료.pptx`(6장), `docs/발표슬라이드.html`, `docs/발표대본.md`·`발표대본_PPT용.md`(`발표대본_PPT용.md` 기준 약 1분 55초), `docs/시연캡처/`(스크린샷 11장), `docs/폰확인_체크리스트.md`. PPT와 `slides.html`(루트)에 들어간 시연 영상은 `docs/발표자료/시연영상_기능.mp4`(주요 기능, 1080p, 29.6초, `tools/video/record-features.js`로 녹화한 뒤 `add-voice.js`로 설명 목소리를 넣음)예요. 이전 영상 `시연영상.mp4`(노루)·`시연영상_사람.mp4`(사람)도 남아 있어요.
- 영상·PPT 제작 도구: `tools/video/`(Node: `record-features.js` 기능 영상 녹화, `add-voice.js` 설명 목소리, `record-demo.js` 이전 시연 녹화, `tts.ps1` 음성, `make-video.js`, `build-ppt.ps1`). `node_modules`·`out`·`build`는 로컬 산출물.
- 브랜치: `main`(배포), `map-game`(지도 게임 인트로, main에 안 합침, 사용자 PC의 `지도게임 작업장` 워크트리).
- 스크립트 캐시 버전은 `village3d.html`의 `supa.js?v=…`를 올려서 갱신해요.

## 꼭 지킬 규칙 (보안·안전)
- **API 키·비밀번호·`service_role`/`sb_secret` 키는 코드·문서·채팅 어디에도 넣지 않아요.** 화면 코드에는 공개용(`sb_publishable_…`) 키만 써요. `.env`는 사용자가 직접 만들어요.
- 서명 키(`*.jks`, `*.keystore`)와 비밀번호는 GitHub에 올리지 않고 GitHub Secrets에만 둬요(사용자가 직접 입력).
- 사용자에게 비밀번호·인증 번호를 묻지 않아요. 가입·로그인·동의(OAuth) 화면은 사용자가 직접 해요.
- 아이 안전: 정해진 스티커만, 자유 채팅 없음. 가입 폼에 실명·전화·주소를 묻지 않아요. 비밀번호는 서버(Supabase Auth)에 해시로만 저장돼요.
- 닌텐도/동물의 숲 이름·에셋 사용 금지. 오름·신화 설명은 출처 확인 필요.
- force push 금지(`pull --rebase`). 사용자 이메일을 외부에 보내지 않아요.
- **커밋하지 않는 파일**: `docs/report.html`, `docs/설문_양식.xlsx`, `docs/설문결과.xlsx`(응답자 정보 가능성, 사용자가 제외하기로 함). 건드리지 마세요.
- 영상 파일은 용량이 커서 새로 올리거나 바꿀 때 사용자에게 먼저 물어봐요.
- 커밋 메시지 끝에 `Co-Authored-By: Claude …` 줄을 붙여요.

## 데이터베이스 (Supabase, 프로젝트 ref `sxbrflyejcvtpujctvht`)
- 테이블: profiles(is_admin), island_progress, course_history, favorites, oreums, app_notices. RLS 켜짐, `is_admin()` 함수로 관리자 구분. 사용자가 스스로 관리자가 될 수 없어요.
- 아이디 규칙 `^[a-z0-9]{4,12}$`, 비밀번호 6자 이상(내부적으로 `아이디@oreum-explorers.app` 이메일 형식).
- 관리자 지정은 아직 안 했어요(사용자가 먼저 가입한 뒤 SQL로 `is_admin = true`). 클라우드 세션에는 Supabase·Vercel·GitHub 로그인 정보가 없으니, DB/배포 설정 변경은 사용자 화면에서만 가능해요.

## 클라우드 세션 환경 주의
- 로컬 PowerShell 도구(`tools/*.ps1`, `prototype/serve.ps1`)는 Windows 전용. 클라우드(리눅스)에서는 `python3 -m http.server`나 정적 서버로 `prototype/`을 열어 확인해요.
- 클라우드에는 `.env`, 서명 키, 로컬 APK, 사용자 PC의 브라우저 로그인이 없어요.
- 실제 아이폰/안드로이드 설치·실행 테스트는 아직 못 했어요(사용자가 직접 확인 필요).

## 개발일지 규칙 (꼭 지켜요)
- **파일을 바꾸는 작업이 끝날 때마다** 루트의 `개발일지.md`에 이어서 적어요. 질문에 답하기만 한 경우는 적지 않아요.
- 오늘 날짜 제목(`## YYYY-MM-DD (요일) — 한 줄 요약`)이 있으면 그 아래에 덧붙이고, 없으면 파일 끝(‘아직 남은 일’ 위)에 새로 만들어요. 지난 내용은 지우거나 고치지 않아요.
- 무엇을 바꿨는지, 왜 바꿨는지, 확인한 것과 아직 확인하지 못한 것을 짧게 적어요. 비밀번호·키·이메일·설문 응답자 정보는 적지 않아요.
- '아직 남은 일' 목록과 `continue.md`의 '지금 상태'도 함께 최신으로 맞춰요.
- 커밋할 때 개발일지를 같이 담아요(커밋·푸시는 사용자가 요청할 때만).

## 남은 일
관리자 계정 지정 / 실기기(아이폰 PWA, 안드로이드 APK) 확인 / Day 5 제출 이름 확인(Git 작성자는 김민지) / 서비스 워커의 배포 주소 동작 확인 / 발표 리허설(영상 소리·QR 스캔 확인)
