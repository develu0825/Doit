import { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { STATS, STAT_DESC, STAT_LABELS, levelFromXp, normalizeAppearance, statLevelFromMinutes, totalStat, type Appearance, type Stat } from '@doit/shared';
import { db } from '../../firebase/client';
import { call, errorMessage } from '../../firebase/api';
import { useAuthStore } from '../../stores/auth';
import type { Facing } from '../../game/avatar/model';
import { AvatarCanvas } from '../AvatarCanvas';
import { AppearanceEditor } from '../AppearanceEditor';
import { Icon, STAT_ICON } from '../Icon';
import { Bar, Button, Modal } from '../kit';

const FACINGS: Facing[] = ['pr', 'pc', 'nr', 'nc'];

export function CharacterWindow({ onClose }: { onClose: () => void }) {
  const { uid, profile, clazz } = useAuthStore();
  const [copied, setCopied] = useState(false);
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
  const lookChanged = JSON.stringify(look) !== JSON.stringify(normalizeAppearance(profile.appearance));

  return (
    <Modal onClose={onClose} title="캐릭터">
      <div className="grid w-[min(88vw,600px)] gap-5 sm:grid-cols-[180px_1fr]">
        <div className="flex flex-col items-center">
          <button onClick={() => setFacing((f) => f + 1)} title="눌러서 돌려보기" className="rounded-xl bg-black/25 p-1 ring-1 ring-line">
            <AvatarCanvas appearance={tab === 'look' ? look : normalizeAppearance(profile.appearance)} equipped={profile.equipped} size={168} facing={FACINGS[facing % 4]} />
          </button>
          <div className="mt-3 font-bold">{profile.name}</div>
          <div className="text-xs text-accent-soft">Lv.{level}</div>
          <div className="mt-2 w-full">
            <Bar value={xpInLevel} max={xpNeeded} />
            <div className="mt-1 text-right text-[11px] text-dim">
              {xpInLevel} / {xpNeeded}
            </div>
          </div>
          {clazz && (
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(clazz.inviteCode);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="tile mt-3 w-full justify-between text-xs"
              title="친구에게 이 코드를 알려주면 같은 카페로 들어와요"
            >
              <span className="min-w-0 truncate text-muted">{clazz.name} 초대코드</span>
              <span className="flex items-center gap-1 font-bold tracking-widest text-accent-soft">
                {clazz.inviteCode}
                <Icon name={copied ? 'check' : 'copy'} size={12} />
              </span>
            </button>
          )}
          <div className="mt-2 flex w-full justify-around text-xs text-muted">
            <span className="flex items-center gap-1">
              <Icon name="coins" size={14} className="text-accent-soft" />
              {Math.floor(profile.coins)}
            </span>
            <span className="flex items-center gap-1">
              <Icon name="fire" size={14} className="text-accent" />
              {profile.streak}일 연속
            </span>
          </div>
        </div>

        <div>
          <div className="mb-4 flex gap-1.5">
            <button className={`chip ${tab === 'stats' ? 'on' : ''}`} onClick={() => setTab('stats')}>
              스탯
            </button>
            <button className={`chip ${tab === 'look' ? 'on' : ''}`} onClick={() => setTab('look')}>
              외형
            </button>
          </div>

          {tab === 'stats' ? (
            <>
              <div className="mb-3 flex justify-between text-xs">
                <span className="text-dim">레벨업마다 포인트 3개</span>
                <span className={profile.freePoints ? 'text-accent' : 'text-dim'}>남은 포인트 {profile.freePoints}</span>
              </div>
              <ul className="space-y-3">
                {STATS.map((s: Stat) => (
                  <li key={s} className="flex items-center gap-3">
                    <Icon name={STAT_ICON[s]} size={18} className="text-muted" />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-baseline justify-between text-xs">
                        <span className="font-bold">{STAT_LABELS[s]}</span>
                        <span className="text-text tabular-nums">{totalStat(s, profile)}</span>
                      </div>
                      <Bar value={totalStat(s, profile)} max={maxStat} tone="cool" />
                      <div className="mt-1 text-[11px] text-dim">
                        {STAT_DESC[s]} · 작업 {statLevelFromMinutes(profile.statXp?.[s] ?? 0)} + 포인트 {profile.stats?.[s] ?? 0}
                      </div>
                    </div>
                    <Button size="sm" tone="ghost" disabled={busy || profile.freePoints < 1} onClick={() => run(() => call('allocateStat', { stat: s, points: 1 }))}>
                      +1
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <AppearanceEditor value={look} onChange={setLook} />
              <Button className="mt-4 w-full" icon="save" disabled={busy || !lookChanged} onClick={() => run(() => updateDoc(doc(db, 'users', uid), { appearance: look }))}>
                저장
              </Button>
            </>
          )}
          {error && <p className="mt-2 text-xs text-bad">{error}</p>}
        </div>
      </div>
    </Modal>
  );
}
