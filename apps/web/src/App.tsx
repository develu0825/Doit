import { useEffect, useState } from 'react';
import { isCafeId, normalizeAppearance, normalizeDesk, type CafeId } from '@doit/shared';
import { PhaserGame } from './game/PhaserGame';
import { isWorkFloor } from './game/world/cafe';
import { useAuthBootstrap } from './hooks/useAuthBootstrap';
import { useMyBubble, usePauseOnLeave, usePresence } from './hooks/usePresence';
import { useAutoPresence } from './hooks/useAutoPresence';
import { useChat } from './hooks/useChat';
import { useVersionCheck } from './hooks/useVersionCheck';
import { EMOTES, type PresenceState } from './multiplayer/presence';
import { useAuthStore } from './stores/auth';
import { gameEvents, useGameStore } from './stores/game';
import { call, errorMessage } from './firebase/api';
import { askNotificationOnce, studyAction, useStudySession } from './hooks/useStudySession';
import { useStudyStore } from './stores/study';
import { Banners } from './ui/hud/Banners';
import { CharacterWindow } from './ui/hud/CharacterWindow';
import { FocusCheckModal } from './ui/hud/FocusCheckModal';
import { ShopWindow } from './ui/hud/ShopWindow';
import { TimerDock } from './ui/hud/TimerDock';
import { StatsWindow } from './ui/hud/StatsWindow';
import { ChatBox } from './ui/hud/ChatBox';
import { ActPicker } from './ui/hud/ActPicker';
import { TravelOverlay, WorldPicker } from './ui/hud/WorldPicker';
import { SidePanel } from './ui/hud/SidePanel';
import { PlayerPlate } from './ui/hud/PlayerPlate';
import { Button } from './ui/kit';
import { LoginScreen } from './ui/screens/LoginScreen';
import { ClassPicker, OnboardingScreen } from './ui/screens/OnboardingScreen';

/** 화면이 바뀌거나 다른 탭에서 돌아오면 어둠에서 서서히 밝아진다 */
function ScreenFade({ screen }: { screen: string }) {
  const [key, setKey] = useState(0);
  useEffect(() => setKey((k) => k + 1), [screen]);
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && setKey((k) => k + 1);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return <div key={key} className="screen-fade pointer-events-none fixed inset-0 z-[100] bg-[#0f0907]" />;
}

export function App() {
  useAuthBootstrap();
  useVersionCheck();
  const { status, profile } = useAuthStore();
  const screen = status === 'loading' || (status === 'signedIn' && profile === undefined) ? 'loading' : status === 'signedOut' ? 'login' : !profile ? 'onboarding' : 'main';
  return (
    <>
      <Screen />
      <ScreenFade screen={screen} />
    </>
  );
}

function Screen() {
  const { status, profile } = useAuthStore();

  if (status === 'loading' || (status === 'signedIn' && profile === undefined)) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#1a120d]">
        <img src="/icon.svg" alt="" className="pulse-soft h-16 w-16" />
        <div className="text-xs text-dim">카페 문 여는 중…</div>
      </div>
    );
  }
  if (status === 'signedOut') return <LoginScreen />;
  if (!profile) return <OnboardingScreen />;
  if (!isCafeId(profile.classId)) return <PickClass />;
  return <MainScreen />;
}

/** 반이 없거나 예전 반에 있던 계정: 반을 골라야 카페에 들어간다 */
function PickClass() {
  const [pick, setPick] = useState<CafeId | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    if (!pick) return;
    setBusy(true);
    setError(null);
    try {
      await call('enterCafe', { classId: pick });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex h-full items-center justify-center bg-[#1a120d] p-4">
      <div className="panel pop-in w-full max-w-sm p-6">
        <h2 className="mb-2 font-[family-name:var(--font-pixel-big)] text-lg">반 고르기</h2>
        <p className="mb-4 text-xs text-muted">우리 반 카페로 들어가요. 반마다 카페가 따로 있고, 밖의 광장에서는 다른 반 친구도 만나요.</p>
        <ClassPicker value={pick} onChange={setPick} />
        <Button className="mt-5 w-full" icon="play" disabled={!pick || busy} onClick={go}>
          {busy ? '들어가는 중' : '카페 들어가기'}
        </Button>
        {error && <p className="mt-2 text-xs text-bad">{error}</p>}
      </div>
    </div>
  );
}

/** React 상태 → 게임 씬 (외형, 이름, 공부 중 자리 고정) */
function useSyncGame() {
  const profile = useAuthStore((s) => s.profile);
  const status = useStudyStore((s) => s.session?.status);
  useEffect(() => {
    if (profile) useGameStore.setState({ appearance: normalizeAppearance(profile.appearance), name: profile.name, equipped: profile.equipped ?? {}, desk: normalizeDesk(profile.desk) });
  }, [profile?.appearance, profile?.name, JSON.stringify(profile?.equipped ?? {}), profile?.desk?.laptop, profile?.desk?.drink]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    useGameStore.setState({ locked: status === 'active' });
  }, [status]);
}

