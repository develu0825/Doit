import { useEffect, useRef } from 'react';
import { useGameStore } from '../stores/game';
import { useAuthStore } from '../stores/auth';
import Phaser from 'phaser';
import { PrewarmScene } from './PrewarmScene';
import { WorldScene } from './WorldScene';

export function PhaserGame() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hostRef.current) return;
    let game: Phaser.Game | null = null;
    let cancelled = false;
    // 픽셀 폰트가 로드된 뒤에 만들어야 이름표가 제 폰트로 그려진다
    document.fonts.load('13px Galmuri11').finally(() => {
      if (cancelled || !hostRef.current) return;
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: hostRef.current,
        antialias: true,
        transparent: true,
        audio: { noAudio: true },
        // 핀치·Ctrl+휠(크롬 자체 확대)은 브라우저가 처리하게 둔다
        input: { mouse: { preventDefaultWheel: false } },
        scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
        // 프레임 제한을 켜 둬야 실행 중에 제한 값만 바꿀 수 있다 (아래 포커스에 따라 바꾼다).
        // 포커스가 있을 땐 125 로 사실상 풀어 둔다: 60 으로 두면 모니터 간격(16.6ms)이 16.67ms 보다 살짝 짧을 때 프레임을 건너뛰어 40fps 로 떨어진다
        fps: { limit: 125 },
        scene: [PrewarmScene, WorldScene],
      });
      // 다른 앱(IDE 등)을 보고 있으면 화면은 보여도 초당 20번만 그린다 (CPU·GPU·배터리 절약)
      const setFps = (fps: number) => {
        const loop = game!.loop as unknown as { fpsLimit: number; _limitRate: number };
        loop.fpsLimit = fps;
        loop._limitRate = 1000 / fps;
      };
      const onFocus = () => setFps(125);
      const onBlur = () => setFps(20);
      window.addEventListener('focus', onFocus);
      window.addEventListener('blur', onBlur);
      if (!document.hasFocus()) onBlur();
      game.events.once(Phaser.Core.Events.DESTROY, () => {
        window.removeEventListener('focus', onFocus);
        window.removeEventListener('blur', onBlur);
      });
      // 개발 중 성능 측정용
      if (import.meta.env.DEV) Object.assign(window, { __doitGame: game, __doitGameStore: useGameStore, __doitAuthStore: useAuthStore });
    });
    return () => {
      cancelled = true;
      game?.destroy(true);
    };
  }, []);

  return <div ref={hostRef} className="absolute inset-0" />;
}
