// Doit 페이지 안에서: 확장 → 페이지로 탭 종류를 전달한다.
// Doit 페이지가 아닌 localhost 에서도 돌 수 있으니, 페이지가 먼저 인사해야 등록한다.
(() => {
  let registered = false;
  const post = (cat) => window.postMessage({ __doitExt: 1, cat }, location.origin);
  const hello = () => {
    chrome.runtime.sendMessage({ hello: true }, (r) => {
      if (chrome.runtime.lastError) return;
      registered = true;
      if (r?.cat) post(r.cat);
    });
  };
  window.addEventListener('message', (e) => {
    if (e.source === window && e.data?.__doitPage === 1) hello();
  });
  chrome.runtime.onMessage.addListener((msg) => {
    if (registered && msg?.cat) post(msg.cat);
  });
})();
