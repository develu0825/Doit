import { useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import { normalizeAppearance, randomAppearance, type Appearance } from '@doit/shared';
import { auth } from '../../firebase/client';
import { call, errorMessage } from '../../firebase/api';
import { useAuthStore } from '../../stores/auth';
import type { Facing } from '../../game/avatar/model';
import { AvatarCanvas } from '../AvatarCanvas';
import { AppearanceEditor } from '../AppearanceEditor';
import { Btn, Window } from '../rpg';

const SPIN: Facing[] = ['pr', 'pc', 'nr', 'nc'];

/** 캐릭터 생성: 외형 + 닉네임 + 반 입장/생성 */
export function OnboardingScreen() {
  const profile = useAuthStore((s) => s.profile);
  const [name, setName] = useState(profile?.name ?? '');
  const [look, setLook] = useState<Appearance>(() => (profile?.appearance ? normalizeAppearance(profile.appearance) : randomAppearance()));
  const [mode, setMode] = useState<'join' | 'create'>('join');
  const [className, setClassName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [spin, setSpin] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setSpin((s) => s + 1), 1400);
    return () => clearInterval(t);
  }, []);

  const canSubmit = name.trim() && (mode === 'join' ? code.trim().length === 6 : className.trim());

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await call('createProfile', { name, appearance: look });
      if (mode === 'join') await call('joinClass', { inviteCode: code });
      else await call('createClass', { name: className });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="starfield flex min-h-full items-center justify-center overflow-auto p-4">
      <Window title="⚔ 캐릭터 생성" className="w-full max-w-2xl">
        <div className="grid gap-5 md:grid-cols-[220px_1fr]">
          <div className="flex flex-col items-center">
            <div className="grid place-items-center border-2 border-[#3b2a14] bg-[radial-gradient(circle_at_50%_70%,#3d3166,#1a1329)] p-2">
              <AvatarCanvas appearance={look} size={200} facing={SPIN[spin % 4]} />
            </div>
            <Btn tone="ghost" className="mt-3 w-full text-xs" onClick={() => setLook(randomAppearance())}>
              🎲 랜덤
            </Btn>
          </div>
          <div className="space-y-4">
            <div>
              <div className="mb-1 text-xs text-cream/60">닉네임</div>
              <input className="rpg-input" maxLength={12} value={name} onChange={(e) => setName(e.target.value)} placeholder="1~12자" />
            </div>
            <AppearanceEditor value={look} onChange={setLook} />
          </div>
        </div>

        <div className="mt-5 border-t-2 border-dashed border-[#4a3a6e] pt-4">
          <div className="mb-2 grid grid-cols-2 gap-2">
            {(['join', 'create'] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} className={`rpg-slot py-2 text-sm ${mode === m ? 'on' : ''}`}>
                {m === 'join' ? '🎟️ 초대코드로 입장' : '🏰 새 반 만들기'}
              </button>
            ))}
          </div>
          {mode === 'join' ? (
            <input
              className="rpg-input text-center text-lg tracking-[0.5em] uppercase"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABC123"
            />
          ) : (
            <input className="rpg-input" maxLength={20} value={className} onChange={(e) => setClassName(e.target.value)} placeholder="예: 2학년 3반" />
          )}
          <Btn className="mt-4 w-full text-base" disabled={!canSubmit || busy} onClick={submit}>
            {busy ? '모험 준비 중…' : '▶ 모험 떠나기'}
          </Btn>
          {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}
          <button className="mt-3 w-full text-[11px] text-cream/40 hover:text-cream/70" onClick={() => signOut(auth)}>
            로그아웃
          </button>
        </div>
      </Window>
    </div>
  );
}
