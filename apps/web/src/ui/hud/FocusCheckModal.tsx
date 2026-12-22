import { call } from '../../firebase/api';
import { studyAction } from '../../hooks/useStudySession';
import { useStudyStore } from '../../stores/study';
import { Btn, Modal, Window } from '../rpg';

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
      <Window title="❗ 돌발 이벤트" className="w-72 text-center">
        <div className="my-2 text-4xl">👀</div>
        <div className="mb-1 text-lg font-bold">아직 공부 중이야?</div>
        <p className="mb-4 text-xs text-cream/60">곧 응답하지 않으면 타이머가 멈춰요</p>
        <Btn className="w-full" disabled={busy} onClick={confirm}>
          공부 중이에요!
        </Btn>
      </Window>
    </Modal>
  );
}
