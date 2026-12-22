// 개발용 봇 반 친구들. 에뮬레이터가 떠 있을 때:
//   npm run bots -- <초대코드> [봇 수]
// 일부는 자리에 앉아 공부(실제 세션 + heartbeat), 일부는 인도를 걸어다닌다. Ctrl+C 로 정리하고 종료.
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, onDisconnect, ref, remove, set } from 'firebase/database';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { randomAppearance, SUBJECTS, type Subject } from '@doit/shared';
import { buildSeoul } from '../apps/web/src/game/world/map';

const [inviteCode, countArg] = process.argv.slice(2);
if (!inviteCode) {
  console.error('사용법: npm run bots -- <초대코드> [봇 수]');
  process.exit(1);
}
const COUNT = Number(countArg ?? 5);
const NAMES = ['민준', '서연', '도윤', '하은', '지호', '수아', '예준', '지유', '시우', '채원'];
const EMOTES = ['👋', '😀', '🔥', '💤', '👍'];
const projectId = 'demo-doit';
const map = buildSeoul();
const seats = [...map.seats].sort(() => Math.random() - 0.5);

interface Bot {
  name: string;
  stop: () => Promise<void>;
}

async function spawn(i: number): Promise<Bot> {
  const app = initializeApp({ apiKey: 'demo-key', projectId, appId: `bot${i}`, databaseURL: `https://${projectId}-default-rtdb.firebaseio.com` }, `bot${i}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getDatabase(app);
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
  const fns = getFunctions(app, 'asia-northeast3');
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  const call = async <T>(name: string, data: unknown) => (await httpsCallable(fns, name)(data)).data as T;

  const { user } = await signInAnonymously(auth);
  const name = `🤖${NAMES[i % NAMES.length]}`;
  const appearance = randomAppearance();
  await call('createProfile', { name, appearance });
  const { classId } = await call<{ classId: string }>('joinClass', { inviteCode });
  const me = ref(db, `rooms/${classId}/presence/${user.uid}`);
  await onDisconnect(me).remove();

  const studying = i % 3 !== 2; // 3명 중 2명은 공부, 1명은 산책
  const timers: ReturnType<typeof setInterval>[] = [];
  let emote: { e: string; at: number } | null = null;
  let sessionId: string | null = null;

  const base = { name, appearance, emote: null as typeof emote };
  if (studying) {
    const seat = seats[i % seats.length]!;
    const subject = (Object.keys(SUBJECTS) as Subject[])[i % 6]!;
    ({ sessionId } = await call<{ sessionId: string }>('startSession', { subject }));
    const startedAt = Date.now();
    let validSec = 0;
    const write = () =>
      set(me, {
        ...base,
        emote,
        col: seat.col + 0.5,
        row: seat.row + 0.5,
        facing: seat.facing,
        pose: 'sit',
        seatId: seat.id,
        state: 'studying',
        subject,
        studySec: validSec,
        studyAt: Date.now(),
      });
    await write();
    timers.push(
      setInterval(async () => {
        const r = await call<{ validSec: number }>('heartbeat', { sessionId });
        validSec = r.validSec;
        await write();
      }, 60_000),
    );
    timers.push(
      setInterval(() => {
        if (Math.random() < 0.3) {
          emote = { e: EMOTES[Math.floor(Math.random() * EMOTES.length)]!, at: Date.now() };
          write();
        }
      }, 9_000),
    );
    console.log(`  ${name}: ${map.seats.find((s) => s.id === seat.id)?.zone} 에서 ${SUBJECTS[subject].label} 공부 (${Math.round((Date.now() - startedAt) / 1000)}s)`);
  } else {
    // 동서 대로 남쪽 인도를 왕복
    let col = 2 + Math.random() * 20;
    let dir = 1;
    const row = 16.5;
    timers.push(
      setInterval(() => {
        col += dir * 0.6;
        if (col > 60 || col < 2) dir *= -1;
        set(me, { ...base, emote, col, row, facing: dir > 0 ? 'pc' : 'nc', pose: 'walk', seatId: null, state: 'idle', subject: null, studySec: 0, studyAt: 0 });
      }, 200),
    );
    console.log(`  ${name}: 산책 중`);
  }

  return {
    name,
    stop: async () => {
      timers.forEach(clearInterval);
      if (sessionId) await call('endSession', { sessionId }).catch(() => {});
      await remove(me).catch(() => {});
    },
  };
}

console.log(`🤖 봇 ${COUNT}명을 반(${inviteCode})에 보내는 중…`);
const bots: Bot[] = [];
for (let i = 0; i < COUNT; i++) bots.push(await spawn(i));
console.log('✅ 준비 완료. Ctrl+C 로 종료');

process.on('SIGINT', async () => {
  console.log('\n정리 중…');
  await Promise.all(bots.map((b) => b.stop()));
  process.exit(0);
});
