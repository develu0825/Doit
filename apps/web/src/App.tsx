import { useEffect, useState } from 'react';
import { normalizeAppearance } from '@doit/shared';
import { PhaserGame } from './game/PhaserGame';
import { useAuthBootstrap } from './hooks/useAuthBootstrap';
import { useStudySession } from './hooks/useStudySession';
import { useAuthStore } from './stores/auth';
import { useGameStore } from './stores/game';
import { useStudyStore } from './stores/study';
import { Banners } from './ui/hud/Banners';
import { CharacterWindow } from './ui/hud/CharacterWindow';
import { ClassPanel } from './ui/hud/ClassPanel';
import { FocusCheckModal } from './ui/hud/FocusCheckModal';
import { ControlsHint, SeatHint } from './ui/hud/Hints';
import { Minimap } from './ui/hud/Minimap';
import { PlayerPlate } from './ui/hud/PlayerPlate';
import { SessionResult } from './ui/hud/SessionResult';
import { StudyPanel } from './ui/hud/StudyPanel';
import { LoginScreen } from './ui/screens/LoginScreen';
import { OnboardingScreen } from './ui/screens/OnboardingScreen';

export function App() {
  useAuthBootstrap();
  const { status, profile } = useAuthStore();

  if (status === 'loading' || (status === 'signedIn' && profile === undefined)) {
    return <div className="starfield flex h-full items-center justify-center text-cream/60">⏳ 불러오는 중…</div>;
  }
  if (status === 'signedOut') return <LoginScreen />;
  if (!profile?.classId) return <OnboardingScreen />;
  return <MainScreen />;
}

/** React 상태 → 게임 씬 (외형, 이름, 공부 중 자리 고정) */
function useSyncGame() {
  const profile = useAuthStore((s) => s.profile);
  const status = useStudyStore((s) => s.session?.status);
  useEffect(() => {
    if (profile) useGameStore.setState({ appearance: normalizeAppearance(profile.appearance), name: profile.name });
  }, [profile?.appearance, profile?.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    useGameStore.setState({ locked: status === 'active' });
  }, [status]);
}

function MainScreen() {
  useStudySession();
  useSyncGame();
  const [charOpen, setCharOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'c' || e.key === 'C') setCharOpen((o) => !o);
      if (e.key === 'Escape') setCharOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <PhaserGame />
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-4 left-4">
          <PlayerPlate onOpen={() => setCharOpen(true)} />
        </div>
        <div className="absolute top-4 right-4 flex flex-col items-end gap-4">
          <Minimap />
          <ClassPanel />
        </div>
        <div className="absolute inset-x-0 bottom-4 flex justify-center px-4">
          <StudyPanel />
        </div>
        <SeatHint />
        <ControlsHint />
        <Banners />
        <FocusCheckModal />
        <SessionResult />
        {charOpen && <CharacterWindow onClose={() => setCharOpen(false)} />}
      </div>
    </div>
  );
}
