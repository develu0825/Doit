import { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import {
  STATS,
  STAT_DESC,
  STAT_ICONS,
  STAT_LABELS,
  levelFromXp,
  normalizeAppearance,
  statLevelFromMinutes,
  totalStat,
  type Appearance,
  type Stat,
} from '@doit/shared';
import { db } from '../../firebase/client';
import { call, errorMessage } from '../../firebase/api';
import { useAuthStore } from '../../stores/auth';
import type { Facing } from '../../game/avatar/model';
import { AvatarCanvas } from '../AvatarCanvas';
import { AppearanceEditor } from '../AppearanceEditor';
import { Bar, Btn, Modal, Window } from '../rpg';

const FACINGS: Facing[] = ['pr', 'pc', 'nr', 'nc'];

export function CharacterWindow({ onClose }: { onClose: () => void }) {
  const { uid, profile } = useAuthStore();
  const [tab, setTab] = useState<'stats' | 'look'>('stats');
  const [look, setLook] = useState<Appearance>(() => normalizeAppearance(profile?.appearance));
  const [facing, setFacing] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!profile || !uid) return null;

  const { level, xpInLevel, xpNeeded } = levelFromXp(profile.xp);
  const maxStat = Math.max(10, ...STATS.map((s) => totalStat(s, profile)));

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const allocate = (stat: Stat) => run(() => call('allocateStat', { stat, points: 1 }));
  const saveLook = () => run(() => updateDoc(doc(db, 'users', uid), { appearance: look }));
  const lookChanged = JSON.stringify(look) !== JSON.stringify(normalizeAppearance(profile.appearance));

  return (
    <Modal onClose={onClose}>
      <Window title="⚔ 캐릭터" className="w-[min(92vw,620px)]">
        <button onClick={onClose} className="absolute top-2 right-3 text-cream/50 hover:text-cream">
          ✕
        </button>
        <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
          <div className="flex flex-col items-center">
            <button
              onClick={() => setFacing((f) => f + 1)}
              className="grid place-items-center border-2 border-[#3b2a14] bg-[radial-gradient(circle_at_50%_70%,#3d3166,#1a1329)] p-1"
              title="클릭해서 돌려보기"
            >
              <AvatarCanvas appearance={tab === 'look' ? look : normalizeAppearance(profile.appearance)} size={180} facing={FACINGS[facing % 4]} />
            </button>
            <div className="mt-2 text-lg font-bold">{profile.name}</div>
            <div className="text-xs text-gold">Lv.{level}</div>
            <div className="mt-1 w-full">
              <Bar value={xpInLevel} max={xpNeeded} label={`${xpInLevel} / ${xpNeeded}`} />
            </div>
            <div className="mt-2 grid w-full grid-cols-2 gap-1 text-center text-[11px]">
              <div className="rpg-slot cursor-default">🪙 {Math.floor(profile.coins)}</div>
              <div className="rpg-slot cursor-default">🔥 {profile.streak}일</div>
            </div>
          </div>

          <div>
            <div className="mb-3 grid grid-cols-2 gap-1">
              <button className={`rpg-slot py-1.5 text-sm ${tab === 'stats' ? 'on' : ''}`} onClick={() => setTab('stats')}>
                📊 스탯
              </button>
              <button className={`rpg-slot py-1.5 text-sm ${tab === 'look' ? 'on' : ''}`} onClick={() => setTab('look')}>
                👕 외형
              </button>
            </div>

            {tab === 'stats' ? (
              <>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="text-cream/60">레벨업마다 포인트 3개</span>
                  <span className={profile.freePoints ? 'rpg-blink text-gold' : 'text-cream/40'}>남은 포인트 {profile.freePoints}</span>
                </div>
                <ul className="space-y-2">
                  {STATS.map((s) => {
                    const studied = statLevelFromMinutes(profile.statXp[s] ?? 0);
                    const total = totalStat(s, profile);
                    return (
                      <li key={s} className="flex items-center gap-2">
                        <span className="w-6 text-center text-lg">{STAT_ICONS[s]}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="font-bold">{STAT_LABELS[s]}</span>
                            <span className="text-cream/50">
                              공부 {studied} + 포인트 {profile.stats[s] ?? 0}
                            </span>
                          </div>
                          <Bar value={total} max={maxStat} label={String(total)} tone="green" />
                          <div className="mt-0.5 text-[10px] text-cream/40">{STAT_DESC[s]}</div>
                        </div>
                        <Btn className="px-2 py-1 text-xs" disabled={busy || profile.freePoints < 1} onClick={() => allocate(s)}>
                          +
                        </Btn>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <>
                <AppearanceEditor value={look} onChange={setLook} />
                <Btn className="mt-3 w-full" disabled={busy || !lookChanged} onClick={saveLook}>
                  💾 저장
                </Btn>
              </>
            )}
            {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}
          </div>
        </div>
      </Window>
    </Modal>
  );
}
