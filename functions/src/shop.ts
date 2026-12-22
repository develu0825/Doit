import { FieldValue } from 'firebase-admin/firestore';
import { ITEM_BY_ID, SLOTS } from '@doit/shared';
import { callable, db, HttpsError } from './util';

export const buyItem = callable<'buyItem'>(async (data, uid) => {
  const item = ITEM_BY_ID[data.itemId];
  if (!item) throw new HttpsError('not-found', '없는 아이템이에요.');
  const ref = db().doc(`users/${uid}`);
  await db().runTransaction(async (tx) => {
    const user = await tx.get(ref);
    const inventory = (user.get('inventory') as string[] | undefined) ?? [];
    const coins = (user.get('coins') as number | undefined) ?? 0;
    if (inventory.includes(item.id)) throw new HttpsError('already-exists', '이미 가지고 있어요.');
    if (coins < item.price) throw new HttpsError('failed-precondition', `코인이 ${Math.ceil(item.price - coins)}개 부족해요.`);
    tx.update(ref, { coins: coins - item.price, inventory: FieldValue.arrayUnion(item.id) });
  });
  return { ok: true };
});

export const equipItem = callable<'equipItem'>(async (data, uid) => {
  if (!SLOTS.includes(data.slot)) throw new HttpsError('invalid-argument', '슬롯이 올바르지 않아요.');
  const ref = db().doc(`users/${uid}`);
  await db().runTransaction(async (tx) => {
    const user = await tx.get(ref);
    if (data.itemId === null) {
      tx.update(ref, { [`equipped.${data.slot}`]: FieldValue.delete() });
      return;
    }
    const item = ITEM_BY_ID[data.itemId];
    if (!item || item.slot !== data.slot) throw new HttpsError('invalid-argument', '그 슬롯에 낄 수 없는 아이템이에요.');
    const inventory = (user.get('inventory') as string[] | undefined) ?? [];
    if (!inventory.includes(item.id)) throw new HttpsError('failed-precondition', '가지고 있지 않은 아이템이에요.');
    tx.update(ref, { [`equipped.${data.slot}`]: item.id });
  });
  return { ok: true };
});
