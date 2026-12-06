(async () => {
  const CDP = 'http://127.0.0.1:9227';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let tabs = [];
  for (let i = 0; i < 20; i++) {
    try { tabs = await (await fetch(CDP + '/json/list')).json(); if (tabs.some(t => t.type === 'page')) break; } catch (e) {}
    await sleep(400);
  }
  const p = tabs.find(t => t.type === 'page');
  if (!p) { console.log('NO PAGE'); process.exit(1); }
  const ws = new WebSocket(p.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let n = 0; const pend = {};
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  const send = (method, params) => new Promise(r => { const id = ++n; pend[id] = r; ws.send(JSON.stringify({ id, method, params: params || {} })); });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : null; };

  const BASE = 'https://karuna-ki-enhanced-v2.pages.dev';
  let ok = true;
  for (const manual of ['aimee', 'vincent']) {
    await send('Page.navigate', { url: BASE + '/' + manual + '/?sharecode=GYGKUIROG5' });
    await sleep(4500);
    const initial = await ev("({tabs:[].map.call(document.querySelectorAll('.lang-tabs button'),b=>b.dataset.lang),active:(document.querySelector('.lang-tabs button.active')||{}).dataset&&document.querySelector('.lang-tabs button.active').dataset.lang,paras:document.querySelectorAll('.para').length,firstText:(document.querySelector('.para .text')||{}).textContent||'',title:document.title})");
    console.log('=== ' + manual + ' 初始 ===');
    console.log(JSON.stringify(initial));
    for (const lang of ['zho', 'eng', 'vie']) {
      await ev("(function(){var b=document.querySelector('.lang-tabs button[data-lang=" + lang + "]');if(!b)return;var ev=new MouseEvent('click',{bubbles:true});b.dispatchEvent(ev);})()");
      await sleep(700);
      const r = await ev("({active:(document.querySelector('.lang-tabs button.active')||{}).dataset&&document.querySelector('.lang-tabs button.active').dataset.lang,firstText:(document.querySelector('.para .text')||{}).textContent||'',meta:document.getElementById('p-meta').textContent})");
      const changed = r && r.active === lang && r.firstText && r.firstText !== initial.firstText;
      ok = ok && changed;
      console.log((changed ? 'PASS' : 'FAIL') + ' | ' + lang + ' | active=' + (r && r.active) + ' | ' + ((r && r.firstText) || '').slice(0, 70));
    }
    // 语音 src（不真的持续播放，读完立即停）
    await ev("(function(){var b=document.querySelector('.lang-tabs button[data-lang=vie]');if(b)b.click();})()");
    await sleep(500);
    await ev("(function(){var b=document.querySelector('.para button.play');if(b)b.click();})()");
    await sleep(1800);
    const au = await ev("({src:(document.getElementById('kk-audio')||{}).currentSrc||'',ready:(document.getElementById('kk-audio')||{}).readyState||0,err:(document.getElementById('kk-audio')||{}).error&&document.getElementById('kk-audio').error.code||0})");
    const passAu = au && /\/vie\//.test(au.src) && au.ready >= 2 && !au.err;
    ok = ok && passAu;
    console.log((passAu ? 'PASS' : 'FAIL') + ' | 越语语音 | ' + JSON.stringify(au));
    await ev("(function(){var p=window.KARUNA_PLAYER;if(p)p.stop();})()");
  }
  console.log(ok ? 'PASS 四语切换与语音全部正常' : 'FAIL 存在故障');
  ws.close(); process.exit(ok ? 0 : 2);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
