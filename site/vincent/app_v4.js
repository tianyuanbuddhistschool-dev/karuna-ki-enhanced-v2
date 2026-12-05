/* Karuna Ki 教學系統 — 前端 app v2 (lazy chunk)
   內容按頁拆成細 chunk（data/pXXX-XXX.json），按需 fetch，避免大檔 timeout。
*/
window.onerror=function(m,s2,l,c){document.title="ERR:/+m+/ @line"+l+":"+c;};
(function () {

  'use strict';

  var LANGS = { yue: '粵語', zho: '普通話', eng: 'English', vie: 'Tiếng Việt' };
  var P = window.KARUNA_PLAYER;
  var MANUAL = window.MANUAL_ID || 'aimee';
  var SHARE = '';
  var Q = '';
  var manifest = null;
  var chunks = {};       // filename -> {items}
  var items = [];
  var byPage = {};
  var pages = [];
  var curPage = 1;
  var uiLang = 'yue';
  var mode = 'both';     // both | orig | plain
  var loading = false;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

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
    list.forEach(function (it) {
      var div = document.createElement('div');
      div.className = 'para' + (it.type === 'header' ? ' header-block' : '') +
        (it.type === 'heading' ? ' heading-block' : '') + (it.type === 'toc' ? ' toc-block' : '');
      div.dataset.id = it.id;

      if (speakable(it)) {
        var btn = document.createElement('button');
        btn.className = 'play'; btn.textContent = '▶'; btn.title = '播這段';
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
      chunks[c.file] = d;
      chunks[c.file].items = d.items || [];
      rebuildIndex();
      loading = false;
      if (cb) cb();
    }).catch(function (e) {
      loading = false;
      $('paras').textContent = '載入失敗：' + e.message;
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

  function allParaItems() {
    return (byPage[curPage] || []).filter(speakable).map(function (it) {
      var el = document.querySelector('.para[data-id="' + it.id + '"]');
      return { id: it.id, text: textOf(it), el: el, page: it.page };
    });
  }

  function updateSpeaking() {
    var s = P.getState();
    var bar = $('player');
    if (!bar) return;
    if (s.playing || s.index >= 0) bar.classList.remove('hidden'); else bar.classList.add('hidden');
    $('p-play').textContent = s.paused ? '▶' : (s.playing ? '⏸' : '▶');
    var cur = null;
    if (s.index >= 0 && s.queue[s.index]) {
      var id = s.queue[s.index].id;
      cur = (byPage[curPage] || []).filter(function (x) { return x.id === id; })[0];
    }
    $('p-now').textContent = cur ? (textOf(cur).slice(0, 70) + (textOf(cur).length > 70 ? '…' : '')) : '未播放';
    $('p-meta').textContent = (s.index + 1) + ' / ' + s.total + ' · ' + LANGS[s.lang] + ' · ' + (s.mode === 'plain' ? '白話' : '原裝');
    $('p-prog').style.width = (s.total ? Math.round((s.index + 1) / s.total * 100) : 0) + '%';
    document.querySelectorAll('.para.speaking').forEach(function (e) { e.classList.remove('speaking'); });
    if (cur && s.playing) {
      var el = document.querySelector('.para[data-id="' + cur.id + '"]');
      if (el) el.classList.add('speaking');
    }
    document.querySelectorAll('.lang-tabs button').forEach(function (b) { b.classList.toggle('active', b.dataset.lang === uiLang); });
    document.querySelectorAll('.seg button').forEach(function (b) { b.classList.toggle('active', b.dataset.mode === mode); });
  }

  function bind() {
    document.querySelectorAll('.lang-tabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        uiLang = b.dataset.lang; P.setLang(uiLang); renderPage();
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
    $('play-page').addEventListener('click', function () { P.playPage(allParaItems()); });
    $('p-play').addEventListener('click', function () { P.toggle(); });
    $('p-stop').addEventListener('click', function () { P.stop(); });
    $('p-prev').addEventListener('click', function () { P.prev(); });
    $('p-next').addEventListener('click', function () { P.next(); });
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
      if (e.code === 'Space') { e.preventDefault(); P.toggle(); }
      else if (e.code === 'Escape') P.stop();
      else if (e.code === 'ArrowLeft') P.prev();
      else if (e.code === 'ArrowRight') P.next();
    });
  }

  function diag(s){document.title='DIAG:'+s;}
  function init() {
    diag('start');
    try { var t = localStorage.getItem('kk_theme'); if (t) document.documentElement.setAttribute('data-theme', t); } catch (e) {}
    var m = new RegExp('[?&]sharecode=([^&#]+)').exec(location.search);
    SHARE = m ? m[1] : '';
    Q = SHARE ? ('?sharecode=' + encodeURIComponent(SHARE)) : '';
    window.KK_SHARECODE = SHARE;
    P.onStateChange(updateSpeaking);
    P.setLang('yue');
    diag('before-bind');
    try { bind(); } catch(e) { diag('bind-ERR:'+e.message); return; }
    diag('bind-ok');

    Promise.all([
      fetch('manifest.json' + Q).then(function (r) { return r.json(); }),
      fetch('tts-index.json' + Q).then(function (r) { return r.json(); }).catch(function () { return { map: {} }; })
    ]).then(function (res) {
      manifest = res[0];
      window.TTS_INDEX = res[1];
      var saved = 1;
      try { saved = parseInt(localStorage.getItem('kk_page_' + MANUAL) || '1', 10) || 1; } catch (e) {}
      var c = chunkFor(saved);
      curPage = c ? saved : (manifest.chunks[0] ? manifest.chunks[0].from : 1);
      diag('before-ensure p='+curPage);
      ensurePage(curPage, function () { diag('done'); buildSidebar(); renderPage(); });
    }).catch(function (e) {
      diag('fetch-ERR:'+e.message);
      $('paras').textContent = '載入失敗：' + e.message;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
