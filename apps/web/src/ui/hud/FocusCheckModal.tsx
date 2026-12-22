import { useEffect } from 'react';
import { useAutoStore } from '../../stores/auto';
import { call } from '../../firebase/api';
import { studyAction } from '../../hooks/useStudySession';
import { useStudyStore } from '../../stores/study';
import { Icon } from '../Icon';
import { Button, Modal } from '../kit';

export function FocusCheckModal() {
  const { session, focusCheckDue, busy } = useStudyStore();
  const { idlePerm, idle } = useAutoStore();
  // 자리 비움 감지가 켜져 있고 지금 컴퓨터를 쓰는 중이면(다른 앱에서 작업 중이어도) 사람이 있는 게 확인된 것이니 알아서 통과
  const verified = idlePerm === 'granted' && !idle;
  useEffect(() => {
    if (!session || session.status !== 'active' || !focusCheckDue || !verified || busy) return;
    studyAction(async () => {
      await call('confirmFocus', { sessionId: session.id });
      useStudyStore.setState({ focusCheckDue: false });
    });
  }, [session?.id, session?.status, focusCheckDue, verified]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!session || session.status !== 'active' || !focusCheckDue || verified) return null;

  const confirm = () =>
    studyAction(async () => {
      await call('confirmFocus', { sessionId: session.id });
      useStudyStore.setState({ focusCheckDue: false });
    });

  return (
    <Modal>
      <div className="w-72 text-center">
        <Icon name="eye" size={40} className="mx-auto text-accent-soft" />
        <div className="mt-3 text-base font-bold">아직 작업 중이에요?</div>
        <p className="mt-1 mb-5 text-xs text-muted">5분 안에 누르지 않으면 타이머가 멈춰요</p>
        <Button className="w-full" onClick={confirm} disabled={busy}>
          작업 중이에요
        </Button>
      </div>
    </Modal>
  );
}
