/* 呼吸法（紫羅蘭 / 火龍）· 端到端實測（靜音 Chrome / CDP）
   覆蓋：分組顯示、卡片、粵語真播、安全提示、BGM duck、語言切換、時長、離線預取涵蓋 */
const CDP = process.env.CDP || 'http://127.0.0.1:9280';
const BASE = process.env.URL_BASE || 'https://staging.karuna-ki-enhanced-v2.pages.dev';
const SC = '?sharecode=GYGKUIROG5&v=6';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const log = (ok, n, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + ' | ' + n + (x ? ' | ' + x : '')); };

async function waitFor(fn, ms = 25000, step = 400) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await sleep(step); }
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

  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: BASE + '/practice.html' + SC });
  const ready = await waitFor(() => ev('!!(window.KKP && window.KKP.info().ready)'), 30000);
  log(!!ready, '練習頁載入');

  const cards = await ev(`[].slice.call(document.querySelectorAll('.card')).map(function(b){return {id:b.getAttribute('data-s'),t:b.querySelector('.nm').textContent}}) `);
  log(cards && cards.length === 5, '共 5 張卡（3 情境 + 2 呼吸法）', cards ? cards.map(c => c.id).join(',') : 'null');
  log(cards && cards[3] && cards[3].id === 'violet' && /紫羅蘭/.test(cards[3].t), '第 4 張係紫羅蘭呼吸法', cards && cards[3] ? cards[3].t : '-');
  log(cards && cards[4] && cards[4].id === 'firedragon' && /火龍/.test(cards[4].t), '第 5 張係火龍呼吸法', cards && cards[4] ? cards[4].t : '-');

  const grps = await ev(`[].slice.call(document.querySelectorAll('.grp')).map(function(e){return e.textContent})`);
  log(grps && grps.length === 2, '有兩個分組標題', grps ? grps.join(' / ') : 'null');
  log(grps && /情境練習/.test(grps[0]) && /呼吸法/.test(grps[1]), '分組次序：情境練習 → 呼吸法');

  // 紫羅蘭
  await ev(`window.KKP.setLang('yue')`); await sleep(400);
  await ev(`window.KKP.start('violet')`); await sleep(2500);
  const v = await waitFor(async () => {
    const i = await ev('window.KKP.info()');
    return i && /practice\/yue\/v01\.mp3/.test(i.auSrc) && i.auTime > 1.5 && !i.auPaused ? i : null;
  }, 30000);
  log(!!v, '紫羅蘭粵語真正播放', v ? `t=${v.auTime.toFixed(2)}s` : 'timeout');
  log(v && v.bgmVol > 0.4 && v.bgmVol <= 0.5, '紫羅蘭 BGM 壓到 0.45（唔蓋過引導）', v ? 'vol=' + v.bgmVol : '-');
  log(v && v.total === 11, '紫羅蘭 11 段', v ? 'total=' + v.total : '-');
  await ev(`window.KKP.stop()`); await sleep(700);

  // 火龍
  await ev(`window.KKP.start('firedragon')`); await sleep(2500);
  const f = await waitFor(async () => {
    const i = await ev('window.KKP.info()');
    return i && /practice\/yue\/f01\.mp3/.test(i.auSrc) && i.auTime > 1.5 && !i.auPaused ? i : null;
  }, 30000);
  log(!!f, '火龍粵語真正播放', f ? `t=${f.auTime.toFixed(2)}s` : 'timeout');
  const safe = await ev(`(function(){var b=document.getElementById('safetyBox');return {vis:!b.classList.contains('hidden'), txt:b.textContent}})()`);
  log(safe && safe.vis && /高血壓|高血压/.test(safe.txt), '火龍顯示安全提示', safe ? safe.txt.slice(0, 30) : 'null');
  log(safe && /懷孕|怀孕/.test(safe.txt) && /頭暈|头晕/.test(safe.txt), '安全提示含禁忌與即停指示');
  log(f && f.bgmVol > 0.35 && f.bgmVol <= 0.42, '火龍 BGM 壓到 0.40', f ? 'vol=' + f.bgmVol : '-');
  log(f && f.total === 11, '火龍 11 段', f ? 'total=' + f.total : '-');

  // 播放中切語言
  await ev(`window.KKP.setLang('eng')`); await sleep(1500);
  const e2 = await waitFor(async () => {
    const i = await ev('window.KKP.info()');
    return i && /practice\/eng\//.test(i.auSrc) ? i : null;
  }, 25000);
  log(!!e2, '播放中切英文，音檔同步換語言', e2 ? e2.auSrc.slice(-18) : 'timeout');
  const safeEn = await ev(`document.getElementById('safetyBox').textContent`);
  log(/high blood pressure/i.test(safeEn || ''), '安全提示跟語言切換', (safeEn || '').slice(0, 30));
  await ev(`window.KKP.stop()`); await sleep(600);

  // 越南語卡片標題
  await ev(`window.KKP.setLang('vie')`); await sleep(600);
  const vt = await ev(`[].slice.call(document.querySelectorAll('.card .nm')).map(function(e){return e.textContent})`);
  log(vt && /Hơi thở Lửa Tím/.test(vt[3]) && /Rồng Lửa/.test(vt[4]), '越南語卡片標題正確', vt ? vt.slice(3).join(' / ') : '-');
  // 國語
  await ev(`window.KKP.setLang('zho')`); await sleep(600);
  const zt = await ev(`[].slice.call(document.querySelectorAll('.card .nm')).map(function(e){return e.textContent})`);
  log(zt && /紫罗兰呼吸法/.test(zt[3]) && /火龙呼吸法/.test(zt[4]), '國語卡片標題正確', zt ? zt.slice(3).join(' / ') : '-');
  await ev(`window.KKP.setLang('yue')`); await sleep(500);

  // 離線預取應該包埋新音檔（唔用畫面卡住，只查總數）
  const off = await waitFor(async () => {
    const i = await ev('window.KKP.info()');
    return i && i.offDone ? i : null;
  }, 180000, 1500);
  log(!!off && off.offHave >= 43, '離線預取涵蓋當前語言全部段落 + BGM', off ? `have=${off.offHave}/${off.offTotal}` : 'timeout');

  // 桌面版
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE + '/practice.html' + SC });
  await waitFor(() => ev('!!(window.KKP && window.KKP.info().ready)'), 25000);
  const desk = await ev(`(function(){var c=[].slice.call(document.querySelectorAll('.card'));var last=c[c.length-1].getBoundingClientRect();return {n:c.length,overflow:document.documentElement.scrollWidth>window.innerWidth+1,lastBottom:Math.round(last.bottom)}})()`);
  log(desk && desk.n === 5 && !desk.overflow, '桌面版 5 卡、無橫向溢出', desk ? `n=${desk.n}` : 'null');

  console.log('---------------------------------------');
  console.log(`TOTAL: ${pass} PASS / ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
