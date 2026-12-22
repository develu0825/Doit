import { useState } from 'react';
import { GoogleAuthProvider, signInAnonymously, signInWithPopup } from 'firebase/auth';
import { auth, useEmulators } from '../../firebase/client';
import { errorMessage } from '../../firebase/api';
import { Btn, Window } from '../rpg';

export function LoginScreen() {
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<unknown>) => () => fn().catch((e) => setError(errorMessage(e)));

  return (
    <div className="starfield flex h-full flex-col items-center justify-center gap-6 p-4">
      <div className="rpg-pop flex flex-col items-center">
        <img src="/icon.svg" alt="" className="h-32 w-32 drop-shadow-[0_8px_0_rgba(0,0,0,0.35)]" />
        <h1 className="pixel-shadow mt-2 font-[family-name:var(--font-pixel-big)] text-6xl text-gold">Doit</h1>
        <p className="mt-2 text-sm text-cream/80">우리의 마음을 태우는 스터디 RPG 🔥</p>
      </div>
      <Window className="w-full max-w-xs">
        <div className="flex flex-col gap-3">
          <Btn onClick={run(() => signInWithPopup(auth, new GoogleAuthProvider()))}>▶ Google로 모험 시작</Btn>
          {useEmulators && (
            <Btn tone="ghost" onClick={run(() => signInAnonymously(auth))}>
              게스트로 시작 (개발용)
            </Btn>
          )}
        </div>
        {error && <p className="mt-3 text-xs text-rose-300">{error}</p>}
      </Window>
      <p className="rpg-blink text-xs text-cream/60">PRESS START</p>
    </div>
  );
}
