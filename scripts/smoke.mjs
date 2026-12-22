// M1 통합 스모크 테스트. 에뮬레이터 위에서 실행한다:
//   npx firebase emulators:exec --project demo-doit "node scripts/smoke.mjs"
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { initializeApp as initAdmin } from 'firebase-admin/app';
import { getFirestore as getAdminDb, Timestamp } from 'firebase-admin/firestore';

const projectId = 'demo-doit';
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
const admin = getAdminDb(initAdmin({ projectId }));

function client(name) {
  const app = initializeApp({ apiKey: 'demo-key', projectId, appId: name }, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const fns = getFunctions(app, 'asia-northeast3');
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  const call = async (fn, data) => (await httpsCallable(fns, fn)(data)).data;
  return { auth, db, call };
}

async function rejects(promise, code, label) {
  try {
    await promise;
  } catch (e) {
    assert.match(String(e.code), new RegExp(code), label);
    console.log(`  ${label} (${e.code})`);
    return;
  }
  assert.fail(`${label}: should have failed`);
}

const A = client('a');
const B = client('b');
await signInAnonymously(A.auth);
await signInAnonymously(B.auth);
const uidA = A.auth.currentUser.uid;

console.log('카페 입장 (반 없이 모두 한 곳)');
await rejects(A.call('enterCafe', {}), 'failed-precondition', '프로필 없이 입장 거부');
await A.call('createProfile', { name: '철수' });
await B.call('createProfile', { name: '영희' });
const classId = 'cafe';
assert.equal((await getDoc(doc(A.db, 'users', uidA))).data().classId, classId);
// 예전 반에 있던 계정도 카페로 옮겨진다
await admin.doc(`users/${B.auth.currentUser.uid}`).update({ classId: 'old-class' });
assert.equal((await B.call('enterCafe', {})).classId, classId);
const cls = (await getDoc(doc(B.db, 'classes', classId))).data();
assert.ok(cls.memberUids.includes(uidA) && cls.memberUids.includes(B.auth.currentUser.uid));
console.log('  2명 모두 카페에 입장'); 

console.log('작업 세션');
await rejects(A.call('startSession', { category: 'gaming', title: 'x' }), 'invalid-argument', '없는 작업 종류 거부');
await rejects(A.call('startSession', { category: 'dev', title: '' }), 'invalid-argument', '빈 작업 이름 거부');
const { sessionId } = await A.call('startSession', { category: 'dev', title: 'Doit 로그인 구현' });

// 60초 공부한 것처럼 lastBeat를 당긴다.
const backdate = (sec) =>
  admin.doc(`sessions/${sessionId}`).update({ lastBeat: Timestamp.fromMillis(Date.now() - sec * 1000) });
await backdate(60);
let hb = await A.call('heartbeat', { sessionId });
assert.ok(hb.validSec >= 60 && hb.validSec <= 61, `60초 인정 (got ${hb.validSec})`);
console.log(`  heartbeat 60초 인정 → validSec=${hb.validSec}`);

await backdate(600);
hb = await A.call('heartbeat', { sessionId });
assert.ok(hb.validSec - 60 <= 151, `긴 공백은 150초까지만 (got ${hb.validSec})`);
console.log(`  10분 공백은 150초만 인정 → validSec=${hb.validSec}`);

const paused = await A.call('pauseSession', { sessionId });
assert.equal(paused.status, 'paused');
await backdate(300);
hb = await A.call('heartbeat', { sessionId });
assert.equal(hb.validSec, paused.validSec, '일시정지 중엔 시간 안 쌓임');
console.log('  일시정지 중 시간 안 쌓임');
await A.call('resumeSession', { sessionId });
await rejects(A.call('confirmFocus', { sessionId }), 'failed-precondition', '집중 체크 시간 전 응답 거부');

// 집중 체크를 놓친 상황: 체크 시각을 10분 전으로 당긴다 (응답 기한 5분).
await admin.doc(`sessionSecrets/${sessionId}`).set({ focusCheckAt: Timestamp.fromMillis(Date.now() - 600_000) });
await backdate(60);
hb = await A.call('heartbeat', { sessionId });
assert.equal(hb.status, 'paused');
assert.equal((await admin.doc(`sessions/${sessionId}`).get()).get('pauseReason'), 'focus_missed');
console.log('  집중 체크 놓치면 자동 일시정지');

await A.call('resumeSession', { sessionId });
await admin.doc(`sessionSecrets/${sessionId}`).set({ focusCheckAt: Timestamp.fromMillis(Date.now() - 10_000) });
await A.call('confirmFocus', { sessionId });
console.log('  기한 안에 집중 체크 응답 성공');

console.log('성장 (M2)');
let me = (await admin.doc(`users/${uidA}`).get()).data();
assert.ok(Math.abs(me.xp - 3.5) < 0.05, `210초 → XP 3.5 (got ${me.xp})`);
assert.ok(Math.abs(me.statXp.dev - 3.5) < 0.05, '개발 작업 → 개발력 경험치');
assert.ok(Math.abs(me.coins - 13.5) < 0.05, `코인 = 3.5분 + 첫 출석 10 (got ${me.coins})`);
assert.equal(me.streak, 1);
console.log(`  XP ${me.xp.toFixed(1)}, 개발력 ${me.statXp.dev.toFixed(1)}분, 코인 ${me.coins.toFixed(1)}, 연속 ${me.streak}일`);
await rejects(A.call('allocateStat', { stat: 'dev', points: 1 }), 'failed-precondition', '포인트 없으면 스탯 찍기 거부');

// 레벨업 직전으로 만들고 1분 더 공부
await admin.doc(`users/${uidA}`).update({ xp: 59.5 });
await backdate(60);
await A.call('heartbeat', { sessionId });
me = (await admin.doc(`users/${uidA}`).get()).data();
assert.equal(me.level, 2);
assert.equal(me.freePoints, 3);
console.log('  레벨업 → Lv.2, 자유 포인트 3');
await A.call('allocateStat', { stat: 'focus', points: 2 });
me = (await admin.doc(`users/${uidA}`).get()).data();
assert.equal(me.stats.focus, 2);
assert.equal(me.freePoints, 1);
console.log('  집중력에 2포인트 분배');
await rejects(A.call('allocateStat', { stat: 'focus', points: 5 }), 'failed-precondition', '남은 포인트보다 많이 찍기 거부');

const summary = await A.call('endSession', { sessionId });
const { validSec } = summary;
assert.equal(summary.levelUps, 1);
console.log(`  종료 요약: ${validSec}초, XP +${summary.xpGained}, 코인 +${summary.coinsGained}, 레벨업 ${summary.levelUps}`);
const user = (await admin.doc(`users/${uidA}`).get()).data();
assert.equal(user.activeSessionId, null);
const daily = (await admin.collection('dailyStats').where('uid', '==', uidA).get()).docs[0].data();
assert.equal(daily.totalSec, validSec);
assert.equal(daily.byCategory.dev, validSec);
console.log(`  종료 → dailyStats 개발 ${validSec}초 기록`);

console.log('상점 (M5)');
await admin.doc(`users/${uidA}`).update({ coins: 100 });
await rejects(A.call('buyItem', { itemId: 'crown' }), 'failed-precondition', '코인 부족하면 구매 거부');
await rejects(A.call('equipItem', { slot: 'hat', itemId: 'crown' }), 'failed-precondition', '없는 아이템 장착 거부');
await admin.doc(`users/${uidA}`).update({ coins: 1000 });
await A.call('buyItem', { itemId: 'crown' });
await rejects(A.call('buyItem', { itemId: 'crown' }), 'already-exists', '같은 아이템 두 번 구매 거부');
await rejects(A.call('equipItem', { slot: 'face', itemId: 'crown' }), 'invalid-argument', '다른 슬롯 장착 거부');
await A.call('equipItem', { slot: 'hat', itemId: 'crown' });
me = (await admin.doc(`users/${uidA}`).get()).data();
assert.equal(me.coins, 500);
assert.equal(me.equipped.hat, 'crown');
console.log('  왕관 구매(1000→500) + 장착');
await A.call('equipItem', { slot: 'hat', itemId: null });
assert.equal((await admin.doc(`users/${uidA}`).get()).get('equipped.hat'), undefined);
console.log('  장착 해제');
await rejects(setDoc(doc(A.db, 'users', uidA), { coins: 99999 }, { merge: true }), 'permission-denied', '클라이언트 코인 수정 거부');

console.log('보안 규칙');
await rejects(setDoc(doc(A.db, 'users', uidA), { xp: 99999 }, { merge: true }), 'permission-denied', '클라이언트 xp 수정 거부');
const look = { skin: 1, hair: 2, hairStyle: 'bob', top: 3, bottom: 4, shoes: 1 };
await setDoc(doc(A.db, 'users', uidA), { appearance: look }, { merge: true });
assert.equal((await admin.doc(`users/${uidA}`).get()).get('appearance').hairStyle, 'bob');
console.log('  본인 외형 변경 허용');
await rejects(setDoc(doc(A.db, 'users', uidA), { appearance: { ...look, hair: 99 } }, { merge: true }), 'permission-denied', '잘못된 외형 값 거부');
await rejects(setDoc(doc(B.db, 'users', uidA), { appearance: look }, { merge: true }), 'permission-denied', '남의 외형 변경 거부');
await rejects(getDoc(doc(A.db, 'sessionSecrets', sessionId)), 'permission-denied', '집중 체크 시각 읽기 거부');
await rejects(getDoc(doc(B.db, 'sessions', sessionId)), 'permission-denied', '남의 세션 읽기 거부');
await rejects(getDoc(doc(A.db, 'inviteCodes', 'ANY123')), 'permission-denied', '서버 전용 컬렉션 읽기 거부');

console.log('\n스모크 테스트 통과');
process.exit(0);
