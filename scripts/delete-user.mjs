// 계정 하나를 완전히 지운다: 프로필, 닉네임·외형 선점, 반 멤버 목록, 로그인 계정. (작업 기록 sessions/dailyStats 는 남김)
// 사용: node scripts/delete-user.mjs <닉네임> [classId] [projectId]        ← 지울 내용만 보여 줌
//       node scripts/delete-user.mjs <닉네임> [classId] [projectId] --yes  ← 실제로 지움 (되돌릴 수 없음)
// 같은 닉네임이 여럿이면 classId 나 uid 앞부분으로 고른다 (예: 이승현 uid:6Yh5h3)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getAccessToken } = require('firebase-tools/lib/auth');
const args = process.argv.slice(2);
const apply = args.includes('--yes');
const [name, cls, PID = 'doit-ceef6'] = args.filter((a) => !a.startsWith('--'));
if (!name) {
  console.error('사용: node scripts/delete-user.mjs <닉네임> [classId] [projectId] [--yes]');
  process.exit(1);
}
const refresh = process.env.FIREBASE_TOKEN ?? readFileSync(`${process.env.HOME}/.config/doit/firebase-token`, 'utf8').trim();
const { access_token } = await getAccessToken(refresh, ['https://www.googleapis.com/auth/cloud-platform']);
const H = { Authorization: `Bearer ${access_token}`, 'x-goog-user-project': PID, 'Content-Type': 'application/json' };
const base = `https://firestore.googleapis.com/v1/projects/${PID}/databases/(default)/documents`;

const r = await (await fetch(`${base}/users?pageSize=1000&mask.fieldPaths=name&mask.fieldPaths=classId`, { headers: H })).json();
let hits = (r.documents ?? []).filter((d) => d.fields?.name?.stringValue === name);
if (cls?.startsWith('uid:')) hits = hits.filter((d) => d.name.split('/').pop().startsWith(cls.slice(4)));
else if (cls) hits = hits.filter((d) => (d.fields?.classId?.stringValue ?? 'null') === cls);
if (hits.length !== 1) {
  console.error(`'${name}'${cls ? ` (${cls})` : ''} 계정이 ${hits.length}개예요. 정확히 하나여야 해요. 같은 닉네임이 여럿이면 classId 도 붙여 주세요.`);
  for (const d of (r.documents ?? []).filter((x) => x.fields?.name?.stringValue === name)) console.error('  - uid:' + d.name.split('/').pop().slice(0, 6), '반', d.fields?.classId?.stringValue ?? '없음');
  process.exit(1);
}
const uid = hits[0].name.split('/').pop();
const claim = async (col) => {
  const q = { structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: 'uid' }, op: 'EQUAL', value: { stringValue: uid } } } } };
  return ((await (await fetch(`${base}:runQuery`, { method: 'POST', headers: H, body: JSON.stringify(q) })).json()) ?? []).filter((x) => x.document).map((x) => x.document.name);
};
const names = await claim('names');
const looks = await claim('looks');
const classId = hits[0].fields?.classId?.stringValue;
console.log(`지울 계정: ${name} (반 ${classId ?? '없음'}, uid ${uid.slice(0, 6)}…)`);
console.log(`  프로필 1개, 닉네임 선점 ${names.length}개, 외형 선점 ${looks.length}개, 로그인 계정, 반 멤버 목록에서 제외`);
if (!apply) {
  console.log('\n되돌릴 수 없어요. 실제로 지우려면 끝에 --yes 를 붙여 다시 실행하세요.');
  process.exit(0);
}
for (const n of [...names, ...looks, hits[0].name]) await fetch(`https://firestore.googleapis.com/v1/${n}`, { method: 'DELETE', headers: H });
if (classId) {
  const c = await (await fetch(`${base}/classes/${classId}`, { headers: H })).json();
  if (c.name) {
    const keep = (c.fields?.memberUids?.arrayValue?.values ?? []).map((v) => v.stringValue).filter((u) => u !== uid);
    // 그 반에 아무도 안 남으면(예전 구조의 반 등) 반 문서도 지운다
    if (!keep.length && !/^cafe-2-[1-4]$/.test(classId)) await fetch(`${base}/classes/${classId}`, { method: 'DELETE', headers: H });
    else await fetch(`${base}/classes/${classId}?updateMask.fieldPaths=memberUids`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { memberUids: { arrayValue: { values: keep.map((u) => ({ stringValue: u })) } } } }) });
  }
}
const del = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${PID}/accounts:delete`, { method: 'POST', headers: H, body: JSON.stringify({ localId: uid }) });
console.log(`✓ ${name} 계정을 지웠어요 (로그인 계정 삭제: ${del.ok ? '성공' : `실패 ${del.status}`})`);
