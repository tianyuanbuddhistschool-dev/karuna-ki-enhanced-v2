// 教材页四语文字与语音路径验证（全程静音，不调用 play）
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

  await send('Page.navigate', { url: 'https://karuna-ki-enhanced-v2.pages.dev/book/?sharecode=GYGKUIROG5' });
  await sleep(5000);

  const initial = await ev("({langs:[].map.call(document.querySelectorAll('#langs button'),b=>b.dataset.l),on:(document.querySelector('#langs button.on')||{}).dataset&&document.querySelector('#langs button.on').dataset.l,body:(document.getElementById('body')||{}).textContent||'',au:(document.getElementById('au')||{}).src||'',lab:(document.getElementById('au-lab')||{}).textContent||''})");
  console.log('=== 初始 ===');
  console.log(JSON.stringify({ langs: initial.langs, on: initial.on, body: initial.body.slice(0, 60), au: initial.au, lab: initial.lab }));

  let ok = !!initial.langs && initial.langs.length === 4;
  const checks = {
    zho: { need: '灵气', voice: 'Yunxi' },
    eng: { need: 'Chapter', voice: 'Brian' },
    vie: { need: 'Chương', voice: 'NamMinh' },
  };
  for (const lang of ['zho', 'eng', 'vie']) {
    await ev("(function(){var b=document.querySelector('#langs button[data-l=" + lang + "]');if(b)b.click();})()");
    await sleep(1200);
    const r = await ev("({on:(document.querySelector('#langs button.on')||{}).dataset&&document.querySelector('#langs button.on').dataset.l,body:(document.getElementById('body')||{}).textContent||'',au:(document.getElementById('au')||{}).src||'',lab:(document.getElementById('au-lab')||{}).textContent||''})");
    const c = checks[lang];
    const textOk = r && r.body.indexOf(c.need) >= 0;
    const srcOk = r && r.au.indexOf('/assets/tts/' + lang + '/') >= 0;
    const labOk = r && r.lab.indexOf(c.voice) >= 0;
    const pass = r && r.on === lang && textOk && srcOk && labOk;
    ok = ok && pass;
    console.log((pass ? 'PASS' : 'FAIL') + ' | ' + lang + ' | on=' + (r && r.on) + ' | text=' + textOk + ' | src=' + srcOk + ' | lab=' + labOk + ' | ' + (r && r.body || '').slice(0, 50).replace(/\n/g, ' '));
    console.log('     au=' + (r && r.au || ''));
  }
  console.log(ok ? 'PASS 教材四语文字与语音路径正常' : 'FAIL 存在故障');
  ws.close(); process.exit(ok ? 0 : 2);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
