const lines = (s) => s.split(/\s+/).map((x) => x.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '')).filter(Boolean);
const work = document.getElementById('work');
const play = document.getElementById('play');
const ok = document.getElementById('ok');

chrome.storage.sync.get(['work', 'play']).then((v) => {
  work.value = (v.work ?? []).join('\n');
  play.value = (v.play ?? []).join('\n');
});
document.getElementById('save').addEventListener('click', async () => {
  await chrome.storage.sync.set({ work: lines(work.value), play: lines(play.value) });
  ok.textContent = '저장됨';
  setTimeout(() => (ok.textContent = ''), 1500);
});
