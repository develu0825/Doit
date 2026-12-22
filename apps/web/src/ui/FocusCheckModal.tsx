import { call } from '../firebase/api';
import { studyAction } from '../hooks/useStudySession';
import { useStudyStore } from '../stores/study';
import { Button, Card } from './Card';

export function FocusCheckModal() {
  const { session, focusCheckDue, busy } = useStudyStore();
  if (!session || session.status !== 'active' || !focusCheckDue) return null;

  const confirm = () =>
    studyAction(async () => {
      await call('confirmFocus', { sessionId: session.id });
      useStudyStore.setState({ focusCheckDue: false });
    });

  return (
    <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/50">
      <Card className="w-72 text-center">
        <div className="mb-1 text-2xl">👀</div>
        <div className="mb-1 text-lg font-bold">아직 공부 중이야?</div>
        <p className="mb-4 text-sm text-white/60">곧 응답하지 않으면 타이머가 멈춰요</p>
        <Button className="w-full" disabled={busy} onClick={confirm}>
          공부 중이에요!
        </Button>
      </Card>
    </div>
  );
}
