import { PhaserGame } from './game/PhaserGame';
import { useAuthBootstrap } from './hooks/useAuthBootstrap';
import { useStudySession } from './hooks/useStudySession';
import { useAuthStore } from './stores/auth';
import { ClassPanel } from './ui/ClassPanel';
import { FocusCheckModal } from './ui/FocusCheckModal';
import { StudyPanel } from './ui/StudyPanel';
import { LoginScreen } from './ui/screens/LoginScreen';
import { OnboardingScreen } from './ui/screens/OnboardingScreen';

export function App() {
  useAuthBootstrap();
  const { status, profile } = useAuthStore();

  if (status === 'loading' || (status === 'signedIn' && profile === undefined)) {
    return <div className="flex h-full items-center justify-center text-white/50">불러오는 중…</div>;
  }
  if (status === 'signedOut') return <LoginScreen />;
  if (!profile?.classId) return <OnboardingScreen />;
  return <MainScreen />;
}

function MainScreen() {
  useStudySession();
  return (
    <div className="relative h-full w-full overflow-hidden">
      <PhaserGame />
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-4 left-4">
          <ClassPanel />
        </div>
        <div className="absolute inset-x-0 bottom-4 flex justify-center px-4">
          <StudyPanel />
        </div>
        <FocusCheckModal />
      </div>
    </div>
  );
}
