import { useEffect } from 'react';
import { PhaserGame } from '../../game/PhaserGame';
import { useGameStore } from '../../stores/game';

/** 로그인·캐릭터 만들기 뒤에 실제 카페를 흐리게 깔아준다 */
export function TitleBackdrop() {
  useEffect(() => {
    useGameStore.setState({ spectator: true });
    return () => useGameStore.setState({ spectator: false });
  }, []);
  return (
    <>
      <div className="absolute inset-0 scale-105 blur-[3px]">
        <PhaserGame />
      </div>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgb(20_12_28/0.35),rgb(12_7_18/0.85))]" />
    </>
  );
}
