/* ============================================================
   KK Enhance · 功能增強層 v1.0
   三大功能：全文搜尋 / 書籤收藏 / 學習進度
   設計原則：
   - 加法式，唔修改任何原有 v8 核心檔
   - 全部資料用 localStorage，唔碰原有 kk_* 資料
   - 所有非同步讀寫有 try...catch
   - 處理 null / 空物件 / NaN
   - 單次綁定，唔會重複監聽
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 0a. 原生 APP 手勢：禁用下拉刷新（2026-12-06） ----------
     CSS overscroll-behavior 對 Chrome/Android 已足夠；
     iOS standalone PWA 無 overscroll 支援，要用 touch 手勢喺頂部阻止。
     只攔「頁面已喺頂 + 手指向下拉」，唔影響正常捲動／面板內捲動。 */
  (function () {
    var y0 = null, atTop = false;
    function scrollTop() {
      return window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
    }
    document.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { y0 = null; return; }
      y0 = e.touches[0].clientY;
      atTop = scrollTop() <= 0;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (y0 === null || e.touches.length !== 1 || !atTop) return;
      var dy = e.touches[0].clientY - y0;
      if (dy > 0 && scrollTop() <= 0) {
        e.preventDefault();
      }
    }, { passive: false });
    document.addEventListener('touchend', function () { y0 = null; atTop = false; }, { passive: true });
  })();

  /* ---------- 0. 環境與工具 ---------- */
  var DONE_KEY = 'kk_enhance_bound';
  if (window[DONE_KEY]) return;              // 防止重複綁定
  window[DONE_KEY] = true;

  function $(id) { return document.getElementById(id); }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  // 目前所屬手冊：由頁面 MANUAL_ID 或路徑判斷
  function manualKey() {
    if (window.MANUAL_ID === 'aimee' || window.MANUAL_ID === 'vincent') return window.MANUAL_ID;
    var p = (location.pathname || '').toLowerCase();
    if (p.indexOf('/vincent/') >= 0) return 'vincent';
    if (p.indexOf('/aimee/') >= 0) return 'aimee';
    return 'home';
  }
  function manualLabel(m) { return m === 'vincent' ? 'Vincent 版' : 'Aimee 版'; }

  // 分享碼：沿用原有邏輯（網址 → localStorage → 預設）
  function shareCode() {
    var m = new RegExp('[?&]sharecode=([^&#]+)').exec(location.search);
    if (m && m[1]) return m[1];
    if (window.KK_SHARECODE) return window.KK_SHARECODE;
    try { return localStorage.getItem('kk_sc') || 'GYGKUIROG5'; } catch (e) { return 'GYGKUIROG5'; }
  }
  function qSuffix() { return '?sharecode=' + encodeURIComponent(shareCode()); }

  // 安全 localStorage 讀寫
  function lsGet(key, fallback) {
    try { var v = localStorage.getItem(key); return v === null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem(key, val); return true; } catch (e) { return false; }
  }

  // HTML 跳脫，避免 XSS
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Toast
  var toastTimer = null;
  function toast(msg) {
    var el = $('kk-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'kk-toast';
      document.body.appendChild(el);
    }
    el.textContent = String(msg || '');
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  /* ---------- 1. 資料路徑（依頁面層級自動對應） ---------- */
  function root() {
    var p = (location.pathname || '').replace(/\\/g, '/');
    if (/\/aimee\//i.test(p) || /\/vincent\//i.test(p) || /\/book\//i.test(p)) return '../';
    return '';
  }
  function contentPaths() {
    var r = root();
    return [
      { manual: 'aimee', url: r + 'aimee/content.json' },
      { manual: 'vincent', url: r + 'vincent/content.json' }
    ];
  }
  function pageUrl(manual, page) {
    var p = parseInt(page, 10);
    if (!isFinite(p) || p < 1) p = 1;
    return root() + manual + '/index.html?page=' + p + '&sharecode=' + encodeURIComponent(shareCode());
  }

  /* ---------- 2. 全文搜尋索引 ---------- */
  var SEARCH_KEY = 'kk_enhance_search_index_v1';
  var searchIndex = null;       // [{m,p,id,text}]
  var searchReady = false;

  function buildIndexItem(raw, manual) {
    if (!raw || typeof raw !== 'object') return null;
    var page = parseInt(raw.page, 10);
    if (!isFinite(page)) page = 1;
    // 四語 + 白話全部納入索引，方便用任何語言搜
    var parts = [];
    ['yue', 'zho', 'eng', 'vie'].forEach(function (l) {
      var v = raw[l];
      if (v && String(v).trim()) parts.push(String(v).trim());
    });
    var plain = raw.plain;
    if (plain && typeof plain === 'object') {
      ['yue', 'zho', 'eng', 'vie'].forEach(function (l) {
        var v = plain[l];
        if (v && String(v).trim()) parts.push(String(v).trim());
      });
    }
    var text = parts.join(' ').replace(/\s+/g, ' ').trim();
    if (!text) return null;
    return {
      m: manual,
      p: page,
      id: String(raw.id || ''),
      text: text.length > 300 ? text.slice(0, 300) : text
    };
  }

  function loadSearchIndex(force, cb) {
    if (searchReady && searchIndex && !force) { cb(true); return; }
    // 先試本機快取
    if (!force) {
      try {
        var cached = localStorage.getItem(SEARCH_KEY);
        if (cached) {
          var obj = JSON.parse(cached);
          if (obj && Array.isArray(obj.items) && obj.items.length) {
            searchIndex = obj.items;
            searchReady = true;
            cb(true);
            return;
          }
        }
      } catch (e) { /* 快取壞咗就重建 */ }
    }

    var done = false;
    function finish(ok, idx) {
      if (done) return;
      done = true;
      if (ok && idx && idx.length) {
        searchIndex = idx;
        searchReady = true;
        try { localStorage.setItem(SEARCH_KEY, JSON.stringify({ ts: Date.now(), items: idx })); }
        catch (e) { /* 儲存失敗唔影響使用 */ }
        cb(true);
      } else {
        cb(false);
      }
    }

    // 優先用預建索引檔（1.26MB，涵蓋兩本手冊共 2852 段），載入快
    var idxUrl = root() + 'search-index.json' + qSuffix();
    fetch(idxUrl)
      .then(function (r) {
        if (!r || !r.ok) throw new Error('HTTP ' + (r ? r.status : '?'));
        return r.json();
      })
      .then(function (data) {
        var items = (data && Array.isArray(data.items)) ? data.items : [];
        if (items.length) { finish(true, items); return; }
        // 索引檔為空 → 退回即場由 content.json 建立
        buildFromContent(finish);
      })
      .catch(function () {
        // 預建索引不可用 → 退回即場建立
        buildFromContent(finish);
      });
  }

  // 後備：即場由兩本 content.json 建立索引
  function buildFromContent(finish) {
    var paths = contentPaths();
    var idx = [];
    var pending = paths.length;
    paths.forEach(function (entry) {
      fetch(entry.url + qSuffix())
        .then(function (r) {
          if (!r || !r.ok) throw new Error('HTTP ' + (r ? r.status : '?'));
          return r.json();
        })
        .then(function (data) {
          var items = (data && Array.isArray(data.items)) ? data.items : [];
          items.forEach(function (it) {
            var built = buildIndexItem(it, entry.manual);
            if (built) idx.push(built);
          });
          if (--pending <= 0) finish(idx.length > 0, idx);
        })
        .catch(function () {
          if (--pending <= 0) finish(idx.length > 0, idx);
        });
    });
  }

  function doSearch(kw, container) {
    var key = String(kw || '').trim().toLowerCase();
    if (!key) {
      container.innerHTML = '<div class="kk-hint">輸入關鍵字搜尋（支援粵語／普通話／English／Tiếng Việt）</div>';
      return;
    }
    if (!searchIndex || !searchIndex.length) {
      container.innerHTML = '<div class="kk-empty">索引未就緒，請稍候再試。</div>';
      return;
    }
    var results = [];
    for (var i = 0; i < searchIndex.length; i++) {
      var it = searchIndex[i];
      if (!it || !it.text) continue;
      if (it.text.toLowerCase().indexOf(key) >= 0) {
        results.push(it);
        if (results.length >= 60) break;
      }
    }
    if (!results.length) {
      container.innerHTML = '<div class="kk-empty">搵唔到「' + esc(key) + '」<br>試下其他字，或者切換語言。</div>';
      return;
    }

    var html = '<div class="kk-hint">找到 ' + results.length + ' 段（最多顯示 60 段）</div>';
    results.forEach(function (it) {
      var lower = it.text.toLowerCase();
      var pos = lower.indexOf(key);
      var start = Math.max(0, pos - 30);
      var snip = it.text.slice(start, start + 130);
      if (start > 0) snip = '…' + snip;
      if (start + 130 < it.text.length) snip = snip + '…';
      // 高亮（先跳脫再替換，避免 XSS）
      var safe = esc(snip);
      var safeKey = esc(key);
      try {
        var re = new RegExp('(' + safeKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
        safe = safe.replace(re, '<mark>$1</mark>');
      } catch (e) { /* 正則失敗就唔高亮 */ }
      html += '<button class="kk-item" data-go="' + esc(it.m) + '|' + esc(it.p) + '">'
        + '<span class="kk-meta">' + esc(manualLabel(it.m) + ' · 第 ' + it.p + ' 頁') + '</span>'
        + '<span class="kk-snip">' + safe + '</span>'
        + '</button>';
    });
    container.innerHTML = html;

    qa('.kk-item', container).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = String(btn.getAttribute('data-go') || '').split('|');
        if (parts.length < 2) return;
        location.href = pageUrl(parts[0], parts[1]);
      });
    });
  }

  /* ---------- 3. 書籤 ---------- */
  var BM_KEY = 'kk_enhance_bookmarks_v1';   // { aimee:[...], vincent:[...] }

  function getBookmarks() {
    var raw = lsGet(BM_KEY, '{}');
    var obj = {};
    try { obj = JSON.parse(raw) || {}; } catch (e) { obj = {}; }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) obj = {};
    if (!Array.isArray(obj.aimee)) obj.aimee = [];
    if (!Array.isArray(obj.vincent)) obj.vincent = [];
    return obj;
  }
  function saveBookmarks(obj) { return lsSet(BM_KEY, JSON.stringify(obj)); }
  function bmKeyFor(item) {
    var m = manualKey();
    return m + '|' + String(item.id || '') + '|' + String(item.p || '');
  }

  function isBookmarked(item) {
    var m = manualKey();
    var list = getBookmarks()[m] || [];
    var key = bmKeyFor(item);
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].key === key) return true;
    }
    return false;
  }

  function toggleBookmark(item, btn) {
    var m = manualKey();
    var obj = getBookmarks();
    var list = obj[m] || [];
    var key = bmKeyFor(item);
    var found = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].key === key) { found = i; break; }
    }
    if (found >= 0) {
      list.splice(found, 1);
      if (btn) { btn.classList.remove('saved'); btn.textContent = '☆'; }
      toast('已移除書籤');
    } else {
      var page = parseInt(item.p, 10);
      if (!isFinite(page)) page = 1;
      list.unshift({
        key: key,
        id: String(item.id || ''),
        p: page,
        text: String(item.text || '').slice(0, 160),
        ts: Date.now()
      });
      if (list.length > 500) list = list.slice(0, 500);   // 防止無限增長
      if (btn) { btn.classList.add('saved'); btn.textContent = '★'; }
      toast('已加入書籤');
    }
    obj[m] = list;
    saveBookmarks(obj);
    updateDockDots();
  }

  function renderBookmarkList(container) {
    var m = manualKey();
    var obj = getBookmarks();
    var all = [];
    ['aimee', 'vincent'].forEach(function (mk) {
      var list = Array.isArray(obj[mk]) ? obj[mk] : [];
      list.forEach(function (b) {
        if (b && typeof b === 'object') all.push({ m: mk, b: b });
      });
    });
    if (!all.length) {
      container.innerHTML = '<div class="kk-empty">未有任何書籤。<br>喺手冊段落右上角撳 ☆ 就可以收藏。</div>';
      return;
    }
    all.sort(function (a, b) {
      var ta = parseInt(a.b.ts, 10) || 0;
      var tb = parseInt(b.b.ts, 10) || 0;
      return tb - ta;
    });
    var html = '<div class="kk-hint">共 ' + all.length + ' 個書籤</div>';
    all.forEach(function (entry) {
      var b = entry.b;
      html += '<button class="kk-item" data-go="' + esc(entry.m) + '|' + esc(b.p) + '">'
        + '<span class="kk-meta">' + esc(manualLabel(entry.m) + ' · 第 ' + b.p + ' 頁') + '</span>'
        + '<span class="kk-snip">' + esc(b.text || '（無內容）') + '</span>'
        + '</button>';
    });
    container.innerHTML = html;
    qa('.kk-item', container).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = String(btn.getAttribute('data-go') || '').split('|');
        if (parts.length < 2) return;
        location.href = pageUrl(parts[0], parts[1]);
      });
    });
  }

  /* ---------- 4. 學習進度 ---------- */
  var PROG_KEY = 'kk_enhance_progress_v1';
  // { aimee:{visited:{page:1}, last:1, first:ts, days:[]}, vincent:{...} }

  function getProgress() {
    var raw = lsGet(PROG_KEY, '{}');
    var obj = {};
    try { obj = JSON.parse(raw) || {}; } catch (e) { obj = {}; }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) obj = {};
    ['aimee', 'vincent'].forEach(function (m) {
      var node = obj[m];
      if (!node || typeof node !== 'object' || Array.isArray(node)) node = {};
      if (!node.visited || typeof node.visited !== 'object' || Array.isArray(node.visited)) node.visited = {};
      if (!Array.isArray(node.days)) node.days = [];
      node.last = parseInt(node.last, 10) || 1;
      node.first = parseInt(node.first, 10) || Date.now();
      obj[m] = node;
    });
    return obj;
  }

  function todayStr() {
    var d = new Date();
    var y = d.getFullYear();
    var mo = d.getMonth() + 1;
    var da = d.getDate();
    return y + '-' + (mo < 10 ? '0' : '') + mo + '-' + (da < 10 ? '0' : '') + da;
  }

  function recordVisit(manual, page) {
    var p = parseInt(page, 10);
    if (!isFinite(p) || p < 1) return;
    var obj = getProgress();
    var node = obj[manual];
    if (!node) return;
    node.visited[String(p)] = 1;
    node.last = p;
    var today = todayStr();
    if (node.days.indexOf(today) < 0) {
      node.days.push(today);
      if (node.days.length > 400) node.days = node.days.slice(-400);
    }
    saveProgress(obj);
  }

  function saveProgress(obj) { return lsSet(PROG_KEY, JSON.stringify(obj)); }

  function totalPagesOf(manual) {
    // 由原有 localStorage 頁碼或常見頁數推斷；精確值由 app 既有邏輯管理
    var saved = parseInt(lsGet('kk_page_' + manual, '0'), 10);
    if (isFinite(saved) && saved > 1) return saved;
    return manual === 'vincent' ? 40 : 51;
  }

  function renderProgress(container) {
    var obj = getProgress();
    var any = false;
    var html = '';
    ['aimee', 'vincent'].forEach(function (m) {
      var node = obj[m];
      var visited = Object.keys(node.visited || {}).length;
      var total = totalPagesOf(m);
      var pct = total > 0 ? Math.round(visited / total * 100) : 0;
      if (isFinite(pct) !== true) pct = 0;
      if (pct > 100) pct = 100;
      if (visited > 0) any = true;
      html += '<div class="kk-manual-title">' + esc(manualLabel(m)) + '　' + visited + ' / ' + total + ' 頁（' + pct + '%）</div>';
      html += '<div class="kk-bar"><i style="width:' + pct + '%"></i></div>';
      html += '<div class="kk-hint">最後讀到第 ' + node.last + ' 頁 · 累計 ' + node.days.length + ' 日</div>';
    });
    var bm = getBookmarks();
    var bmCount = (bm.aimee || []).length + (bm.vincent || []).length;
    html += '<div class="kk-stats">'
      + '<div class="kk-stat"><b>' + bmCount + '</b><span>書籤總數</span></div>'
      + '<div class="kk-stat"><b>' + (any ? '進行中' : '未開始') + '</b><span>學習狀態</span></div>'
      + '</div>';
    if (!any && bmCount === 0) {
      html += '<div class="kk-empty">開始閱讀後，進度會自動記錄喺呢度。</div>';
    }
    container.innerHTML = html;
  }

  /* ---------- 5. 追蹤閱讀頁碼（輪詢 localStorage，唔加監聽器） ---------- */
  var lastTracked = {};
  function trackLoop() {
    ['aimee', 'vincent'].forEach(function (m) {
      var raw = lsGet('kk_page_' + m, '');
      var p = parseInt(raw, 10);
      if (!isFinite(p) || p < 1) return;
      if (lastTracked[m] === p) return;
      lastTracked[m] = p;
      recordVisit(m, p);
    });
    updateReadBar();
    updateDockDots();
  }

  function updateReadBar() {
    var bar = $('kk-readbar');
    if (!bar) return;
    var m = manualKey();
    if (m === 'home') { bar.style.width = '0%'; return; }
    var raw = lsGet('kk_page_' + m, '1');
    var p = parseInt(raw, 10) || 1;
    var total = totalPagesOf(m);
    var pct = total > 0 ? Math.min(100, Math.round(p / total * 100)) : 0;
    bar.style.width = pct + '%';
  }

  /* ---------- 6. 書籤小掣注入（MutationObserver，單次） ---------- */
  var bmObserver = null;
  function injectBookmarkButtons() {
    var paras = $('paras');
    if (!paras) return;
    qa('.para', paras).forEach(function (div) {
      if (q('.kk-bm-btn', div)) return;              // 已有就跳過，避免重複
      var id = div.getAttribute('data-id') || '';
      var txt = '';
      var t = q('.text', div);
      if (t && t.textContent) txt = t.textContent.trim();
      var pageRaw = lsGet('kk_page_' + manualKey(), '1');
      var page = parseInt(pageRaw, 10) || 1;
      var item = { id: id, p: page, text: txt };
      var btn = document.createElement('button');
      btn.className = 'kk-bm-btn' + (isBookmarked(item) ? ' saved' : '');
      btn.textContent = isBookmarked(item) ? '★' : '☆';
      btn.title = '書籤 / 收藏';
      btn.setAttribute('aria-label', '加入書籤');
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleBookmark(item, btn);
      });
      div.appendChild(btn);
    });
  }

  function setupBookmarkInjection() {
    var paras = $('paras');
    if (!paras || !window.MutationObserver) return;
    bmObserver = new MutationObserver(function () {
      // 用 microtask 防抖，避免短時間內多次觸發
      if (bmObserver._scheduled) return;
      bmObserver._scheduled = true;
      setTimeout(function () {
        bmObserver._scheduled = false;
        try { injectBookmarkButtons(); } catch (e) { /* 忽略渲染中短暫錯誤 */ }
      }, 60);
    });
    bmObserver.observe(paras, { childList: true, subtree: false });
    injectBookmarkButtons();
  }

  /* ---------- 7. 工具列 + 面板 UI ---------- */
  var PANELS = {
    search: {
      icon: '🔍',
      title: '全文搜尋',
      render: function (body) {
        body.innerHTML = ''
          + '<div class="kk-search-row">'
          + '<input id="kk-q" type="search" placeholder="輸入關鍵字…" autocomplete="off">'
          + '<button id="kk-go">搜尋</button>'
          + '</div>'
          + '<div id="kk-results"><div class="kk-hint">正在載入索引，請稍候…</div></div>';
        var input = $('kk-q');
        var results = $('kk-results');
        function run() {
          if (!searchReady) {
            loadSearchIndex(false, function (ok) {
              if (!ok) {
                results.innerHTML = '<div class="kk-empty">索引載入失敗，請檢查網絡後再試。</div>';
                return;
              }
              doSearch(input.value, results);
            });
          } else {
            doSearch(input.value, results);
          }
        }
        $('kk-go').addEventListener('click', run);
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); run(); }
        });
        // 自動預載索引
        if (!searchReady) {
          loadSearchIndex(false, function (ok) {
            if (ok && !input.value.trim()) {
              results.innerHTML = '<div class="kk-hint">索引就緒，共 ' + searchIndex.length + ' 段。輸入關鍵字開始搜尋。</div>';
            }
          });
        } else {
          results.innerHTML = '<div class="kk-hint">索引就緒，共 ' + searchIndex.length + ' 段。輸入關鍵字開始搜尋。</div>';
        }
      }
    },
    bookmark: {
      icon: '🔖',
      title: '我的書籤',
      render: function (body) {
        renderBookmarkList(body);
      }
    },
    progress: {
      icon: '📊',
      title: '學習進度',
      render: function (body) {
        renderProgress(body);
      }
    }
  };
  var curPanel = null;

  function buildDock() {
    if ($('kk-dock')) return;

    // 進度條
    var bar = document.createElement('div');
    bar.id = 'kk-readbar';
    document.body.appendChild(bar);

    // 工具列
    var dock = document.createElement('div');
    dock.id = 'kk-dock';
    Object.keys(PANELS).forEach(function (key) {
      var cfg = PANELS[key];
      var b = document.createElement('button');
      b.className = 'kk-fab';
      b.setAttribute('data-panel', key);
      b.title = cfg.title;
      b.setAttribute('aria-label', cfg.title);
      b.innerHTML = '<span>' + cfg.icon + '</span><span class="kk-dot">0</span>';
      b.addEventListener('click', function () { togglePanel(key); });
      dock.appendChild(b);
    });
    document.body.appendChild(dock);

    // 面板
    var panel = document.createElement('div');
    panel.id = 'kk-panel';
    panel.innerHTML = ''
      + '<div class="kk-panel-head">'
      + '<h3 id="kk-panel-title">功能</h3>'
      + '<button class="kk-x" aria-label="關閉">✕</button>'
      + '</div>'
      + '<div class="kk-panel-body" id="kk-panel-body"></div>';
    document.body.appendChild(panel);
    q('.kk-x', panel).addEventListener('click', closePanel);
  }

  function updateDockDots() {
    var dock = $('kk-dock');
    if (!dock) return;
    var bm = getBookmarks();
    var n = (bm.aimee || []).length + (bm.vincent || []).length;
    var btn = q('[data-panel="bookmark"]', dock);
    if (!btn) return;
    if (n > 0) {
      btn.classList.add('has-dot');
      var dot = q('.kk-dot', btn);
      if (dot) dot.textContent = n > 99 ? '99+' : String(n);
    } else {
      btn.classList.remove('has-dot');
    }
  }

  function togglePanel(key) {
    var panel = $('kk-panel');
    if (!panel) return;
    if (curPanel === key && panel.classList.contains('open')) {
      closePanel();
      return;
    }
    curPanel = key;
    $('kk-panel-title').textContent = PANELS[key].title;
    qa('#kk-dock .kk-fab').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-panel') === key);
    });
    try { PANELS[key].render($('kk-panel-body')); }
    catch (e) {
      $('kk-panel-body').innerHTML = '<div class="kk-empty">功能載入出錯：' + esc(e && e.message ? e.message : '未知') + '</div>';
    }
    panel.classList.add('open');
  }

  function closePanel() {
    var panel = $('kk-panel');
    if (panel) panel.classList.remove('open');
    curPanel = null;
    qa('#kk-dock .kk-fab').forEach(function (b) { b.classList.remove('on'); });
  }

  /* ---------- 8. 啟動 ---------- */
  function boot() {
    buildDock();
    setupBookmarkInjection();
    trackLoop();
    setInterval(trackLoop, 1500);       // 單一定時器，記錄頁碼/進度條
    updateDockDots();

    // 記錄目前頁（如果有 page 參數）
    var pm = new RegExp('[?&]page=(\\d+)').exec(location.search);
    if (pm && manualKey() !== 'home') {
      try { recordVisit(manualKey(), parseInt(pm[1], 10)); } catch (e) {}
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
