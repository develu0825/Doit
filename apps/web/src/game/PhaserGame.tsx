import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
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
        scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
        scene: [WorldScene],
      });
      // 개발 중 성능 측정용
      if (import.meta.env.DEV) (window as unknown as { __doitGame?: Phaser.Game }).__doitGame = game;
    });
    return () => {
      cancelled = true;
      game?.destroy(true);
    };
  }, []);

  return <div ref={hostRef} className="absolute inset-0" />;
}
