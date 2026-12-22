# Doit

<img src="apps/web/public/icon.svg" width="96" alt="Doit logo" />

> 우리의 마음을 태우는 서비스 🔥

반 친구들과 같이 접속해서 공부하는 **2.5D 스터디 RPG**.
공부한 시간만큼 캐릭터가 성장하고(과목별 스탯, 장비), 같은 교실에서 친구들이 공부하는 모습이 보입니다.

## 스택
- **Web**: Vite + React + TypeScript + Tailwind, 2.5D 방은 Phaser 3 (아이소메트릭)
- **Backend**: Firebase (Auth, Firestore, Realtime Database, Cloud Functions, Hosting)
- **배포**: PWA, 이후 Tauri로 데스크톱 빌드

## 구조
```
apps/web/     웹 클라이언트 (src/game: Phaser 씬, src/ui: React 화면)
functions/    Cloud Functions (XP 계산, 세션 검증 등 서버 로직)
shared/       클라이언트와 서버가 같이 쓰는 타입/게임 공식
```

## 개발 환경
필요: Node 22+, Java 21+ (Firebase 에뮬레이터용)

```bash
npm install
npm run emulators   # 터미널 1: Firebase 에뮬레이터 (UI: http://localhost:4000)
npm run dev         # 터미널 2: 웹 (http://localhost:5173)
npm test            # 게임 공식 단위 테스트
npm run test:smoke  # 에뮬레이터 위에서 M1 전체 흐름 통합 테스트
```

개발 모드는 실제 Firebase 프로젝트 없이 `demo-doit` 데모 프로젝트와 로컬 에뮬레이터로 동작합니다.

## 디자인 방향
- **스타일**: 아이소메트릭 복셀. 면마다 3톤(윗면 밝게 / 왼쪽 중간 / 오른쪽 어둡게) 플랫 셰이딩
- **캐릭터**: 박스로 조립한 복셀 사람(머리·머리카락·상의·하의·신발). 색 파라미터로 커스터마이즈 → 장비/꾸미기
- **로고**: 책 더미 위에서 타오르는 아이소 불꽃 + 복셀 불씨

## 공부 시간 인정 규칙 (서버)
- 공부 중 60초마다 heartbeat, 한 번에 최대 90초까지만 인정
- 탭을 벗어나면 자동 일시정지, 쉬는 시간은 인정 안 함
- 30~60분마다 무작위 집중 체크, 150초 안에 응답 못 하면 체크 시각까지만 인정하고 멈춤
- 하루 최대 14시간 (한국 시간 자정 기준)

## 로드맵
- [x] M0 셋업: 모노레포, Phaser 플레이스홀더 교실, Firebase 에뮬레이터 연결
- [x] M1 타이머 + 기록 (로그인, 반 생성/초대코드, 서버 검증 heartbeat, 집중 체크)
- [ ] M2 성장 (XP, 레벨, 스탯)
- [ ] M3 2.5D 방 (Tiled 맵, 스프라이트)
- [ ] M4 멀티플레이 (실시간 접속, 위치 동기화)
- [ ] M5 경제 (코인, 상점, 장비)
- [ ] M6 소셜 (랭킹, 기록, 스트릭)
- [ ] M7 출시 (PWA 배포)
- [ ] M8 Tauri 데스크톱 빌드
