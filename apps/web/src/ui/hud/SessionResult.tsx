import { useStudyStore } from '../../stores/study';
import { formatShort } from '../format';
import { Btn, Modal, Window } from '../rpg';

export function SessionResult() {
  const result = useStudyStore((s) => s.result);
  if (!result) return null;
  const close = () => useStudyStore.setState({ result: null });

  return (
    <Modal onClose={close}>
      <Window title="🏆 퀘스트 완료!" className="w-80 text-center">
        <div className="my-2 text-5xl">🎉</div>
        <div className="pixel-shadow font-[family-name:var(--font-pixel-big)] text-2xl text-gold">{formatShort(result.validSec)}</div>
        <div className="mb-4 text-xs text-cream/60">공부 시간 인정</div>
        <div className="mb-4 grid grid-cols-2 gap-2 text-sm">
          <div className="rpg-slot cursor-default py-2">
            <span className="text-xl">✨</span>EXP +{result.xpGained}
          </div>
          <div className="rpg-slot cursor-default py-2">
            <span className="text-xl">🪙</span>코인 +{result.coinsGained}
          </div>
        </div>
        {result.levelUps > 0 && <div className="rpg-blink mb-3 font-bold text-gold">⬆ 레벨 업! (+{result.levelUps * 3} 포인트)</div>}
        <Btn className="w-full" onClick={close}>
          확인
        </Btn>
      </Window>
    </Modal>
  );
}
