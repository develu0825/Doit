import { useEffect, useState } from 'react';
import { normalizeAppearance } from '@doit/shared';
import { PhaserGame } from './game/PhaserGame';
import { useAuthBootstrap } from './hooks/useAuthBootstrap';
import { useNarrow } from './hooks/useNarrow';
import { useStudySession } from './hooks/useStudySession';
import { useMyBubble, usePresence } from './hooks/usePresence';
import { EMOTES, type PresenceState } from './multiplayer/presence';
import { useAuthStore } from './stores/auth';
import { useGameStore } from './stores/game';
import { useStudyStore } from './stores/study';
import { Banners } from './ui/hud/Banners';
import { CharacterWindow } from './ui/hud/CharacterWindow';
import { ClassPanel } from './ui/hud/ClassPanel';
import { FocusCheckModal } from './ui/hud/FocusCheckModal';
import { EmoteBar, SeatHint } from './ui/hud/Hints';
import { MenuBar } from './ui/hud/MenuBar';
import { ShopWindow } from './ui/hud/ShopWindow';
import { PlayerPlate } from './ui/hud/PlayerPlate';
import { SessionResult } from './ui/hud/SessionResult';
import { StudyPanel } from './ui/hud/StudyPanel';
import { LoginScreen } from './ui/screens/LoginScreen';
import { OnboardingScreen } from './ui/screens/OnboardingScreen';

export function App() {
  useAuthBootstrap();
  const { status, profile } = useAuthStore();

  if (status === 'loading' || (status === 'signedIn' && profile === undefined)) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#120c1a]">
        <img src="/icon.svg" alt="" className="pulse-soft h-16 w-16" />
        <div className="text-xs text-dim">카페 문 여는 중…</div>
      </div>
    );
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
    if (profile) useGameStore.setState({ appearance: normalizeAppearance(profile.appearance), name: profile.name, equipped: profile.equipped ?? {} });
  }, [profile?.appearance, profile?.name, JSON.stringify(profile?.equipped ?? {})]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    useGameStore.setState({ locked: status === 'active' });
  }, [status]);
}

function MainScreen() {
  useStudySession();
  useSyncGame();
  const narrow = useNarrow();
  const [charOpen, setCharOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [emote, setEmote] = useState<PresenceState['emote']>(null);
  usePresence(emote);
  useMyBubble(emote);
  const sendEmote = (e: string) => setEmote({ e, at: Date.now() });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'c' || e.key === 'C') setCharOpen((o) => !o);
      if (e.key === 'b' || e.key === 'B') setShopOpen((o) => !o);
      if (e.key === 'Escape') {
        setCharOpen(false);
        setShopOpen(false);
      }
      const n = Number(e.key);
      if (n >= 1 && n <= EMOTES.length) sendEmote(EMOTES[n - 1]!);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#1a1220]">
      <PhaserGame />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,transparent_55%,rgb(12_7_18/0.55)_100%)]" />
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-3 left-3 sm:top-4 sm:left-4">
          <PlayerPlate onOpen={() => setCharOpen(true)} />
          <MenuBar onCharacter={() => setCharOpen(true)} onShop={() => setShopOpen(true)} />
          {narrow && (
            <div className="mt-2">
              <ClassPanel />
            </div>
          )}
        </div>
        {!narrow && (
          <div className="absolute top-4 right-4">
            <ClassPanel />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-3 flex justify-center px-3 sm:bottom-4 sm:px-4">
          <StudyPanel />
        </div>
        <SeatHint />
        <EmoteBar onEmote={sendEmote} />
        <Banners />
        <FocusCheckModal />
        <SessionResult />
        {charOpen && <CharacterWindow onClose={() => setCharOpen(false)} />}
        {shopOpen && <ShopWindow onClose={() => setShopOpen(false)} />}
      </div>
    </div>
  );
}
