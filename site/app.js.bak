/* Karuna Ki 教學系統 — 前端 app v1
   讀 content_<manual>.json（內嵌為 window.CONTENT）+ 共用 player.js
*/
(function () {
  'use strict';

  var C = window.CONTENT || { items: [] };
  var MANUAL = C.manual || 'aimee';
  var LANGS = { yue: '粵語', zho: '普通話', eng: 'English', vie: 'Tiếng Việt' };
  var P = window.KARUNA_PLAYER;
  var items = C.items || [];
  var byPage = {};
  var pages = [];
  var curPage = 1;
  var uiLang = 'yue';
  var mode = 'both';   // both | orig | plain

  // 分頁
  items.forEach(function (it) {
    if (!byPage[it.page]) byPage[it.page] = [];
    byPage[it.page].push(it);
  });
  pages = Object.keys(byPage).map(Number).sort(function (a, b) { return a - b; });

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function buildSidebar() {
    var box = $('page-list');
    if (!box) return;
    box.innerHTML = '';
    pages.forEach(function (p) {
      var b = document.createElement('button');
      b.textContent = '第 ' + p + ' 頁';
      b.dataset.page = p;
      if (p === curPage) b.className = 'active';
      b.addEventListener('click', function () { gotoPage(p); });
      box.appendChild(b);
    });
  }

  function renderPage() {
    var list = byPage[curPage] || [];
    $('page-num').textContent = '第 ' + curPage + ' / ' + pages.length + ' 頁';
    $('prev-page').disabled = curPage <= pages[0];
    $('next-page').disabled = curPage >= pages[pages.length - 1];
    var wrap = $('paras');
    wrap.innerHTML = '';

    list.forEach(function (it) {
      var div = document.createElement('div');
      div.className = 'para' + (it.type === 'header' ? ' header-block' : '') +
        (it.type === 'heading' ? ' heading-block' : '') + (it.type === 'toc' ? ' toc-block' : '');
      div.dataset.id = it.id;

      var speakable = it.type !== 'header' && it.type !== 'toc' && !/\.{4,}/.test(it.eng || '') &&
        !/all rights reserved|AimeePhlegar\.com|©\s*\d{4}/i.test(it.eng || '');
      if (speakable) {
        var btn = document.createElement('button');
        btn.className = 'play'; btn.textContent = '▶';
        btn.title = '播這段';
        btn.addEventListener('click', function () {
          P.playOne({ id: it.id, text: textOf(it), el: div, page: it.page });
        });
        div.appendChild(btn);
      }

      var plain = it.plain || {};
      var lbl = document.createElement('div');
      lbl.className = 'label';

      // 只看白話：唔顯示原裝；其他情況照顯示原裝
      if (mode !== 'plain') {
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

  function textOf(it) { return (it[uiLang] || it.eng || it.src || '').trim(); }

  function gotoPage(p) {
    if (pages.indexOf(p) < 0) return;
    P.stop();
    curPage = p;
    try { localStorage.setItem('kk_page_' + MANUAL, String(p)); } catch (e) {}
    buildSidebar(); renderPage();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function allParaItems() {
    return (byPage[curPage] || []).filter(function (it) {
      return it.type !== 'header' && it.type !== 'toc' && !/\.{4,}/.test(it.eng || '') &&
        !/all rights reserved|AimeePhlegar\.com|©\s*\d{4}/i.test(it.eng || '');
    }).map(function (it) {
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
    var cur = s.index >= 0 ? (byPage[curPage] || []).filter(function (x) { return x.id === s.queue[s.index].id; })[0] : null;
    $('p-now').textContent = cur ? (textOf(cur).slice(0, 70) + (textOf(cur).length > 70 ? '…' : '')) : '未播放';
    $('p-meta').textContent = (s.index + 1) + ' / ' + s.total + ' · ' + LANGS[s.lang] + ' · ' + (s.mode === 'plain' ? '白話' : '原裝');
    var prog = s.total ? Math.round((s.index + 1) / s.total * 100) : 0;
    $('p-prog').style.width = prog + '%';
    document.querySelectorAll('.para.speaking').forEach(function (e) { e.classList.remove('speaking'); });
    if (cur && s.playing) {
      var el = document.querySelector('.para[data-id="' + cur.id + '"]');
      if (el) el.classList.add('speaking');
    }
    // UI 狀態由前端控制（uiLang / showPlain），唔好由 player state 覆蓋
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
        uiLang = b.dataset.lang;
        P.setLang(uiLang);
        renderPage();
      });
    });
    document.querySelectorAll('.seg button').forEach(function (b) {
      b.addEventListener('click', function () {
        mode = b.dataset.mode;
        P.setMode(mode === 'plain' ? 'plain' : 'orig');
        renderPage();
        updateSpeaking();
      });
    });
    $('prev-page').addEventListener('click', function () { gotoPage(curPage - 1); });
    $('next-page').addEventListener('click', function () { gotoPage(curPage + 1); });
    $('play-page').addEventListener('click', function () { P.playPage(allParaItems()); });
    $('p-play').addEventListener('click', function () { P.toggle(); });
    $('p-stop').addEventListener('click', function () { P.stop(); });
    $('p-prev').addEventListener('click', function () { P.prev(); });
    $('p-next').addEventListener('click', function () { P.next(); });
    $('p-speed').addEventListener('change', function () {
      if (P.getState().playing) { P.stop(); }
    });
    $('theme-toggle').addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') || 'dark';
      var next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('kk_theme', next); } catch (e) {}
    });
    $('notes-toggle').addEventListener('click', function () {
      var n = $('notes');
      n.classList.toggle('hidden');
      $('main-layout').classList.toggle('hidden', !n.classList.contains('hidden'));
    });
    document.addEventListener('keydown', function (e) {
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); P.toggle(); }
      else if (e.code === 'Escape') { P.stop(); }
      else if (e.code === 'ArrowLeft') { P.prev(); }
      else if (e.code === 'ArrowRight') { P.next(); }
    });
  }

  function applyContent(data) {
    C = data;
    MANUAL = C.manual || window.MANUAL_ID || 'aimee';
    items = C.items || [];
    byPage = {};
    items.forEach(function (it) {
      if (!byPage[it.page]) byPage[it.page] = [];
      byPage[it.page].push(it);
    });
    pages = Object.keys(byPage).map(Number).sort(function (a, b) { return a - b; });
    var saved = 1;
    try { saved = parseInt(localStorage.getItem('kk_page_' + MANUAL) || '1', 10) || 1; } catch (e) {}
    curPage = pages.indexOf(saved) >= 0 ? saved : pages[0];
  }

  function init() {
    try {
      var t = localStorage.getItem('kk_theme');
      if (t) document.documentElement.setAttribute('data-theme', t);
    } catch (e) {}
    P.onStateChange(updateSpeaking);
    P.setLang('yue');
    bind();

    Promise.all([
      fetch('content.json').then(function (r) { return r.json(); }),
      fetch('tts-index.json').then(function (r) { return r.json(); }).catch(function () { return { map: {} }; })
    ]).then(function (res) {
      window.TTS_INDEX = res[1];
      applyContent(res[0]);
      buildSidebar();
      renderPage();
    }).catch(function (e) {
      $('paras').textContent = '載入內容失敗：' + e.message;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
