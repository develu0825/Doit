import { useEffect, useState } from 'react';

/** 1초마다 갱신되는 현재 시각 (타이머 표시용). */
export function useNow(enabled = true) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!enabled) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [enabled]);
  return now;
}
