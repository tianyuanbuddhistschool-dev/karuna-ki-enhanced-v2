// 实测新 Cloudflare 部署：首页渲染 + 增强层 + bgm 播放
const BASE = 'https://karuna-ki-enhanced-v2.pages.dev';
(async function () {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let targets = [];
  for (let i = 0; i < 30; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9224/json/list')).json(); if (targets.some(t => t.type === 'page')) break; } catch (e) {}
    await sleep(500);
  }
  const page = targets.find(t => t.type === 'page');
  if (!page) { console.log('FAIL no page'); process.exit(1); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = {};
  const mp3 = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; }
    if (m.method === 'Network.responseReceived' && /\.mp3/i.test(m.params.response.url)) {
      mp3.push({ url: m.params.response.url, status: m.params.response.status, mime: m.params.response.mimeType });
    }
  };
  function send(method, params) { return new Promise(res => { const id = ++seq; pending[id] = res; ws.send(JSON.stringify({ id, method, params: params || {} })); }); }
  async function ev(expr) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : null; }

  await send('Network.enable');
  await send('Page.navigate', { url: BASE + '/?sharecode=GYGKUIROG5' });
  await sleep(5000);

  const title = await ev("document.title");
  const dock = await ev("!!document.getElementById('kk-dock')");
  const fabs = await ev("document.querySelectorAll('#kk-dock .kk-fab').length");
  const cards = await ev("document.querySelectorAll('a.card').length");
  console.log('标题:', title);
  console.log('增强层 dock:', dock, '| 按钮数:', fabs, '| 首页卡片数:', cards);
  const bgm = await ev("(function(){var a=document.getElementById('kk-bgm');if(!a)return 'no-audio';return JSON.stringify({src:(a.currentSrc||a.src||'').slice(0,120),readyState:a.readyState,err:a.error&&a.error.code});})()");
  console.log('bgm audio:', bgm);
  console.log('mp3 响应:', mp3.length);
  mp3.forEach(r => console.log('  ' + r.status + ' ' + r.mime + ' | ' + r.url.slice(0, 120)));

  const pass = dock === true && fabs === 3 && cards > 0;
  console.log(pass ? 'PASS 新站首页与增强层正常' : 'FAIL 新站有问题');
  ws.close();
  process.exit(pass ? 0 : 2);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
