// 全系统端到端实测（真实 Chrome + CDP，全程静音，只验证 DOM/状态，不依赖声音）
(async () => {
  const CDP = 'http://127.0.0.1:9228';
  const BASE = 'https://karuna-ki-enhanced-v2.pages.dev';
  const Q = '?sharecode=GYGKUIROG5';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const results = [];
  const log = (group, name, pass, detail) => {
    results.push({ group, name, pass, detail });
    console.log((pass ? 'PASS' : 'FAIL') + ' | ' + group + ' | ' + name + (detail ? ' | ' + detail : ''));
  };

  // 连接到一个 page
  let tabs = [];
  for (let i = 0; i < 30; i++) {
    try { tabs = await (await fetch(CDP + '/json/list')).json(); if (tabs.some(t => t.type === 'page')) break; } catch (e) {}
    await sleep(400);
  }
  const page = tabs.find(t => t.type === 'page');
  if (!page) { console.log('NO PAGE'); process.exit(1); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let n = 0; const pend = {}; let consoleErrs = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    if (m.method === 'Runtime.exceptionThrown') consoleErrs.push((m.params.exceptionDetails.text || '').slice(0, 100));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') consoleErrs.push((m.params.entry.text || '').slice(0, 100));
  };
  const send = (method, params) => new Promise(r => { const id = ++n; pend[id] = r; ws.send(JSON.stringify({ id, method, params: params || {} })); });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : null; };
  const nav = async (url, wait) => { consoleErrs = []; await send('Page.navigate', { url }); await sleep(wait || 4500); };
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');

  // ============ 1. 首页 ============
  await nav(BASE + '/' + Q, 5000);
  let r = await ev("({title:document.title,logo:!!document.querySelector('.logo-hero')||!!document.querySelector('.boot-logo'),cards:document.querySelectorAll('a.card').length,langs:[].map.call(document.querySelectorAll('[data-lang-switch] button'),b=>b.dataset.l),inst:!!document.getElementById('btn-install'),share:!!document.getElementById('btn-share'),bootHidden:(document.getElementById('kk-boot')||{}).classList&&document.getElementById('kk-boot').classList.contains('hidden')})");
  log('首页', '标题加载', !!r && r.title && r.title.length > 0, r && r.title);
  log('首页', 'Logo显示', !!(r && r.logo));
  log('首页', '三张入口卡(Aimee/Vincent/符号)', !!(r && r.cards >= 3), r && ('cards=' + r.cards));
  log('首页', '四语按钮', !!(r && r.langs && r.langs.length === 4), r && r.langs.join(','));
  log('首页', '安装/分享按钮', !!(r && r.inst && r.share));
  log('首页', 'JS错误', consoleErrs.length === 0, consoleErrs.slice(0,2).join(';'));

  // 首页四语切换
  let homeLangOk = true, homeDetail = '';
  for (const l of ['zho','eng','vie','yue']) {
    await ev("(function(){var b=document.querySelector('[data-lang-switch] button[data-l=" + l + "]');if(b)b.click();})()");
    await sleep(500);
    const on = await ev("(document.querySelector('[data-lang-switch] button.on')||{}).dataset&&document.querySelector('[data-lang-switch] button.on').dataset.l");
    if (on !== l) { homeLangOk = false; homeDetail += l + '→' + on + ' '; }
  }
  log('首页', '四语切换', homeLangOk, homeDetail || 'yue/zho/eng/vie 全部切换成功');

  // ============ 2. Aimee 手册页：核心功能 ============
  await nav(BASE + '/aimee/index.html' + Q, 5500);
  r = await ev("({paras:document.querySelectorAll('.para').length,pages:document.querySelectorAll('#page-list *').length,dock:!!document.getElementById('kk-dock'),fabs:document.querySelectorAll('#kk-dock .kk-fab').length,theme:!!document.getElementById('theme-toggle'),notes:!!document.getElementById('notes-toggle'),player:!!document.getElementById('player'),langTabs:document.querySelectorAll('.lang-tabs button').length})");
  log('Aimee手册', '正文段落加载', !!(r && r.paras > 0), r && ('paras=' + r.paras));
  log('Aimee手册', '页码侧栏', !!(r && r.pages > 0), r && ('nodes=' + r.pages));
  log('Aimee手册', '功能Dock(搜索/书签/进度)', !!(r && r.dock && r.fabs >= 3), r && ('fabs=' + r.fabs));
  log('Aimee手册', '主题切换按钮', !!(r && r.theme));
  log('Aimee手册', '语音播放器', !!(r && r.player));
  log('Aimee手册', 'JS错误', consoleErrs.length === 0, consoleErrs.slice(0,2).join(';'));

  // 翻页
  const pageBefore = await ev("(document.getElementById('page-num')||{}).textContent");
  await ev("document.getElementById('next-page').click()"); await sleep(900);
  const pageAfter = await ev("(document.getElementById('page-num')||{}).textContent");
  log('Aimee手册', '下一页', pageBefore !== pageAfter, pageBefore + ' → ' + pageAfter);
  await ev("document.getElementById('prev-page').click()"); await sleep(900);
  const pageBack = await ev("(document.getElementById('page-num')||{}).textContent");
  log('Aimee手册', '上一页', pageBack === pageBefore, pageAfter + ' → ' + pageBack);

  // 主题切换
  const themeBefore = await ev("document.documentElement.dataset.theme||document.body.dataset.theme||(document.body.classList.contains('light')?'light':'dark')");
  await ev("document.getElementById('theme-toggle').click()"); await sleep(500);
  const themeAfter = await ev("document.documentElement.dataset.theme||document.body.dataset.theme||(document.body.classList.contains('light')?'light':'dark')");
  log('Aimee手册', '深/浅主题切换', themeBefore !== themeAfter, themeBefore + ' → ' + themeAfter);
  await ev("document.getElementById('theme-toggle').click()"); await sleep(400); // 切回

  // 全文搜索（点 dock 搜索按钮）
  let fabKeys = await ev("[].map.call(document.querySelectorAll('#kk-dock .kk-fab'),b=>({t:(b.textContent||'').trim(),title:b.title,cls:b.className}))");
  // 逐个尝试打开 panel 找到搜索
  let searchOpened = false;
  for (let i = 0; i < (fabKeys ? fabKeys.length : 0); i++) {
    await ev("document.querySelectorAll('#kk-dock .kk-fab')[" + i + "].click()"); await sleep(600);
    const hasInput = await ev("!!document.getElementById('kk-q')");
    if (hasInput) { searchOpened = true; break; }
  }
  log('搜索', '搜索面板打开', searchOpened, fabKeys && JSON.stringify(fabKeys.map(f=>f.t)).slice(0,120));
  if (searchOpened) {
    await ev("(function(){var i=document.getElementById('kk-q');i.value='慈悲';i.dispatchEvent(new Event('input',{bubbles:true}));})()");
    await sleep(400);
    await ev("(function(){var b=document.getElementById('kk-go');if(b)b.click();})()");
    await sleep(2500);
    const hits = await ev("document.querySelectorAll('#kk-panel .kk-item').length");
    log('搜索', '关键词"慈悲"有结果', hits > 0, 'hits=' + hits);
  }

  // 书签：打开书签 panel，看有无列表；再在段落上点书签按钮
  let bmOpened = false;
  for (let i = 0; i < (fabKeys ? fabKeys.length : 0); i++) {
    await ev("document.querySelectorAll('#kk-dock .kk-fab')[" + i + "].click()"); await sleep(500);
    const title = await ev("(document.getElementById('kk-panel-title')||{}).textContent||''");
    if (title.indexOf('書籤') >= 0 || title.indexOf('书签') >= 0) { bmOpened = true; break; }
  }
  log('书签', '书签面板打开', bmOpened);
  // 段落书签按钮注入
  const bmBtn = await ev("document.querySelectorAll('.para .kk-bm-btn').length");
  log('书签', '段落书签按钮注入', bmBtn > 0, 'buttons=' + bmBtn);
  if (bmBtn > 0) {
    await ev("(document.querySelector('.para .bm-btn,.para [data-bm],.para .kk-bm')||{}).click&&document.querySelector('.para .bm-btn,.para [data-bm],.para .kk-bm').click()");
    await sleep(500);
    const stored = await ev("localStorage.getItem('kk_enhance_bookmarks_v1')||''");
    log('书签', '点击后写入localStorage', stored.length > 0 && stored !== '{}', stored.slice(0,80));
  }

  // 学习进度
  let progOpened = false;
  for (let i = 0; i < (fabKeys ? fabKeys.length : 0); i++) {
    await ev("document.querySelectorAll('#kk-dock .kk-fab')[" + i + "].click()"); await sleep(500);
    const title = await ev("(document.getElementById('kk-panel-title')||{}).textContent||''");
    if (title.indexOf('進度') >= 0 || title.indexOf('进度') >= 0) { progOpened = true; break; }
  }
  log('进度', '学习进度面板打开', progOpened);
  const progStore = await ev("localStorage.getItem('kk_enhance_progress_v1')||''");
  log('进度', '进度已记录到localStorage', progStore.length > 0, progStore.slice(0,80));
  const readBar = await ev("!!document.getElementById('kk-readbar')||!!document.querySelector('.read-progress')||!!document.getElementById('read-bar')");
  log('进度', '阅读进度条元素', readBar);

  // 语音 src（切语言验证 audio src 变化）
  const audioBefore = await ev("(document.getElementById('au')||document.querySelector('audio')||{}).src||''");
  // 找 audio 元素
  const audioEls = await ev("document.querySelectorAll('audio').length");
  log('Aimee语音', 'audio元素存在', audioEls > 0, 'count=' + audioEls);

  // ============ 3. Vincent 手册页 ============
  await nav(BASE + '/vincent/index.html' + Q, 5000);
  r = await ev("({paras:document.querySelectorAll('.para').length,dock:!!document.getElementById('kk-dock'),fabs:document.querySelectorAll('#kk-dock .kk-fab').length,title:document.title})");
  log('Vincent手册', '正文加载', !!(r && r.paras > 0), r && ('paras=' + r.paras));
  log('Vincent手册', '功能Dock', !!(r && r.dock && r.fabs >= 3));
  log('Vincent手册', 'JS错误', consoleErrs.length === 0, consoleErrs.slice(0,2).join(';'));

  // ============ 4. 符号页 ============
  await nav(BASE + '/symbols.html' + Q, 4000);
  r = await ev("({title:document.title,imgs:document.querySelectorAll('img').length,bodyLen:(document.body.textContent||'').length})");
  log('符号页', '页面加载有内容', !!(r && r.bodyLen > 100), r && ('len=' + r.bodyLen + ' imgs=' + r.imgs));

  // ============ 5. 教材四语 ============
  await nav(BASE + '/book/index.html' + Q, 5000);
  const bookInitial = await ev("({langs:[].map.call(document.querySelectorAll('#langs button'),b=>b.dataset.l),body:(document.getElementById('body')||{}).textContent||'',au:(document.getElementById('au')||{}).src||''})");
  log('教材', '四语按钮', !!(bookInitial && bookInitial.langs && bookInitial.langs.length === 4));
  let bookOk = true, bookDetail = '';
  const bookChecks = { zho:'灵气', eng:'Chapter', vie:'Chương', yue:'靈氣' };
  for (const l of ['zho','eng','vie','yue']) {
    await ev("(function(){var b=document.querySelector('#langs button[data-l=" + l + "]');if(b)b.click();})()");
    await sleep(900);
    const cur = await ev("({on:(document.querySelector('#langs button.on')||{}).dataset&&document.querySelector('#langs button.on').dataset.l,body:(document.getElementById('body')||{}).textContent||'',au:(document.getElementById('au')||{}).src||''})");
    const textOk = cur.body.indexOf(bookChecks[l]) >= 0;
    const srcOk = cur.au.indexOf('/assets/tts/' + l + '/') >= 0;
    if (!(cur.on === l && textOk && srcOk)) { bookOk = false; bookDetail += l + '(on=' + cur.on + ',text=' + textOk + ',src=' + srcOk + ') '; }
  }
  log('教材', '四语正文+语音src切换', bookOk, bookDetail || '全部通过');
  log('教材', 'JS错误', consoleErrs.length === 0, consoleErrs.slice(0,2).join(';'));

  // ============ 6. 引导页 l1 ============
  for (const m of ['aimee','vincent']) {
    await nav(BASE + '/' + m + '/guided/l1.html' + Q, 4500);
    r = await ev("({audio:!!document.getElementById('au')||document.querySelectorAll('audio').length,bgm:document.body.innerHTML.indexOf('bgm_963')>=0||document.body.innerHTML.indexOf('BGM')>=0,bodyLen:(document.body.textContent||'').length,steps:document.querySelectorAll('.step,[data-step]').length})");
    log('引导页-' + m, '页面加载', !!(r && r.bodyLen > 50), r && ('len=' + r.bodyLen + ' steps=' + r.steps));
    log('引导页-' + m, '音频元素/BGM', !!(r && (r.audio || r.bgm)));
  }

  // ============ 7. 场景式 flow ============
  const flowExpect = { distance: { dots: 15, kw: '遠距' }, attunement: { dots: 17, kw: '點化' } };
  for (const f of ['distance','attunement']) {
    await nav(BASE + '/flow.html?s=' + f + '&sharecode=GYGKUIROG5', 4500);
    r = await ev("({title:(document.getElementById('flow-title')||{}).textContent,meta:(document.getElementById('flow-meta')||{}).textContent,dots:document.querySelectorAll('#flow-dots *').length,stepNo:(document.getElementById('flow-step-no')||{}).textContent,stepName:(document.getElementById('flow-step-name')||{}).textContent,play:(document.getElementById('flow-play')||{}).textContent,prev:!!document.getElementById('flow-prev'),next:!!document.getElementById('flow-next'),bgm:!!document.getElementById('flow-bgm-btn')})");
    const exp = flowExpect[f];
    const titleOk = r && r.title && r.title.indexOf(exp.kw) >= 0;
    const dotsOk = r && r.dots === exp.dots;
    log('Flow-' + f, '流程正确加载(' + exp.dots + '步/' + exp.kw + ')', !!(titleOk && dotsOk && r.stepName && r.stepName !== '—'), r && (r.title + ' | ' + r.meta + ' | dots=' + r.dots));
    log('Flow-' + f, '控制按钮齐全', !!(r && r.play && r.prev && r.next && r.bgm));
    // 点下一步
    const before = await ev("(document.getElementById('flow-step-no')||{}).textContent");
    await ev("document.getElementById('flow-next').click()"); await sleep(800);
    const after = await ev("(document.getElementById('flow-step-no')||{}).textContent");
    log('Flow-' + f, '下一步跳转', before !== after, before + ' → ' + after);
    // BGM 切换
    const bgmBefore = await ev("(document.getElementById('flow-bgm-btn')||{}).textContent");
    await ev("document.getElementById('flow-bgm-btn').click()"); await sleep(300);
    const bgmAfter = await ev("(document.getElementById('flow-bgm-btn')||{}).textContent");
    log('Flow-' + f, 'BGM开关', bgmBefore !== bgmAfter, bgmBefore + ' → ' + bgmAfter);
    // 重来
    await ev("document.getElementById('flow-restart').click()"); await sleep(500);
    const restarted = await ev("(document.getElementById('flow-step-no')||{}).textContent");
    log('Flow-' + f, '由头开始', restarted && restarted.indexOf('1') >= 0, restarted);
    log('Flow-' + f, 'JS错误', consoleErrs.length === 0, consoleErrs.slice(0,2).join(';'));
  }

  // ============ 8. 手机视图 ============
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await nav(BASE + '/' + Q, 4000);
  r = await ev("({w:innerWidth,cards:document.querySelectorAll('a.card').length,overflow:document.documentElement.scrollWidth>innerWidth+2,logo:!!document.querySelector('.logo-hero')})");
  log('手机视图', '首页390px宽正常', !!(r && r.w === 390 && r.cards >= 3), r && ('w=' + r.w + ' cards=' + r.cards));
  log('手机视图', '无横向溢出', !!(r && !r.overflow), r && ('overflow=' + r.overflow));
  await nav(BASE + '/aimee/index.html' + Q, 4500);
  r = await ev("({w:innerWidth,paras:document.querySelectorAll('.para').length,dock:!!document.getElementById('kk-dock'),overflow:document.documentElement.scrollWidth>innerWidth+2})");
  log('手机视图', '手册页390px正常', !!(r && r.paras > 0 && r.dock), r && ('paras=' + r.paras + ' dock=' + r.dock));
  log('手机视图', '手册无横向溢出', !!(r && !r.overflow), r && ('overflow=' + r.overflow));
  await send('Emulation.clearDeviceMetricsOverride');

  // ============ 汇总 ============
  const pass = results.filter(x => x.pass).length, fail = results.length - pass;
  console.log('\n===== 汇总：' + pass + '/' + results.length + ' PASS, ' + fail + ' FAIL =====');
  if (fail) { console.log('失败项：'); results.filter(x => !x.pass).forEach(x => console.log('  - ' + x.group + ' | ' + x.name + ' | ' + (x.detail || ''))); }
  ws.close(); process.exit(fail ? 2 : 0);
})().catch(e => { console.log('ERR', e.message, e.stack); process.exit(1); });
