/* Karuna Ki 教學系統 — 前端 app v8（全頁面四語 + 手機播放修正）
   v7 基礎：語音控制列常駐、封面頁自動跳有聲頁、播完自動接頁、離線語音。
   v8 新增：
   1) 全頁面四語（粵／普／英／越）：所有按鈕、標籤、說明、提示、離線面板即時跟住語言鍵切換
   2) 播放受阻時顯示「▶ 繼續播放」救援掣（iOS 鎖屏／長時間背景後）
*/
(function () {
  'use strict';

  var LANGS = { yue: '粵語', zho: '普通話', eng: 'English', vie: 'Tiếng Việt' };
  var P = window.KARUNA_PLAYER;
  var I = window.KK_I18N;
  var MANUAL = window.MANUAL_ID || 'aimee';
  var SHARE = '';
  var Q = '';
  var manifest = null;
  var chunks = {};
  var items = [];
  var byPage = {};
  var pages = [];
  var curPage = 1;
  var uiLang = 'yue';
  var mode = 'both';
  var loading = false;
  var autoNext = true;
  var wakeLock = null;
  var wakeWanted = false;
  var timeline = null;          // 每頁時間軸：{ pages: { "5": { orig:{dur,segs}, plain:{...} } } }
  var timelineLang = '';

  function t(k, v) { return I ? I.t(k, v) : k; }

  function $(id) { return document.getElementById(id); }

  var toastTimer = null;
  function toast(msg, ms) {
    var el = $('kk-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 2600);
  }

  function chunkFor(page) {
    if (!manifest) return null;
    return manifest.chunks.filter(function (c) { return page >= c.from && page <= c.to; })[0] || null;
  }
  function textOf(it) { return (it[uiLang] || it.eng || it.src || '').trim(); }
  function speakable(it) {
    return it.type !== 'header' && it.type !== 'toc' && !/\.{4,}/.test(it.eng || '') &&
      !/all rights reserved|AimeePhlegar\.com|©\s*\d{4}/i.test(it.eng || '');
  }

  function rebuildIndex() {
    items = [];
    byPage = {};
    Object.keys(chunks).forEach(function (k) {
      (chunks[k].items || []).forEach(function (it) { items.push(it); });
    });
    items.sort(function (a, b) { return a.page - b.page || a.id.localeCompare(b.id); });
    items.forEach(function (it) {
      if (!byPage[it.page]) byPage[it.page] = [];
      byPage[it.page].push(it);
    });
    pages = Object.keys(byPage).map(Number).sort(function (a, b) { return a - b; });
  }

  function totalPages() {
    if (!manifest || !manifest.chunks || !manifest.chunks.length) return pages.length;
    return manifest.chunks[manifest.chunks.length - 1].to;
  }
  function minPage() {
    if (!manifest || !manifest.chunks || !manifest.chunks.length) return pages[0];
    return manifest.chunks[0].from;
  }

  function buildSidebar() {
    var box = $('page-list');
    if (!box) return;
    box.innerHTML = '';
    var start = minPage() || 1, end = totalPages() || 1;
    for (var p = start; p <= end; p++) {
      (function (page) {
        var b = document.createElement('button');
        b.textContent = t('nav.page', { n: page });
        if (page === curPage) b.className = 'active';
        b.addEventListener('click', function () { gotoPage(page); });
        box.appendChild(b);
      })(p);
    }
  }

  function updateStatic() {
    var total = totalPages();
    var bs = $('brand-sub');
    if (bs) bs.textContent = t('nav.brandSub', { n: total || '' });
    var wl = $('p-wakelock');
    if (wl && !wakeLock) wl.textContent = t('audio.wake');
    var dl = $('p-dl');
    if (dl) dl.textContent = t('audio.dl');
    var stop = $('p-stop');
    if (stop) stop.textContent = t('audio.stop');
    var pl = $('p-play');
    if (pl) {
      var s = P.getState();
      pl.textContent = s.playing ? (s.paused ? t('audio.resume') : t('audio.pause')) : t('audio.play');
    }
    var an = $('p-autonext');
    if (an) an.checked = autoNext;
    var mplay = $('m-play');
    if (mplay) mplay.title = t('audio.pause');
  }

  function renderPage() {
    var list = byPage[curPage] || [];
    var total = totalPages();
    $('page-num').textContent = t('nav.pageOf', { n: curPage, t: total || '?' });
    $('prev-page').disabled = curPage <= (minPage() || 1);
    $('next-page').disabled = !total || curPage >= total;
    var wrap = $('paras');
    wrap.innerHTML = '';
    if (!list.length) {
      wrap.textContent = loading ? t('page.loading') : t('page.empty');
      return;
    }
    var spCount = list.filter(speakable).length;
    list.forEach(function (it) {
      var div = document.createElement('div');
      div.className = 'para' + (it.type === 'header' ? ' header-block' : '') +
        (it.type === 'heading' ? ' heading-block' : '') + (it.type === 'toc' ? ' toc-block' : '');
      div.dataset.id = it.id;

      if (speakable(it)) {
        var btn = document.createElement('button');
        btn.className = 'play';
        btn.textContent = '▶';
        btn.title = t('audio.play');
        btn.setAttribute('aria-label', t('audio.play'));
        btn.addEventListener('click', function () { playFromItem(it); });
        div.appendChild(btn);
      }

      var plain = it.plain || {};
      if (mode !== 'plain') {
        var lbl = document.createElement('div');
        lbl.className = 'label';
        lbl.textContent = it.type === 'heading' ? t('page.labelHead')
          : (it.type === 'toc' ? t('page.labelToc') : t('page.labelOrig', { lang: LANGS[uiLang] }));
        div.appendChild(lbl);
        var txt = document.createElement('div');
        txt.className = 'text' + (uiLang === 'eng' ? ' en' : '');
        txt.textContent = textOf(it);
        div.appendChild(txt);
      }
      if (mode !== 'orig' && it.type === 'body' && plain[uiLang]) {
        var pd = document.createElement('div');
        pd.className = 'plain';
        var pl = document.createElement('div');
        pl.className = 'label'; pl.textContent = t('page.labelPlain');
        var pt = document.createElement('div');
        pt.textContent = plain[uiLang];
        pd.appendChild(pl); pd.appendChild(pt);
        div.appendChild(pd);
      }
      wrap.appendChild(div);
    });
    var hint = $('p-hint');
    if (hint) {
      if (spCount > 0) {
        hint.classList.add('hidden');
      } else {
        hint.classList.remove('hidden');
        hint.textContent = curPage <= 2 ? t('audio.hintCover') : t('audio.hintToc');
      }
    }
    updateSpeaking();
  }

  function ensurePage(page, cb) {
    var c = chunkFor(page);
    if (!c) { if (cb) cb(); return; }
    if (chunks[c.file]) { if (cb) cb(); return; }
    loading = true;
    fetch(c.file + Q).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      d.items = d.items || [];
      chunks[c.file] = d;
      rebuildIndex();
      loading = false;
      if (cb) cb();
    }).catch(function (e) {
      loading = false;
      if (page === curPage) $('paras').textContent = t('page.fail', { msg: e.message });
      if (cb) cb();
    });
  }

  function gotoPage(p) {
    ensurePage(p, function () {
      if (pages.indexOf(p) < 0) return;
      P.stop();
      curPage = p;
      try { localStorage.setItem('kk_page_' + MANUAL, String(p)); } catch (e) {}
      buildSidebar(); renderPage(); updateStatic();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  function allParaItems(page) {
    return (byPage[page] || []).filter(speakable).map(function (it) {
      var el = document.querySelector('.para[data-id="' + it.id + '"]');
      return { id: it.id, text: textOf(it), el: el, page: it.page };
    });
  }

  function nextPageWithAudio(from, cb) {
    var p = from + 1, max = totalPages() || from;
    (function step() {
      if (p > max) { cb(0); return; }
      var cand = p++;
      ensurePage(cand, function () {
        if ((byPage[cand] || []).some(speakable)) cb(cand);
        else step();
      });
    })();
  }

  /* ---------- 整頁播放：一頁一個 MP3 ---------- */
  function manualKey() { return MANUAL === 'vincent' ? 'vincent' : 'aimee'; }

  function playPageAudio(page, seek) {
    P.playPageFile(page, { label: 'P' + page, seek: seek || 0 });
  }

  function loadTimeline(lang, cb) {
    if (timeline && timelineLang === lang) { if (cb) cb(); return; }
    fetch('data/timeline_' + manualKey() + '_' + lang + '.json' + Q).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      timeline = d; timelineLang = lang;
      if (cb) cb();
    }).catch(function () {
      timeline = null; timelineLang = lang;
      if (cb) cb();
    });
  }

  // 某一段落喺整頁檔案內嘅開始秒數（用自然段時間軸）
  function segStartFor(id) {
    if (!timeline || !timeline.pages) return 0;
    var e = timeline.pages[String(curPage)];
    if (!e) return 0;
    var blk = e[mode === 'plain' ? 'plain' : 'orig'] || e.orig;
    if (!blk || !blk.segs) return 0;
    for (var i = 0; i < blk.segs.length; i++) {
      if (blk.segs[i].ids && blk.segs[i].ids.indexOf(id) >= 0) return blk.segs[i].start || 0;
    }
    return 0;
  }

  function playFromItem(it) {
    var st = P.getState();
    var at = segStartFor(it.id);
    // 已經喺同一頁播緊 → 就地跳去嗰段，唔使重新載入
    if (st.playing && !st.paused && st.id === 'pg' + curPage && at > 0 && P.seekTo) {
      P.seekTo(at);
      return;
    }
    playPageAudio(curPage, at);
  }

  function playCurrentPage() {
    // 離線 + 呢個語言未下載 → 講清楚，唔好靜靜雞冇聲
    if (navigator.onLine === false && window.KKOffline && window.KKOffline.langReady &&
        !window.KKOffline.langReady(MANUAL, uiLang)) {
      toast(t('audio.langMissing', { lang: LANGS[uiLang] }), 7000);
      return;
    }
    var list = allParaItems(curPage);
    if (!list.length) {
      nextPageWithAudio(curPage, function (np) {
        if (!np) { toast(t('toast.last')); return; }
        toast(t('toast.jump', { n: np }));
        curPage = np;
        try { localStorage.setItem('kk_page_' + MANUAL, String(np)); } catch (e) {}
        buildSidebar(); renderPage(); updateStatic();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(function () { playPageAudio(np); }, 320);
      });
      return;
    }
    playPageAudio(curPage);
  }

  function segAtTime(sec) {
    if (!timeline || !timeline.pages) return null;
    var e = timeline.pages[String(curPage)];
    if (!e) return null;
    var blk = e[mode === 'plain' ? 'plain' : 'orig'] || e.orig;
    if (!blk || !blk.segs) return null;
    for (var i = 0; i < blk.segs.length; i++) {
      if (sec >= blk.segs[i].start && sec < blk.segs[i].end) return blk.segs[i];
    }
    return null;
  }

  function textAtTime(sec) {
    var g = segAtTime(sec);
    if (!g) return '';
    var id = (g.ids || [])[0];
    if (!id) return '';
    var it = (byPage[curPage] || []).filter(function (x) { return x.id === id; })[0];
    return it ? textOf(it) : '';
  }

  var lastHi = null;
  function highlightAt(sec) {
    var g = segAtTime(sec);
    var key = (g && g.ids && g.ids[0]) ? g.ids[0] : null;
    if (key === lastHi) return;
    lastHi = key;
    Array.prototype.forEach.call(document.querySelectorAll('.para.speaking'), function (e) {
      e.classList.remove('speaking');
    });
    if (key) {
      var el = document.querySelector('.para[data-id="' + key + '"]');
      if (el) el.classList.add('speaking');
    }
  }

  function mmss(x) {
    if (!x || !isFinite(x)) return '0:00';
    var m = Math.floor(x / 60), s = Math.floor(x % 60);
    return m + ':' + (s < 10 ? '0' + s : s);
  }

  function updateSpeaking() {
    var s = P.getState();
    var isPage = s.id && s.id.indexOf('pg') === 0;
    var playBtn = $('p-play');
    if (playBtn) {
      playBtn.textContent = s.playing ? (s.paused ? t('audio.resume') : t('audio.pause')) : t('audio.play');
      playBtn.classList.toggle('is-playing', s.playing && !s.paused);
    }
    var cur = null;
    if (s.index >= 0 && s.queue[s.index]) {
      var id = s.queue[s.index].id;
      cur = (byPage[curPage] || []).filter(function (x) { return x.id === id; })[0];
    }
    var nowText = '';
    if (isPage) {
      nowText = textAtTime(s.time) || t('audio.pagePlaying', { n: curPage });
      if (s.playing && !s.paused) highlightAt(s.time);
    }
    else if (cur) nowText = textOf(cur);

    var nowEl = $('p-now');
    if (nowEl) {
      nowEl.textContent = nowText
        ? (nowText.slice(0, 68) + (nowText.length > 68 ? '…' : ''))
        : t('audio.idle');
    }
    var meta = $('p-meta');
    if (meta) {
      if (isPage) {
        meta.textContent = t('audio.metaPage', {
          n: curPage, total: pages.length || '',
          lang: LANGS[s.lang],
          mode: s.mode === 'plain' ? t('audio.modePlain') : t('audio.modeOrig'),
          pos: mmss(s.time), dur: mmss(s.duration)
        });
      } else {
        meta.textContent = s.total
          ? t('audio.meta', {
              n: s.index + 1, t: s.total, lang: LANGS[s.lang],
              mode: s.mode === 'plain' ? t('audio.modePlain') : t('audio.modeOrig')
            })
          : (LANGS[uiLang] + ' · ' + (mode === 'plain' ? t('audio.modePlain') : t('audio.modeOrig')));
      }
    }
    var pct = isPage
      ? (s.duration ? Math.min(100, Math.round(s.time / s.duration * 100)) : 0)
      : (s.total ? Math.round((s.index + 1) / s.total * 100) : 0);
    var prog = $('p-prog');
    if (prog) prog.style.width = pct + '%';

    var mini = $('mini');
    if (mini) {
      var show = s.playing || s.paused;
      mini.classList.toggle('hidden', !show);
      document.body.classList.toggle('has-mini', show);
      if (show) {
        $('m-now').textContent = nowText
          ? (nowText.slice(0, 46) + (nowText.length > 46 ? '…' : '')) : '—';
        $('m-prog').style.width = pct + '%';
        $('m-play').textContent = s.paused ? '▶' : '⏸';
        $('m-play').title = s.paused ? t('audio.resume') : t('audio.pause');
      }
    }

    if (!isPage) {
      document.querySelectorAll('.para.speaking').forEach(function (e) { e.classList.remove('speaking'); });
      if (cur && s.playing) {
        var el = document.querySelector('.para[data-id="' + cur.id + '"]');
        if (el) el.classList.add('speaking');
      }
    }
    document.querySelectorAll('.lang-tabs button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.lang === uiLang);
    });
    document.querySelectorAll('.seg button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
  }

  function wakeUI() {
    var b = $('p-wakelock');
    if (!b) return;
    b.classList.toggle('on', !!wakeLock);
    b.textContent = wakeLock ? t('audio.wakeOn') : t('audio.wake');
    b.title = wakeLock ? t('audio.wakeTip') : t('audio.wakeTip');
  }

  function toggleWake() {
    if (wakeLock) {
      wakeWanted = false;
      try { wakeLock.release(); } catch (e) {}
      wakeLock = null; wakeUI();
      toast(t('toast.wakeOff'));
      return;
    }
    if (!navigator.wakeLock) { toast(t('toast.wakeFail', { err: 'not supported' })); return; }
    wakeWanted = true;
    navigator.wakeLock.request('screen').then(function (l) {
      wakeLock = l; wakeUI();
      toast(t('toast.wakeOn'));
    }).catch(function (e) {
      wakeWanted = false;
      toast(t('toast.wakeFail', { err: e && e.message ? e.message : '' }));
    });
  }

  function bind() {
    document.querySelectorAll('.lang-tabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        uiLang = b.dataset.lang;
        if (I) I.apply(uiLang);
        P.setLang(uiLang);
        loadTimeline(uiLang);
        buildSidebar(); renderPage(); updateStatic();
      });
    });
    document.querySelectorAll('.seg button').forEach(function (b) {
      b.addEventListener('click', function () {
        mode = b.dataset.mode;
        P.setMode(mode === 'plain' ? 'plain' : 'orig');
        renderPage(); updateSpeaking();
      });
    });
    $('prev-page').addEventListener('click', function () { gotoPage(curPage - 1); });
    $('next-page').addEventListener('click', function () { gotoPage(curPage + 1); });
    $('p-play').addEventListener('click', function () {
      if (P.getState().playing) P.toggle();
      else playCurrentPage();
    });
    $('p-stop').addEventListener('click', function () { P.stop(); });
    $('p-prev').addEventListener('click', function () { P.prev(); });
    $('p-next').addEventListener('click', function () { P.next(); });
    $('m-play').addEventListener('click', function () {
      if (P.getState().playing) P.toggle();
      else playCurrentPage();
    });
    $('m-stop').addEventListener('click', function () { P.stop(); });
    $('m-prev').addEventListener('click', function () { P.prev(); });
    $('p-speed').addEventListener('change', function () { P.setSpeed(parseFloat(this.value) || 1); });
    $('p-autonext').addEventListener('change', function () {
      autoNext = this.checked;
      try { localStorage.setItem('kk_autonext', autoNext ? '1' : '0'); } catch (e) {}
    });
    var wl = $('p-wakelock');
    if (wl) wl.addEventListener('click', toggleWake);
    var dlBtn = $('p-dl');
    if (dlBtn) dlBtn.addEventListener('click', function () {
      if (window.KKOffline) window.KKOffline.open();
    });
    $('theme-toggle').addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') || 'dark';
      var next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('kk_theme', next); } catch (e) {}
    });
    $('notes-toggle').addEventListener('click', function () {
      var n = $('notes'); n.classList.toggle('hidden');
      $('main-layout').classList.toggle('hidden', !n.classList.contains('hidden'));
    });
    document.addEventListener('keydown', function (e) {
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); $('p-play').click(); }
      else if (e.code === 'Escape') P.stop();
      else if (e.code === 'ArrowLeft') P.prev();
      else if (e.code === 'ArrowRight') P.next();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && wakeWanted && !wakeLock && navigator.wakeLock) {
        navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; wakeUI(); }).catch(function () {});
      }
    });
  }

  function init() {
    try { var th = localStorage.getItem('kk_theme'); if (th) document.documentElement.setAttribute('data-theme', th); } catch (e) {}
    try {
      var sl = localStorage.getItem('kk_lang');
      if (sl && LANGS[sl]) uiLang = sl;
      autoNext = localStorage.getItem('kk_autonext') !== '0';
    } catch (e) {}
    // sharecode 取得順序：網址 → 本機記憶 → 系統預設（保證任何入口都攞到權限）
    var m = new RegExp('[?&]sharecode=([^&#]+)').exec(location.search);
    SHARE = m ? m[1] : '';
    if (!SHARE) { try { SHARE = localStorage.getItem('kk_sc') || ''; } catch (e) {} }
    if (!SHARE) SHARE = 'GYGKUIROG5';
    try { localStorage.setItem('kk_sc', SHARE); } catch (e) {}
    Q = SHARE ? ('?sharecode=' + encodeURIComponent(SHARE)) : '';
    window.KK_SHARECODE = SHARE;

    if (I) I.apply(uiLang);
    P.onStateChange(updateSpeaking);
    P.onEnd(function () {
      if (!autoNext) { toast(t('toast.done')); return; }
      nextPageWithAudio(curPage, function (np) {
        if (!np) { toast(t('toast.all')); return; }
        curPage = np;
        try { localStorage.setItem('kk_page_' + MANUAL, String(np)); } catch (e) {}
        buildSidebar(); renderPage(); updateStatic();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(function () { playPageAudio(np); }, 320);
      });
    });
    P.onError(function () {
      toast(t('audio.missingStop'), 6500);
      updateSpeaking();
    });
    // 整頁檔冇／壞 → 即時用逐段檔接手，唔會冇聲
    P.onPageFail(function (page) {
      var list = allParaItems(page || curPage);
      if (list.length) { P.playPage(list); }
      else { toast(t('audio.missingStop'), 6000); }
    });
    P.setSpeed(1);
    P.setLang(uiLang);
    loadTimeline(uiLang);
    bind();
    updateStatic();
    wakeUI();

    fetch('manifest.json' + Q).then(function (r) { return r.json(); }).then(function (man) {
      manifest = man;
      var saved = 1;
      try { saved = parseInt(localStorage.getItem('kk_page_' + MANUAL) || '1', 10) || 1; } catch (e) {}
      var pm = /[?&]page=(\d+)/.exec(location.search);
      if (pm) saved = parseInt(pm[1], 10) || saved;
      var c = chunkFor(saved);
      curPage = c ? saved : (manifest.chunks[0] ? manifest.chunks[0].from : 1);
      ensurePage(curPage, function () {
        buildSidebar(); renderPage(); updateStatic();
        if (window.KKOffline) window.KKOffline.ready();
        if (window.KKReady) window.KKReady();
      });
    }).catch(function (e) {
      $('paras').textContent = t('page.fail', { msg: e.message });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
