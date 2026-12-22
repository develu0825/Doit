#!/usr/bin/env bash
# 새 Firebase 프로젝트에 필요한 것들을 한 번에 만든다 (이미 있으면 건너뜀).
# 웹 앱 등록, Firestore(서울), Realtime Database(싱가포르), 웹 설정 파일, 비용 안전장치
# 사용: scripts/setup-firebase.sh <projectId>
set -uo pipefail
PID="${1:?사용: scripts/setup-firebase.sh <projectId>}"
cd "$(dirname "$0")/.."
fb() { npx firebase "$@" --project "$PID"; }

echo "▸ 웹 앱"
if [ "$(fb apps:list WEB --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log((JSON.parse(s).result??[]).length))')" = "0" ]; then
  fb apps:create WEB doit-web || exit 1
else
  echo "  이미 있음"
fi

echo "▸ API 켜기, Firestore(서울), Realtime Database(싱가포르)"
node scripts/firebase-resources.mjs "$PID" || exit 1

echo "▸ 웹 설정 파일"
node scripts/web-env.mjs "$PID" || exit 1
echo "▸ 비용 안전장치 (1,000원 예산 알림 + 초과 시 결제 자동 차단)"
echo "  첫 배포가 끝난 뒤에 실행: node scripts/cost-guard.mjs $PID"
echo "끝. Authentication 에서 Google 로그인만 켜면 돼요 (DEPLOY.md 참고)."
