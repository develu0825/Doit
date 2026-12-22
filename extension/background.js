import { classify } from './sites.js';

// 지금 맨 앞 크롬 탭의 종류만 Doit 탭에 알려 준다. 주소 자체는 보내지 않는다.
// 'doit': Doit 탭을 보고 있음, 'outside': 크롬 밖(다른 앱)에 있음

const doitTabs = async () => (await chrome.storage.session.get('doitTabs')).doitTabs ?? [];
const setDoitTabs = (ids) => chrome.storage.session.set({ doitTabs: ids });

async function current() {
  const win = await chrome.windows.getLastFocused().catch(() => null);
  if (!win || !win.focused) return 'outside';
  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  if (!tab) return 'outside';
  if ((await doitTabs()).includes(tab.id)) return 'doit';
  const { work = [], play = [] } = await chrome.storage.sync.get(['work', 'play']);
  return classify(tab.url ?? '', { work, play });
}

async function broadcast() {
  const cat = await current();
  const ids = await doitTabs();
  const alive = [];
  for (const id of ids) {
    try {
      await chrome.tabs.sendMessage(id, { cat });
      alive.push(id);
    } catch {
      // 닫혔거나 다른 사이트로 간 탭
    }
  }
  if (alive.length !== ids.length) await setDoitTabs(alive);
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.hello && sender.tab?.id != null) {
    doitTabs().then(async (ids) => {
      if (!ids.includes(sender.tab.id)) await setDoitTabs([...ids, sender.tab.id]);
      reply({ cat: await current() });
    });
    return true;
  }
});

chrome.tabs.onActivated.addListener(broadcast);
chrome.tabs.onUpdated.addListener((_id, info) => info.url && broadcast());
chrome.tabs.onRemoved.addListener(broadcast);
chrome.windows.onFocusChanged.addListener(broadcast);
chrome.storage.onChanged.addListener((_c, area) => area === 'sync' && broadcast());
