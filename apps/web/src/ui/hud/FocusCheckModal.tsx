import { call } from '../../firebase/api';
import { studyAction } from '../../hooks/useStudySession';
import { useStudyStore } from '../../stores/study';
import { Icon } from '../Icon';
import { Button, Modal } from '../kit';

export function FocusCheckModal() {
  const { session, focusCheckDue, busy } = useStudyStore();
  if (!session || session.status !== 'active' || !focusCheckDue) return null;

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
