/* 截圖：練習頁五張卡（手機） */
const CDP = 'http://127.0.0.1:9274';
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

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
  await send('Page.navigate', { url: 'https://staging.karuna-ki-enhanced-v2.pages.dev/practice.html?sharecode=GYGKUIROG5&v=5' });
  await sleep(6000);
  // 等預取完成提示（最多 20 秒），令畫面顯示「已可離線使用」
  for (let i = 0; i < 20; i++) {
    const t = await ev(`(document.getElementById('offNote')||{}).textContent||''`);
    if (/已可離線/.test(t)) break;
    await sleep(1500);
  }
  const h = await ev(`document.documentElement.scrollHeight`);
  console.log('page height', h);
  let r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 390, height: Math.min(h, 1400), scale: 2 } });
  fs.writeFileSync('F:/2026-12-05-15-07-05/_shot_practice_cards.png', Buffer.from(r.result.data, 'base64'));
  console.log('saved cards');
  process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
