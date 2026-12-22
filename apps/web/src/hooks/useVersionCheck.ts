import { useEffect } from 'react';
import { useGameStore } from '../stores/game';

const CHECK_MS = 2 * 60_000;

/**
 * 새 버전이 배포됐는지 2분마다 확인하고, 나왔으면 저장된 앱(서비스 워커)을 갱신한 뒤 새로고침한다.
 * 이걸 안 하면 탭을 계속 열어 둔 친구들은 예전 코드(예전 위치 전송 방식 등)를 계속 쓴다.
 * 채팅을 치는 중에는 끝날 때까지 기다린다.
 */
export function useVersionCheck() {
  useEffect(() => {
    if (import.meta.env.DEV) return;
    let pending = false;
    const reload = async () => {
      if (useGameStore.getState().typing) return; // 다음 확인 때 다시
      pending = true;
      const regs = (await navigator.serviceWorker?.getRegistrations().catch(() => [])) ?? [];
      await Promise.all(regs.map((r) => r.update().catch(() => {})));
      setTimeout(() => location.reload(), 800);
    };
    const check = async () => {
      if (pending || document.visibilityState === 'hidden') return;
      const v = await fetch('/version.json', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (v?.id && v.id !== __BUILD_ID__) reload();
    };
    const t = setInterval(check, CHECK_MS);
    // 다른 탭에 있다가 돌아왔을 때도 바로 확인
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    check();
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
}
