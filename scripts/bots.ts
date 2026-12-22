// 개발용 봇 반 친구들. 에뮬레이터가 떠 있을 때:
//   npm run bots -- <초대코드> [봇 수]
// 일부는 자리에 앉아 공부(실제 세션 + heartbeat), 일부는 인도를 걸어다닌다. Ctrl+C 로 정리하고 종료.
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, onDisconnect, ref, remove, set } from 'firebase/database';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { CATEGORIES, randomAppearance, type Category } from '@doit/shared';
import { buildCafe, buildLounge } from '../apps/web/src/game/world/cafe';

const [inviteCode, countArg] = process.argv.slice(2);
if (!inviteCode) {
  console.error('사용법: npm run bots -- <초대코드> [봇 수]');
  process.exit(1);
}
const COUNT = Number(countArg ?? 5);
const NAMES = ['민준', '서연', '도윤', '하은', '지호', '수아', '예준', '지유', '시우', '채원'];
const EMOTES = ['안녕!', '화이팅', 'ㅋㅋㅋ', '굿', '졸려', '도와줘'];
const TASKS: [Category, string][] = [
  ['dev', 'Doit 로그인 구현'],
  ['dev', '알고리즘 문제 풀이'],
  ['study', '정보처리기능사 필기'],
  ['design', '포트폴리오 UI'],
  ['plan', '해커톤 기획서'],
  ['dev', '스프링 API 리팩터링'],
];
const projectId = 'demo-doit';
const map = buildCafe();
const seats = [...map.seats].sort(() => Math.random() - 0.5);

interface Bot {
  name: string;
  stop: () => Promise<void>;
}

async function spawn(i: number, sleeper = false): Promise<Bot> {
  const app = initializeApp({ apiKey: 'demo-key', projectId, appId: `bot${i}`, databaseURL: `https://${projectId}-default-rtdb.firebaseio.com` }, `bot${i}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getDatabase(app);
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
  const fns = getFunctions(app, 'asia-northeast3');
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  const call = async <T>(name: string, data: unknown) => (await httpsCallable(fns, name)(data)).data as T;

  const { user } = await signInAnonymously(auth);
  const name = `${NAMES[i % NAMES.length]}(봇)`;
  const appearance = randomAppearance();
  await call('createProfile', { name, appearance });
  const { classId } = await call<{ classId: string }>('joinClass', { inviteCode });
  const me = ref(db, `rooms/${classId}/presence/${user.uid}`);
  await onDisconnect(me).remove();

  const studying = !sleeper; // 1층은 작업, 2층 라운지 봇은 잠

  if (sleeper) {
    // 2층: 소파에 눕거나 빈백에 기대 잔다
    const lounge = buildLounge();
    const restSeats = lounge.seats.filter((s) => s.rest);
    const seat = restSeats[i % restSeats.length]!;
    await set(me, {
      ...base,
      col: seat.col + 0.5,
      row: seat.row + 0.5,
      facing: seat.facing,
      pose: seat.rest,
      seatId: seat.id,
      floor: 2,
      state: 'idle',
      category: null,
      title: null,
      studySec: 0,
      studyAt: 0,
    });
    console.log(`  ${name}: 2층 ${seat.zone} 에서 자는 중`);
    return { name, stop: async () => void (await remove(me).catch(() => {})) };
  }
  const timers: ReturnType<typeof setInterval>[] = [];
  let emote: { e: string; at: number } | null = null;
  let sessionId: string | null = null;

  const base = { name, appearance, emote: null as typeof emote };
  if (studying) {
    const seat = seats[i % seats.length]!;
    const [category, title] = TASKS[i % TASKS.length]!;
    ({ sessionId } = await call<{ sessionId: string }>('startSession', { category, title }));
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
        category,
        title,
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
    console.log(`  ${name}: ${seat.zone} 자리에서 [${CATEGORIES[category].label}] ${title} (${Math.round((Date.now() - startedAt) / 1000)}s)`);
  } else {
    // 창가 바 뒤쪽 통로를 왕복
    let row = 3 + Math.random() * 6;
    let dir = 1;
    const col = 2.5;
    timers.push(
      setInterval(() => {
        row += dir * 0.4;
        if (row > 10.5 || row < 2.5) dir *= -1;
        set(me, { ...base, emote, col, row, facing: dir > 0 ? 'pr' : 'nr', pose: 'walk', seatId: null, state: 'idle', category: null, title: null, studySec: 0, studyAt: 0 });
      }, 200),
    );
    console.log(`  ${name}: 돌아다니는 중`);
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

console.log(`봇 ${COUNT}명을 반(${inviteCode})에 보내는 중…`);
const bots: Bot[] = [];
for (let i = 0; i < COUNT; i++) bots.push(await spawn(i));
// 2층 라운지에서 자는 봇 두 명
for (let i = 0; i < 2; i++) bots.push(await spawn(COUNT + i, true));
console.log('준비 완료. Ctrl+C 로 종료');

const shutdown = async () => {
  console.log('\n정리 중…');
  await Promise.all(bots.map((b) => b.stop()));
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
