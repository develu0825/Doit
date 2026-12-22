import { useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import { normalizeAppearance, randomAppearance, type Appearance } from '@doit/shared';
import { auth } from '../../firebase/client';
import { call, errorMessage } from '../../firebase/api';
import { useAuthStore } from '../../stores/auth';
import type { Facing } from '../../game/avatar/model';
import { AvatarCanvas } from '../AvatarCanvas';
import { AppearanceEditor } from '../AppearanceEditor';
import { Button } from '../kit';
import { TitleBackdrop } from './TitleBackdrop';

const SPIN: Facing[] = ['pr', 'pc', 'nr', 'nc'];

/** 캐릭터 만들기: 외형 + 닉네임. 만들면 광장으로 (반은 어드민이 정해 준다) */
export function OnboardingScreen() {
  const profile = useAuthStore((s) => s.profile);
  const [name, setName] = useState(profile?.name ?? '');
  const [look, setLook] = useState<Appearance>(() => (profile?.appearance ? normalizeAppearance(profile.appearance) : randomAppearance()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [spin, setSpin] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setSpin((s) => s + 1), 1600);
    return () => clearInterval(t);
  }, []);

  const canSubmit = !!name.trim();

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await call('createProfile', { name, appearance: look });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-full items-center justify-center overflow-auto bg-[#1a120d] p-4">
      <div className="fixed inset-0">
        <TitleBackdrop />
      </div>
      <div className="panel pop-in relative w-full max-w-2xl p-6">
        <h2 className="mb-5 font-[family-name:var(--font-pixel-big)] text-lg">캐릭터 만들기</h2>
        <div className="grid gap-6 md:grid-cols-[200px_1fr]">
          <div className="flex flex-col items-center gap-3">
            <div className="grid place-items-center rounded-xl bg-black/25 p-2 ring-1 ring-line">
              <AvatarCanvas appearance={look} size={184} facing={SPIN[spin % 4]} />
            </div>
            <Button tone="ghost" size="sm" icon="reload" onClick={() => setLook(randomAppearance())}>
              랜덤
            </Button>
          </div>
          <div className="space-y-4">
            <div>
              <div className="label mb-1.5">닉네임</div>
              <input className="input" maxLength={12} value={name} onChange={(e) => setName(e.target.value)} placeholder="1~12자" />
            </div>
            <AppearanceEditor value={look} onChange={setLook} />
          </div>
        </div>

        <div className="mt-6 border-t border-line pt-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted">만들면 광장으로 들어가요. 반은 어드민이 정해 주면 우리 반 카페 문이 열려요.</p>
            <Button disabled={!canSubmit || busy} onClick={submit} icon="play">
              {busy ? '준비 중' : '광장으로 들어가기'}
            </Button>
          </div>
          {error && <p className="mt-2 text-xs text-bad">{error}</p>}
          <button className="mt-4 text-xs text-dim hover:text-muted" onClick={() => signOut(auth)}>
            로그아웃
          </button>
        </div>
      </div>
    </div>
  );
}
