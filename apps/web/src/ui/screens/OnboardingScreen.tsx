import { useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../../firebase/client';
import { call, errorMessage } from '../../firebase/api';
import { useAuthStore } from '../../stores/auth';
import { Button, Card } from '../Card';

const input =
  'w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 outline-none focus:border-violet-400';

export function OnboardingScreen() {
  const profile = useAuthStore((s) => s.profile);
  const [name, setName] = useState(profile?.name ?? '');
  const [mode, setMode] = useState<'join' | 'create'>('join');
  const [className, setClassName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = name.trim() && (mode === 'join' ? code.trim().length === 6 : className.trim());

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (!profile || profile.name !== name.trim()) await call('createProfile', { name });
      if (mode === 'join') await call('joinClass', { inviteCode: code });
      else await call('createClass', { name: className });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <div className="mb-4 text-xl font-bold">시작하기</div>

        <label className="mb-1 block text-sm text-white/60">닉네임</label>
        <input className={input} maxLength={12} value={name} onChange={(e) => setName(e.target.value)} placeholder="1~12자" />

        <div className="mt-5 mb-3 grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1 text-sm">
          {(['join', 'create'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded-lg py-2 font-semibold ${mode === m ? 'bg-violet-500' : 'text-white/60'}`}
            >
              {m === 'join' ? '초대코드로 입장' : '새 반 만들기'}
            </button>
          ))}
        </div>

        {mode === 'join' ? (
          <input
            className={`${input} text-center font-mono text-lg tracking-[0.4em] uppercase`}
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ABC123"
          />
        ) : (
          <input
            className={input}
            maxLength={20}
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            placeholder="예: 2학년 3반"
          />
        )}

        <Button className="mt-5 w-full" disabled={!canSubmit || busy} onClick={submit}>
          {busy ? '잠시만…' : '들어가기'}
        </Button>
        {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}
        <button className="mt-4 w-full text-xs text-white/40 hover:text-white/70" onClick={() => signOut(auth)}>
          로그아웃
        </button>
      </Card>
    </div>
  );
}
