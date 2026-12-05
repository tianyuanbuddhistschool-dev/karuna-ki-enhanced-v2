// 真實瀏覽器測試（無 cache、每組全新頁面）：playPageFile → audio 實際載入整頁 MP3
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = 'https://karuna-ki-enhanced-v2.pages.dev';
const SHARE = 'GYGKUIROG5';

async function connect() {
  let targets = [];
  for (let i = 0; i < 30; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9224/json/list')).json(); if (targets.some(t => t.type === 'page')) break; } catch (e) {}
    await sleep(500);
  }
  const page = targets.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = {};
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
  function send(method, params) { return new Promise(res => { const id = ++seq; pending[id] = res; ws.send(JSON.stringify({ id, method, params: params || {} })); }); }
  async function ev(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result && r.result.exceptionDetails) return { __err: (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || r.result.exceptionDetails.text };
    return r.result && r.result.result ? r.result.result.value : null;
  }
  return { ev, send, close: () => ws.close() };
}

const results = [];
function check(name, ok, detail) { results.push({ name, ok, detail }); console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? '  ' + detail : ''}`); }

(async () => {
  const c = await connect();
  await c.send('Page.enable');
  await c.send('Runtime.enable');
  await c.send('Network.enable');
  await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  await c.send('Network.clearBrowserCache');

  for (const manual of ['aimee', 'vincent']) {
    console.log(`\n=== ${manual} ===`);
    for (const lang of ['yue', 'zho', 'eng', 'vie']) {
      for (const mode of ['orig', 'plain']) {
        // 每組全新頁面 + cache-buster，避免 audio 元素與 cache 污染
        await c.send('Page.navigate', { url: `${SITE}/${manual}/index.html?sharecode=${SHARE}&page=1&_t=${Date.now()}` });
        let ready = false;
        for (let i = 0; i < 20; i++) {
          await sleep(500);
          if (await c.ev(`!!(window.KARUNA_PLAYER && document.querySelectorAll('.para').length > 0)`) === true) { ready = true; break; }
        }
        if (!ready) { check(`${manual}/${lang}/${mode}`, false, '頁未就緒'); continue; }

        await c.ev(`(function(){var P=window.KARUNA_PLAYER;P.setLang('${lang}');P.setMode('${mode}');P.playPageFile(1,{label:'P1'});return 'ok';})()`);
        let a = null;
        for (let i = 0; i < 12; i++) {
          await sleep(600);
          a = await c.ev(`(function(){var x=document.getElementById('kk-audio');if(!x)return{none:1};return{src:x.currentSrc||x.src||'',rs:x.readyState,err:x.error?x.error.code:null,dur:isFinite(x.duration)?x.duration:0};})()`);
          if (a && a.rs >= 2) break;
        }
        if (!a || a.none) { check(`${manual}/${lang}/${mode}`, false, '無 audio'); continue; }
        const file = a.src.split('/').pop().split('?')[0];
        const expect = `${mode === 'plain' ? 'p_' : ''}${manual}_p001.mp3`;
        const ok = a.err === null && a.rs >= 2 && a.dur > 0 && file === expect;
        check(`${manual}/${lang}/${mode}`, ok, `rs=${a.rs} err=${a.err} dur=${a.dur.toFixed(1)}s ${file}${file !== expect ? ' (期望 ' + expect + ')' : ''}`);
      }
    }
  }
  c.close();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== 總結: ${pass}/${results.length} 通過 ===`);
  results.filter(r => !r.ok).forEach(f => console.log(`  ✗ ${f.name}  ${f.detail || ''}`));
})();
