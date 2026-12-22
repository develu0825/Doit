#!/usr/bin/env bash
# Firebase 에뮬레이터는 Java 21+ 가 필요하다. PATH에 없으면 Homebrew 설치 위치를 찾아서 쓴다.
if ! java -version >/dev/null 2>&1; then
  for d in /opt/homebrew/opt/openjdk@21 /usr/local/opt/openjdk@21 /opt/homebrew/opt/openjdk /usr/local/opt/openjdk; do
    if [ -x "$d/bin/java" ]; then export PATH="$d/bin:$PATH"; break; fi
  done
fi
if ! java -version >/dev/null 2>&1; then
  echo "❌ Java를 찾을 수 없어요. 'brew install openjdk@21' 로 설치해주세요." >&2
  exit 1
fi
exec "$@"
