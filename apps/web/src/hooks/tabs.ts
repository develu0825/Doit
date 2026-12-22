/**
 * 같은 브라우저에 Doit 탭이 여러 개 열려 있는지 서로 알려 준다 (BroadcastChannel).
 * - 탭 하나를 닫아도 다른 탭이 열려 있으면 작업을 멈추지 않는다
 * - 닫힌 탭이 남긴 "자러 감" 표시를 남은 탭이 바로 덮어쓴다
 * 숨겨진 탭은 타이머가 1분에 한 번으로 느려져서, 살아 있다고 보는 시간을 넉넉히 잡는다.
 */
const ch = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('doit-tabs') : null;
let lastOther = 0;
const byeHandlers = new Set<() => void>();

ch?.addEventListener('message', (e: MessageEvent) => {
  if (e.data?.t === 'alive') lastOther = Date.now();
  else if (e.data?.t === 'hello') {
    lastOther = Date.now();
    ch.postMessage({ t: 'alive' });
  } else if (e.data?.t === 'bye') byeHandlers.forEach((f) => f());
});
ch?.postMessage({ t: 'hello' });
setInterval(() => ch?.postMessage({ t: 'alive' }), 3000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && ch?.postMessage({ t: 'alive' }));

/** 다른 Doit 탭이 아직 열려 있나 */
export const otherTabOpen = () => Date.now() - lastOther < 75_000;
/** 이 탭이 닫힌다고 알린다 */
export const sayBye = () => ch?.postMessage({ t: 'bye' });
/** 다른 탭이 닫히면 */
export function onOtherTabBye(fn: () => void) {
  byeHandlers.add(fn);
  return () => byeHandlers.delete(fn);
}
