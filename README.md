# 🏝️ 환상의 섬, 제주 — 오름 탐험대

제주 콘텐츠 AI 부트캠프 자율주제 프로젝트.
아이가 실제 제주 오름을 다녀오면 게임 속 '환상의 섬'의 오름이 깨어나는 3D 힐링 탐험 게임이고, AI 설문대할망이 날씨와 아이 상태를 보고 코스를 짜 준다.

## 폴더

| 경로 | 내용 |
|---|---|
| `docs/기획서.md` | 최종 기획서 |
| `prototype/village3d.html` | 3D 마을 게임 (three.js) |
| `prototype/index.html` | AI 코스 추천 화면 흐름 |
| `prototype/island.html` | 2D 섬 꾸미기 화면 |
| `prototype/map.html` | 오름 지도 |
| `prototype/oreum-data.js` | 오름 데이터 |
| `오름자료_정리.md`, `신화동화_정리.md` | 자료 정리 |

## 실행

PowerShell에서 로컬 서버를 켠 뒤 브라우저로 연다.

```powershell
powershell -ExecutionPolicy Bypass -File prototype\serve.ps1
```

→ http://localhost:8080/village3d.html

> 오름·생물·문화 설명은 발표 전 출처 확인 필요. 게임 속 위치·크기는 실제와 다르다.
