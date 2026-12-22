# 배포

`main` 에 push 하면 GitHub Actions 가 검사(타입·테스트) 후 Firebase 에 자동 배포합니다.
처음 한 번만 아래를 해 두면 됩니다. 그 전까지는 검사만 하고 배포는 건너뜁니다.

## 처음 한 번 (직접 해야 하는 것)

1. **Firebase 프로젝트 만들기**: https://console.firebase.google.com → 프로젝트 추가
   - Google 애널리틱스는 꺼도 됩니다
2. **Blaze 요금제로 올리기**: 왼쪽 아래 요금제 → Blaze (서버 함수에 필요)
   - 우리 규모면 무료 한도 안입니다. Google Cloud 콘솔 → 결제 → 예산 및 알림에서 1달러 알림을 걸어 두면 안심
3. **Google 로그인 켜기**: Authentication → 시작하기 → 로그인 방법 → Google → 사용 설정
4. **연결 스크립트 실행** (저장소 폴더에서):
   ```bash
   scripts/connect-firebase.sh <프로젝트ID>
   ```
   - 브라우저가 열리면 프로젝트를 만든 구글 계정으로 허용
   - 로그인 토큰은 화면에 안 나오고 GitHub Secrets(`FIREBASE_TOKEN`)와 `~/.config/doit/` 에만 저장됩니다
   - 웹 앱 등록, Firestore(서울), Realtime Database(싱가포르), 웹 설정 파일까지 알아서 만듭니다
5. **첫 배포**: GitHub → Actions → Deploy → Run workflow (또는 아무 커밋이나 push)
   - 끝나면 `https://<프로젝트ID>.web.app` 에서 열립니다

## 그다음부터

- 코드 고치고 `main` 에 push → 자동 배포
- 로컬에서 바로 배포: `FIREBASE_TOKEN=$(cat ~/.config/doit/firebase-token) FIREBASE_PROJECT_ID=<프로젝트ID> npm run deploy`

## 데스크톱 도우미

`desktop-v*` 태그를 올리면 맥·윈도우 설치 파일이 GitHub Release 에 올라갑니다.

```bash
git tag desktop-v0.1.1 && git push origin desktop-v0.1.1
```

Doit 화면의 자동 감지 카드 → 데스크톱 도우미 → 받기 가 최신 Release 로 연결됩니다.

## 저장소가 공개라서 지켜야 할 것

- 토큰·서비스 계정 키·`.env*.local` 은 절대 커밋하지 않기 (`.gitignore` 에 있음)
- 웹 설정(apiKey 등)은 원래 공개되는 값이라 괜찮고, 실제 보호는 `firestore.rules`·`database.rules.json`·서버 함수가 합니다
