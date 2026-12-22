import { useState } from 'react';
import { GoogleAuthProvider, signInAnonymously, signInWithPopup } from 'firebase/auth';
import { auth, useEmulators } from '../../firebase/client';
import { errorMessage } from '../../firebase/api';
import { Button, Card } from '../Card';

export function LoginScreen() {
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<unknown>) => () => fn().catch((e) => setError(errorMessage(e)));

  return (
    <div className="flex h-full items-center justify-center p-4">
      <Card className="w-full max-w-sm text-center">
        <img src="/icon.svg" alt="" className="mx-auto mb-3 h-24 w-24" />
        <div className="mb-1 text-3xl font-black tracking-tight">Doit</div>
        <p className="mb-6 text-sm text-white/60">우리의 마음을 태우는 스터디 RPG 🔥</p>
        <Button className="w-full" onClick={run(() => signInWithPopup(auth, new GoogleAuthProvider()))}>
          Google로 시작하기
        </Button>
        {useEmulators && (
          <Button variant="ghost" className="mt-2 w-full" onClick={run(() => signInAnonymously(auth))}>
            게스트로 시작 (개발용)
          </Button>
        )}
        {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}
      </Card>
    </div>
  );
}
