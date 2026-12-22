import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import type { Api, ApiName } from '@doit/shared';

export const db = () => getFirestore();

/** 로그인 필수 + shared Api 타입이 붙은 callable. */
export function callable<N extends ApiName>(
  handler: (data: Api[N]['req'], uid: string, req: CallableRequest<Api[N]['req']>) => Promise<Api[N]['res']>,
) {
  return onCall<Api[N]['req'], Promise<Api[N]['res']>>(async (req) => {
    const uid = req.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', '로그인이 필요해요.');
    return handler(req.data ?? ({} as Api[N]['req']), uid, req);
  });
}

export function requireString(v: unknown, field: string, min: number, max: number): string {
  if (typeof v !== 'string') throw new HttpsError('invalid-argument', `${field}이(가) 필요해요.`);
  const s = v.trim();
  if (s.length < min || s.length > max) {
    throw new HttpsError('invalid-argument', `${field}은(는) ${min}~${max}자여야 해요.`);
  }
  return s;
}

export { HttpsError };
