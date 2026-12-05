// 实测新 Cloudflare 语音链路：Aimee + Vincent，逐段 + 整页
const SITE = 'https://karuna-ki-enhanced-v2.pages.dev';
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
  let mp3 = [];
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
  let allPass = true;

  for (const manual of ['aimee', 'vincent']) {
    mp3 = [];
    await send('Page.navigate', { url: SITE + '/' + manual + '/index.html?sharecode=GYGKUIROG5' });
    let ready = false;
    for (let i = 0; i < 30; i++) {
      await sleep(600);
      ready = await ev("!!document.getElementById('p-play') && document.querySelectorAll('#paras .para').length > 0");
      if (ready) break;
    }
    await ev("(function(){var b=document.getElementById('p-play');if(b)b.click();})()");
    await sleep(6000);

    const audioState = await ev("(function(){var a=document.querySelector('audio:not(#kk-bgm)');if(!a)return 'none';return JSON.stringify({src:(a.currentSrc||'').slice(0,130),readyState:a.readyState,err:a.error&&a.error.code});})()");
    const bad = mp3.filter(r => !(r.status >= 200 && r.status < 300 && /audio/.test(r.mime)));
    console.log('\n=== ' + manual.toUpperCase() + ' ===');
    console.log('就绪:', ready, '| mp3 响应:', mp3.length, '| 失败:', bad.length);
    mp3.forEach(r => console.log('  ' + r.status + ' ' + r.mime + ' | ' + r.url.slice(0, 125)));
    console.log('audio:', audioState);
    if (!ready || mp3.length === 0 || bad.length > 0) allPass = false;
  }

  console.log('\n' + (allPass ? 'PASS 新 Cloudflare 语音链路全部正常' : 'FAIL 有语音链路异常'));
  ws.close();
  process.exit(allPass ? 0 : 2);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
