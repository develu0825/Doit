import { useStudyStore } from '../../stores/study';
import { formatShort } from '../format';
import { Icon } from '../Icon';
import { Button, Modal } from '../kit';

export function SessionResult() {
  const result = useStudyStore((s) => s.result);
  if (!result) return null;
  const close = () => useStudyStore.setState({ result: null });

  return (
    <Modal onClose={close} title="작업 완료">
      <div className="w-72">
        <div className="text-center">
          <div className="font-[family-name:var(--font-pixel-big)] text-3xl text-accent-soft">{formatShort(result.validSec)}</div>
          <div className="label mt-1">인정된 작업 시간</div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <div className="tile cursor-default justify-center">
            <Icon name="sparkles" size={18} className="text-accent-soft" />
            EXP +{result.xpGained}
          </div>
          <div className="tile cursor-default justify-center">
            <Icon name="coins" size={18} className="text-accent-soft" />+{result.coinsGained}
          </div>
        </div>
        {result.levelUps > 0 && (
          <div className="mt-3 flex items-center justify-center gap-1.5 text-accent">
            <Icon name="arrowUp" size={16} />
            레벨 업! 스탯 포인트 +{result.levelUps * 3}
          </div>
        )}
        <Button className="mt-5 w-full" onClick={close}>
          확인
        </Button>
      </div>
    </Modal>
  );
}
