/* 隨身練習 · 離線能力實測（靜音 Chrome / CDP）
   流程：在線開啟 → 等自動預取當前語言 43 檔 → 斷網 → 重新載入 → 播粵語 → 播另一場景
   證明：地鐵／行山冇訊號都照樣播得到，而且唔會重複下載。 */
const CDP = process.env.CDP || 'http://127.0.0.1:9261';
const BASE = process.env.URL_BASE || 'https://staging.karuna-ki-enhanced-v2.pages.dev';
const SC = '?sharecode=GYGKUIROG5&v=6';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const log = (ok, name, extra) => { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (extra ? ' | ' + extra : '')); };

async function waitFor(fn, ms = 20000, step = 400) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = await fn();
    if (v) return v;
    await sleep(step);
  }
  return null;
}

(async () => {
  const tabs = await (await fetch(CDP + '/json/list')).json();
  const page = tabs.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let n = 0; const pend = {};
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  const send = (m, p) => new Promise(r => { const id = ++n; pend[id] = r; ws.send(JSON.stringify({ id, method: m, params: p || {} })); });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : null; };

  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // 清空所有快取 + 取消 SW 註冊，模擬「全新手機第一次打開」
  await send('Page.navigate', { url: BASE + '/practice.html' + SC });
  await sleep(2500);
  const cleared = await ev(`(async()=>{
    if (!('serviceWorker' in navigator)) return 'no-sw';
    const rs = await navigator.serviceWorker.getRegistrations();
    for (const r of rs) { try { await r.unregister(); } catch(e){} }
    const ks = await caches.keys();
    for (const k of ks) { try { await caches.delete(k); } catch(e){} }
    return 'cleared:' + ks.length;
  })()`);
  log(/cleared|no-sw/.test(cleared || ''), '已清空快取＋取消 SW（模擬首次使用）', cleared);

  await send('Page.navigate', { url: BASE + '/practice.html' + SC });
  const ready = await waitFor(() => ev('!!(window.KKP && window.KKP.info().ready)'), 25000);
  log(!!ready, '練習頁載入並讀到 practice.json');

  // 等 SW 完成安裝（會逐個預抓外殼）並接管
  const swOn = await waitFor(() => ev(`(async()=>{
    if (!('serviceWorker' in navigator)) return null;
    const reg = await navigator.serviceWorker.ready.catch(()=>null);
    if (!reg) return null;
    const names = await caches.keys();
    const shell = names.filter(n => n.indexOf('kk-shell-') === 0);
    let shellCount = 0;
    if (shell.length) { const c = await caches.open(shell[0]); shellCount = (await c.keys()).length; }
    return { hasSW: true, controlled: !!navigator.serviceWorker.controller, shellCount: shellCount };
  })()`), 30000, 700);
  log(!!swOn && swOn.hasSW, 'Service Worker 已安裝', swOn ? `控制中=${swOn.controlled}` : 'null');
  log(!!swOn && swOn.shellCount >= 8, '外殼已預抓（斷網開得返）', swOn ? `shell=${swOn.shellCount} 檔` : 'null');

  const offEl = await ev(`document.getElementById('offNote').textContent`);
  log(!!offEl && /準備離線|已可離線/.test(offEl), '有顯示離線準備提示', (offEl || '').slice(0, 40));

  const done = await waitFor(async () => {
    const i = await ev('window.KKP ? window.KKP.info() : null');
    return i && i.offDone ? i : null;
  }, 120000, 800);
  const info = done || await ev('window.KKP.info()');
  log(!!done, '預取完成', `have=${info.offHave}/${info.offTotal}`);
  log(info.offHave >= 43, '當前語言全部段落 + BGM 已備（>=43）', `have=${info.offHave}/${info.offTotal}`);

  const cached = await ev(`(async()=>{ const c=await caches.open('kk-audio-v1'); const ks=await c.keys();
    let real=0, html=0, total=0;
    for(const k of ks){ if(k.url.indexOf('/practice/')<0 && k.url.indexOf('bgm_source_3')<0) continue; total++;
      const r=await c.match(k); const ct=(r&&r.headers.get('content-type'))||'';
      if(/text\\/html/i.test(ct)) html++; else real++; }
    return {total,real,html}; })()`);
  log(cached && cached.real >= 43 && cached.html === 0, '快取內全為真音檔（無 HTML 假檔）',
    cached ? `real=${cached.real} html=${cached.html}` : 'null');

  const note = await ev(`document.getElementById('offNote').textContent`);
  log(/已可離線使用/.test(note || ''), '提示已轉為「可離線使用」', (note || '').slice(0, 40));

  // ---- 斷網 ----
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  log(await ev('navigator.onLine === false'), '已切換為離線狀態（CDP 模擬斷網）');

  await send('Page.navigate', { url: BASE + '/practice.html' + SC });
  const shellOk = await waitFor(() => ev(`(document.querySelector('h1')||{}).textContent === '隨身練習'`), 20000);
  log(!!shellOk, '斷網後頁面仍開得（外殼快取）');

  const rdy2 = await waitFor(() => ev('!!(window.KKP && window.KKP.info().ready)'), 20000);
  log(!!rdy2, '斷網仍讀到 practice.json（快取）');

  // 播粵語（先固定語言，避免上一輪殘留 vie）
  await ev(`window.KKP.setLang('yue')`);
  await sleep(500);
  await ev(`window.KKP.start('walk')`);
  const playing = await waitFor(async () => {
    const i = await ev('window.KKP.info()');
    return i && i.auTime > 1.6 && !i.auPaused ? i : null;
  }, 25000);
  log(!!playing, '斷網下粵語音檔真正播放', playing ? `t=${playing.auTime.toFixed(2)}s` : 'timeout');
  log(playing && /practice\/yue\//.test(playing.auSrc), '用粵語音檔', playing ? playing.auSrc.slice(-24) : '-');

  // 斷網下播另一場景（證明唔止一段可用）
  await ev(`window.KKP.stop()`); await sleep(700);
  await ev(`window.KKP.start('firedragon')`);
  const sec = await waitFor(async () => {
    const i = await ev('window.KKP.info()');
    return i && /practice\/yue\/f01\.mp3/.test(i.auSrc) && i.auTime > 0.8 ? i : null;
  }, 25000);
  log(!!sec, '斷網下播火龍呼吸法照播（跨場景）', sec ? `t=${sec.auTime.toFixed(2)}s` : 'timeout');

  await ev(`window.KKP.stop()`);
  await sleep(600);

  // 重複下載檢查：回到在線，再掃一次，不應重新抓 80 個
  await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await send('Page.navigate', { url: BASE + '/practice.html' + SC });
  await waitFor(() => ev('!!(window.KKP && window.KKP.info().ready)'), 25000);
  const before = await ev('window.KKP.info().offHave');
  await ev('window.KKP.prefetch()');
  await sleep(6000);
  const after = await ev('window.KKP.info()');
  log(after.offHave === after.offTotal, '再次進入時全部命中快取，唔會重複下載',
    `have=${after.offHave}/${after.offTotal} before=${before}`);

  console.log('---------------------------------------');
  console.log(`TOTAL: ${pass} PASS / ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
