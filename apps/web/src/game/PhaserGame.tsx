import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { RoomScene } from './RoomScene';

export function PhaserGame() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hostRef.current) return;
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: hostRef.current,
      pixelArt: true,
      scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
      scene: [RoomScene],
    });
    return () => game.destroy(true);
  }, []);

  return <div ref={hostRef} className="absolute inset-0" />;
}
