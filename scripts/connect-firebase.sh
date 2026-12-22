#!/usr/bin/env bash
# 한 번만 실행: Firebase 로그인 → GitHub 자동 배포 연결 → 프로젝트 기본 설정
# 사용: scripts/connect-firebase.sh <projectId>
# 로그인 토큰은 화면에 출력하지 않고 바로 GitHub Secrets 와 ~/.config/doit 에만 저장한다.
set -euo pipefail
PID="${1:?사용: scripts/connect-firebase.sh <projectId>}"
cd "$(dirname "$0")/.."
if ! [[ "$PID" =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ]]; then
  echo "'$PID' 은 프로젝트 ID 형식이 아니에요 (소문자·숫자·하이픈, 예: doit-1a2b3)."
  echo "Firebase 콘솔 → 톱니바퀴 → 프로젝트 설정 → '프로젝트 ID' 를 넣어 주세요."
  exit 1
fi
if [ ! -t 0 ]; then
  echo "로그인은 직접 여는 터미널에서만 돼요. 터미널 앱에서 실행해 주세요:"
  echo "  cd $(pwd) && scripts/connect-firebase.sh $PID"
  exit 1
fi
TOK_DIR="$HOME/.config/doit"
TOK="$TOK_DIR/firebase-token"
mkdir -p "$TOK_DIR" && chmod 700 "$TOK_DIR"

echo "1/3 Firebase 로그인: 브라우저가 열리면 프로젝트를 만든 구글 계정으로 허용해 주세요"
npx firebase login:ci 2>&1 | tee >(grep -oE '1//[A-Za-z0-9_-]+' | tail -1 > "$TOK") | grep -v '1//' || true
sleep 1
if [ ! -s "$TOK" ]; then echo "로그인 토큰을 못 받았어요. 다시 실행해 주세요."; exit 1; fi
chmod 600 "$TOK"

echo "2/3 GitHub 자동 배포 연결 (Secrets: FIREBASE_TOKEN, Variables: FIREBASE_PROJECT_ID)"
gh secret set FIREBASE_TOKEN < "$TOK"
gh variable set FIREBASE_PROJECT_ID --body "$PID"

echo "3/3 프로젝트 기본 설정"
FIREBASE_TOKEN="$(cat "$TOK")" scripts/setup-firebase.sh "$PID"
