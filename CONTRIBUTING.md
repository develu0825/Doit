# 기여하기

Doit 에 기능을 더하거나 고치고 싶으면 PR 을 올려 주세요. 메인테이너가 확인하고 merge 하면 자동으로 배포됩니다.

## 흐름

1. 이 저장소를 **Fork** → 내 저장소에서 브랜치 만들기 (`feat/어항`, `fix/채팅-줄바꿈` 처럼)
2. 로컬에서 개발 (아래 "개발 환경")
3. 커밋 → push → 이 저장소로 **Pull Request**
4. GitHub Actions 가 자동으로 검사 (타입 검사·테스트). 초록불이 떠야 merge 할 수 있어요
5. 메인테이너가 확인하고 merge → `main` 에 들어가면 실제 사이트에 자동 배포

## 개발 환경

필요: Node 22+, Java 21+ (`brew install openjdk@21`)

```bash
npm install
npm start        # 에뮬레이터 + 웹 → http://localhost:5173 (실제 서버 없이 내 컴퓨터에서만 동작)
npm run bots -- 5  # 개발용 봇 친구 5명
```

PR 올리기 전에:

```bash
npm run typecheck && npm test && npm run build
npm run test:smoke   # 서버 로직을 건드렸으면
```

## 지켜 주세요

- **비밀값 금지**: 토큰·키·`.env*.local`·서비스 계정 파일은 절대 커밋하지 않기. 저장소가 공개예요
- **작은 PR**: 한 PR 에 한 가지. 화면이 바뀌면 스크린샷을 같이 올려 주세요
- **기존 스타일 따르기**: 주석은 한국어, 이모지 없는 UI, 에셋 없이 코드로 그리는 복셀
- **게임 진행 데이터(XP·코인 등)는 서버(Cloud Functions)만 씁니다**: 클라이언트에서 직접 바꾸는 코드는 받지 않아요
- 보안 규칙(`firestore.rules`, `database.rules.json`)을 바꾸면 이유를 PR 에 적어 주세요

## 구조

```
apps/web/     웹 (src/game: Phaser 카페, src/ui: React 화면)
functions/    서버 함수 (작업 시간 검증, XP 계산 등)
shared/       웹과 서버가 같이 쓰는 타입·게임 공식
extension/    크롬 확장 (탭 종류 감지)
desktop/      데스크톱 도우미 (Tauri, 앱 종류 감지)
```

아이디어나 버그는 Issue 로 남겨 주셔도 좋아요.
