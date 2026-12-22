import { httpsCallable } from 'firebase/functions';
import type { Api, ApiName } from '@doit/shared';
import { functions } from './client';

/** shared Api 타입이 붙은 callable 호출. */
export async function call<N extends ApiName>(name: N, req: Api[N]['req']): Promise<Api[N]['res']> {
  const fn = httpsCallable<Api[N]['req'], Api[N]['res']>(functions, name);
  return (await fn(req)).data;
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return String(e);
}
