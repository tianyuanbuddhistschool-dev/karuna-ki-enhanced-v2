/* KK Flow Entry · 加法式入口掣，唔郁 kk-enhance 核心
   在所有頁面右下角加一個「場景引導」懸浮掣，點開揀：遠距療癒 / 點化流程 */
(function () {
  'use strict';
  if (window.KK_FLOW_ENTRY) return;
  window.KK_FLOW_ENTRY = true;
  if (location.pathname.indexOf('flow.html') >= 0) return;   // 引導頁自己唔加
  // 子目錄頁（aimee/vincent）要返上一層
  var P = /\/aimee\/|\/vincent\//i.test(location.pathname) ? '../' : './';

  function css() {
    var s = document.createElement('style');
    s.textContent = ''
      + '#kfe{position:fixed;right:16px;bottom:16px;z-index:60;display:flex;flex-direction:column;gap:9px;align-items:flex-end}'
      + '#kfe-btn{width:56px;height:56px;border-radius:50%;border:1px solid rgba(212,175,55,.5);'
      + 'background:linear-gradient(180deg,#f0d67a,#d4af37);color:#231c00;font-size:23px;cursor:pointer;'
      + 'box-shadow:0 8px 26px rgba(212,175,55,.32);font-family:inherit;display:flex;align-items:center;justify-content:center}'
      + '#kfe-menu{display:none;background:#141417;border:1px solid rgba(212,175,55,.28);border-radius:14px;'
      + 'padding:8px;min-width:190px;box-shadow:0 12px 30px rgba(0,0,0,.5)}'
      + '#kfe-menu.open{display:block}'
      + '#kfe-menu a{display:block;padding:11px 13px;color:#ececef;text-decoration:none;font-size:13.5px;'
      + 'border-radius:9px;line-height:1.5}'
      + '#kfe-menu a:hover,#kfe-menu a:active{background:rgba(212,175,55,.12)}'
      + '#kfe-menu a b{display:block;color:#f0d67a;font-size:13px;font-weight:500;margin-bottom:2px}'
      + '#kfe-menu a small{display:block;color:#9a9aa2;font-size:11px}'
      + '@media(max-width:600px){#kfe{right:12px;bottom:calc(12px + env(safe-area-inset-bottom))}}';
    document.head.appendChild(s);
  }

  function mount() {
    css();
    var root = document.createElement('div'); root.id = 'kfe';
    root.innerHTML = ''
      + '<div id="kfe-menu">'
      + '<a href="' + P + 'practice.html?sharecode=GYGKUIROG5"><b>隨身練習</b><small>行住 · 搭車 · 揸車（安全版）</small></a>'
      + '<a href="' + P + 'flow.html?s=distance&amp;sharecode=GYGKUIROG5"><b>遠距療癒</b><small>先同意後傳送 · 15 步</small></a>'
      + '<a href="' + P + 'flow.html?s=attunement&amp;sharecode=GYGKUIROG5"><b>點化流程</b><small>一級 → 二級 → 大師級 · 17 步</small></a>'
      + '</div>'
      + '<button id="kfe-btn" title="場景式語音引導" aria-label="場景式語音引導">✧</button>';
    document.body.appendChild(root);
    var btn = document.getElementById('kfe-btn'), menu = document.getElementById('kfe-menu');
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var willOpen = !menu.classList.contains('open');
      /* 互斥：開場景選單前，先關掉搜尋／書籤／進度面板，避免兩層互相遮擋 */
      if (willOpen) {
        var kp = document.getElementById('kk-panel');
        if (kp) kp.classList.remove('open');
      }
      menu.classList.toggle('open');
    });
    document.addEventListener('click', function (e) {
      if (!root.contains(e.target)) menu.classList.remove('open');
    });
  }

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
})();
