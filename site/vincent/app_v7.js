/* Karuna Ki 教學系統 — 前端 app v6
   改動重點：
   1) 語音控制列常駐（唔再要播先見到）→ 一開頁就見到「播放本頁 / 暫停 / 停止」
   2) 封面、目錄等冇語音頁，會明確提示並可一按跳去有聲頁
   3) 播完本頁自動接下一頁（可關）
   4) 接駁離線語音下載
*/
(function () {
  'use strict';

  var LANGS = { yue: '粵語', zho: '普通話', eng: 'English', vie: 'Tiếng Việt' };
  var P = window.KARUNA_PLAYER;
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
  var jumping = false;
  var wakeLock = null;
  var wakeWanted = false;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var toastTimer = null;
  function toast(msg, ms) {
    var t = $('kk-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2600);
  }

  function wakeUI() {
    var b = $('p-wakelock');
    if (!b) return;
    b.classList.toggle('on', !!wakeLock);
    b.textContent = wakeLock ? '📱 屏幕常亮：開' : '📱 屏幕常亮';
    b.title = wakeLock ? '點一下熄返螢幕' : '打坐時保持螢幕唔熄';
  }

  function toggleWake() {
    if (wakeLock) {
      wakeWanted = false;
      try { wakeLock.release(); } catch (e) {}
      wakeLock = null; wakeUI();
      toast('已取消保持常亮');
      return;
    }
    if (!navigator.wakeLock) { toast('此瀏覽器唔支援保持屏幕常亮'); return; }
    wakeWanted = true;
    navigator.wakeLock.request('screen').then(function (l) {
      wakeLock = l;
      wakeUI();
      toast('屏幕會保持常亮，唔會自動熄');
    }).catch(function (e) {
      wakeWanted = false;
      toast('未能保持常亮：' + (e && e.message ? e.message : '請再撳一次'));
    });
  }

  function isIOS() {
    return /iP(hone|ad|od)/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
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
        b.textContent = '第 ' + page + ' 頁';
        if (page === curPage) b.className = 'active';
        b.addEventListener('click', function () { gotoPage(page); });
        box.appendChild(b);
      })(p);
    }
  }

  function renderPage() {
    var list = byPage[curPage] || [];
    var total = totalPages();
    $('page-num').textContent = '第 ' + curPage + ' / ' + (total || '?') + ' 頁';
    $('prev-page').disabled = curPage <= (minPage() || 1);
    $('next-page').disabled = !total || curPage >= total;
    var wrap = $('paras');
    wrap.innerHTML = '';
    if (!list.length) {
      wrap.textContent = loading ? '載入中…' : '（此頁無內容）';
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
        btn.className = 'play'; btn.textContent = '▶'; btn.title = '播這段';
        btn.setAttribute('aria-label', '播放這一段');
        btn.addEventListener('click', function () {
          P.playOne({ id: it.id, text: textOf(it), el: div, page: it.page });
        });
        div.appendChild(btn);
      }

      var plain = it.plain || {};
      if (mode !== 'plain') {
        var lbl = document.createElement('div');
        lbl.className = 'label';
        lbl.textContent = it.type === 'heading' ? '標題' : (it.type === 'toc' ? '目錄' : '原裝講解 · ' + LANGS[uiLang]);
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
        pl.className = 'label'; pl.textContent = '白話解釋 · 人人聽得明';
        var pt = document.createElement('div');
        pt.textContent = plain[uiLang];
        pd.appendChild(pl); pd.appendChild(pt);
        div.appendChild(pd);
      }
      wrap.appendChild(div);
    });
    $('p-hint').classList.toggle('hidden', spCount > 0);
    if (spCount === 0) {
      $('p-hint').textContent = '本頁係' + (curPage === 1 ? '封面' : '目錄／版權頁') + '，冇語音段落 — 按「下一頁 ▸」開始聽';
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
      if (page === curPage) $('paras').textContent = '載入失敗：' + e.message;
      if (cb) cb();
    });
  }

  function gotoPage(p) {
    ensurePage(p, function () {
      if (pages.indexOf(p) < 0) return;
      P.stop();
      curPage = p;
      try { localStorage.setItem('kk_page_' + MANUAL, String(p)); } catch (e) {}
      buildSidebar(); renderPage();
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

  function playCurrentPage() {
    var list = allParaItems(curPage);
    if (!list.length) {
      nextPageWithAudio(curPage, function (np) {
        if (!np) { toast('已經係最後一頁有語音嘅內容'); return; }
        toast('本頁冇語音，已跳去第 ' + np + ' 頁開始播');
        curPage = np;
        try { localStorage.setItem('kk_page_' + MANUAL, String(np)); } catch (e) {}
        buildSidebar(); renderPage();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(function () { P.playPage(allParaItems(np)); }, 320);
      });
      return;
    }
    P.playPage(list);
  }

  function updateSpeaking() {
    var s = P.getState();
    var playBtn = $('p-play');
    if (playBtn) {
      playBtn.textContent = s.playing ? (s.paused ? '▶ 繼續' : '⏸ 暫停') : '▶ 播放本頁';
      playBtn.classList.toggle('is-playing', s.playing && !s.paused);
    }
    var cur = null;
    if (s.index >= 0 && s.queue[s.index]) {
      var id = s.queue[s.index].id;
      cur = (byPage[curPage] || []).filter(function (x) { return x.id === id; })[0];
    }
    var nowEl = $('p-now');
    if (nowEl) {
      nowEl.textContent = cur
        ? (textOf(cur).slice(0, 68) + (textOf(cur).length > 68 ? '…' : ''))
        : '未播放 — 按「播放本頁」由第一段開始；每段左上角 ▶ 可單獨播';
    }
    var meta = $('p-meta');
    if (meta) {
      meta.textContent = s.total
        ? ('第 ' + (s.index + 1) + ' / ' + s.total + ' 段 · ' + LANGS[s.lang] + ' · ' + (s.mode === 'plain' ? '白話' : '原裝'))
        : (LANGS[uiLang] + ' · ' + (mode === 'plain' ? '白話' : '原裝'));
    }
    var prog = $('p-prog');
    if (prog) prog.style.width = (s.total ? Math.round((s.index + 1) / s.total * 100) : 0) + '%';

    var mini = $('mini');
    if (mini) {
      var show = s.playing || s.paused;
      mini.classList.toggle('hidden', !show);
      document.body.classList.toggle('has-mini', show);
      if (show) {
        $('m-now').textContent = cur ? (textOf(cur).slice(0, 46) + (textOf(cur).length > 46 ? '…' : '')) : '—';
        $('m-prog').style.width = (s.total ? Math.round((s.index + 1) / s.total * 100) : 0) + '%';
        $('m-play').textContent = s.paused ? '▶' : '⏸';
        $('m-play').title = s.paused ? '繼續' : '暫停';
      }
    }
    document.querySelectorAll('.para.speaking').forEach(function (e) { e.classList.remove('speaking'); });
    if (cur && s.playing) {
      var el = document.querySelector('.para[data-id="' + cur.id + '"]');
      if (el) el.classList.add('speaking');
    }
    document.querySelectorAll('.lang-tabs button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.lang === uiLang);
    });
    document.querySelectorAll('.seg button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
  }

  function bind() {
    document.querySelectorAll('.lang-tabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        uiLang = b.dataset.lang; P.setLang(uiLang);
        try { localStorage.setItem('kk_lang', uiLang); } catch (e) {}
        renderPage();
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
    var wl = $('p-wakelock');
    if (wl) wl.addEventListener('click', toggleWake);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && wakeWanted && !wakeLock && navigator.wakeLock) {
        navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; wakeUI(); }).catch(function () {});
      }
    });
    $('p-speed').addEventListener('change', function () {
      P.setSpeed(parseFloat(this.value) || 1);
    });
    $('p-autonext').addEventListener('change', function () {
      autoNext = this.checked;
      try { localStorage.setItem('kk_autonext', autoNext ? '1' : '0'); } catch (e) {}
    });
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
  }

  function init() {
    try { var t = localStorage.getItem('kk_theme'); if (t) document.documentElement.setAttribute('data-theme', t); } catch (e) {}
    try {
      var sl = localStorage.getItem('kk_lang'); if (sl && LANGS[sl]) uiLang = sl;
      autoNext = localStorage.getItem('kk_autonext') !== '0';
    } catch (e) {}
    var m = new RegExp('[?&]sharecode=([^&#]+)').exec(location.search);
    SHARE = m ? m[1] : '';
    Q = SHARE ? ('?sharecode=' + encodeURIComponent(SHARE)) : '';
    window.KK_SHARECODE = SHARE;

    P.onStateChange(updateSpeaking);
    P.onEnd(function () {
      if (!autoNext) { toast('本頁已播完'); return; }
      nextPageWithAudio(curPage, function (np) {
        if (!np) { toast('全書已播完，功德圓滿 🙏'); return; }
        curPage = np;
        try { localStorage.setItem('kk_page_' + MANUAL, String(np)); } catch (e) {}
        buildSidebar(); renderPage();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(function () { P.playPage(allParaItems(np)); }, 320);
      });
    });
    P.setSpeed(1);
    P.setLang(uiLang);
    bind();
    wakeUI();
    // iPhone 鎖屏會暫停網頁音頻 → 提示用「保持屏幕常亮」或改用原生 App
    try {
      var standalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
      if (isIOS() && !standalone) {
        var ih = $('ios-hint');
        if (ih) ih.classList.remove('hidden');
      }
    } catch (e) {}
    $('p-autonext').checked = autoNext;
    document.querySelectorAll('.lang-tabs button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.lang === uiLang);
    });

    fetch('manifest.json' + Q).then(function (r) { return r.json(); }).then(function (man) {
      manifest = man;
      var saved = 1;
      try { saved = parseInt(localStorage.getItem('kk_page_' + MANUAL) || '1', 10) || 1; } catch (e) {}
      // 支援 ?page=N 直達指定頁（符號圖鑑連入手冊用）
      var pm = /[?&]page=(\d+)/.exec(location.search);
      if (pm) saved = parseInt(pm[1], 10) || saved;
      var c = chunkFor(saved);
      curPage = c ? saved : (manifest.chunks[0] ? manifest.chunks[0].from : 1);
      ensurePage(curPage, function () {
        buildSidebar();
        renderPage();
        if (window.KKOffline) window.KKOffline.ready();
        if (window.KKReady) window.KKReady();
      });
    }).catch(function (e) {
      $('paras').textContent = '載入失敗：' + e.message;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