function MainScreen() {
  useStudySession();
  useSyncGame();
  const [charOpen, setCharOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [emote, setEmote] = useState<PresenceState['emote']>(null);
  usePresence(emote);
  useMyBubble(emote);
  useAutoPresence();
  usePauseOnLeave();
  useChat();
  const sendEmote = (e: string) => setEmote({ e, at: Date.now() });

  // 2층(쉬는 곳)이나 광장(밖)에 있는 동안은 어떤 경로로 왔든 작업 시간이 오르지 않게 멈춘다
  useEffect(() => {
    const check = () => {
      const sess = useStudyStore.getState().session;
      if (!isWorkFloor(useGameStore.getState().floor) && sess?.status === 'active' && !useStudyStore.getState().busy)
        studyAction(() => call('pauseSession', { sessionId: sess.id }), 'paused');
    };
    check();
    const a = useGameStore.subscribe(check);
    const b = useStudyStore.subscribe(check);
    return () => {
      a();
      b();
    };
  }, []);

  // 작업 중에 캐릭터를 움직이면 자동으로 쉬기
  useEffect(() => {
    const onLeave = () => {
      const sess = useStudyStore.getState().session;
      if (sess?.status === 'active') studyAction(() => call('pauseSession', { sessionId: sess.id }), 'paused');
    };
    // 자리에 앉으면 작업 시작 (쉬는 중이면 재개)
    const onSeated = () => {
      // 작업은 우리 반 카페 1층과 회의룸에서만. 2층 라운지(쉬는 곳)와 광장에서는 시작하지 않는다
      if (!isWorkFloor(useGameStore.getState().floor)) return;
      const sess = useStudyStore.getState().session;
      if (useStudyStore.getState().busy) return;
      if (!sess) {
        askNotificationOnce();
        studyAction(() => call('startSession', { category: 'dev', title: '작업' }), 'active');
      } else if (sess.status === 'paused') studyAction(() => call('resumeSession', { sessionId: sess.id }), 'active');
    };
    gameEvents.on('leaveWhileWorking', onLeave);
    gameEvents.on('seated', onSeated);
    return () => {
      gameEvents.off('leaveWhileWorking', onLeave);
      gameEvents.off('seated', onSeated);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || useGameStore.getState().typing) return;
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
    <div className="relative h-full w-full overflow-hidden bg-[#160d0a]">
      <PhaserGame />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgb(255_150_70/0.06),transparent_45%,rgb(18_9_6/0.6)_100%)]" />
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-3 left-3 sm:top-4 sm:left-4">
          <PlayerPlate onOpen={() => setCharOpen(true)} />

        </div>
        <div className="absolute top-3 right-3 sm:top-4 sm:right-4">
          <SidePanel />
        </div>
        <div className="absolute bottom-[132px] left-3 z-10 sm:left-4 min-[1250px]:bottom-4">
          <ChatBox
            onBubble={sendEmote}
            extra={
              <>
                <ActPicker />
                <WorldPicker />
              </>
            }
          />
        </div>
        <div className="absolute inset-x-0 bottom-3 flex justify-center px-3 sm:bottom-4">
          <TimerDock onOpen={() => setStatsOpen(true)} />
        </div>
        <Banners />
        <FocusCheckModal />
        {charOpen && <CharacterWindow onClose={() => setCharOpen(false)} />}
        {shopOpen && <ShopWindow onClose={() => setShopOpen(false)} />}
        {statsOpen && <StatsWindow onClose={() => setStatsOpen(false)} />}
        <TravelOverlay />
      </div>
    </div>
  );
}
