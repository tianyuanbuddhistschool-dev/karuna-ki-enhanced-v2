/* kk-sync-cloud.js — 書籤 / 學習進度 雲端同步（Cloudflare Worker + D1）
 *
 * 設計原則：零侵入
 *  - 完全唔改 kk-enhance.js 任何一行
 *  - 以「監察 localStorage 變化」方式掛鉤：偵測到本地有新書籤/進度 → 推上雲
 *  - 啟動時拉一次雲端資料，與本地合併（union），唔會覆蓋本地較新資料
 *  - 任何錯誤一律 try/catch，絕不影響原有功能（離線照常用）
 *
 * 為何用 Worker 而唔係直接打 Firestore：
 *  - Firebase Auth 喺呢個專案開唔到（Identity Platform 未 provision），無法用
 *    request.auth.uid 做擁有權驗證
 *  - 直接暴露 Firestore REST 只能靠 deviceId 格式判斷，任何人都能寫入他人路徑（實測越界寫入 200）
 *  - 原系統已有 karuna-sync Worker + D1 帳號體系（email/密碼 + session token），
 *    書籤/進度沿用同一個 token → 越權存取直接 401/403
 *
 * 端點（https://karuna-sync.tianyuanbuddhistschool.workers.dev）：
 *   GET    /api/bookmarks
 *   PUT    /api/bookmarks   { bookmarks: [...] }
 *   DELETE /api/bookmarks   { keys: [...] }
 *   GET    /api/study
 *   PUT    /api/study       { study: {...} }
 *
 * 認證：沿用原系統嘅 session token（localStorage 'kk_tk'）。
 *   未登入 → 全部同步靜默跳過，本地功能完全不受影響。
 *
 * 載入方式：<script src="kk-sync-cloud.js" defer></script>
 */
(function () {
  'use strict';

  var API = 'https://karuna-sync.tianyuanbuddhistschool.workers.dev';
  var TK_KEY = 'kk_tk';          // 原系統 session token
  var BM_KEY = 'kk_enhance_bookmarks_v1';
  var PROG_KEY = 'kk_enhance_progress_v1';
  var LAST_PUSH = 'kk_cloud_last_push';
  var SYNC_FLAG = 'kk_cloud_synced';

  var syncing = false;
  var pushTimer = null;

  function log() { /* 靜默：唔污染 console */ }

  function lsGet(k, fb) {
    try { var v = localStorage.getItem(k); return v === null ? fb : v; } catch (e) { return fb; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
  }

  // ---------- 認證 ----------
  function token() {
    var t = lsGet(TK_KEY, '');
    return t && t.length > 10 ? t : '';
  }

  function api(path, method, body) {
    var opt = { method: method || 'GET', headers: { 'Content-Type': 'application/json' } };
    var t = token();
    if (t) opt.headers.Authorization = 'Bearer ' + t;
    if (body !== undefined) opt.body = JSON.stringify(body);
    return fetch(API + path, opt).then(function (r) {
      // 401／403 = 帳號已刪除、或在其他裝置被登出 → 即時清走死 token，
      // 唔好一直帶住佢重試，介面重開時會正確顯示「☁ 未登入」。
      if (r.status === 401 || r.status === 403) {
        try { localStorage.removeItem(TK_KEY); } catch (e) {}
        try { window.dispatchEvent(new Event('kk-auth-expired')); } catch (e) {}
        throw new Error('HTTP ' + r.status);
      }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  // ---------- 讀取本地 ----------
  function readLocalBookmarks() {
    try { var o = JSON.parse(lsGet(BM_KEY, '{}')) || {}; } catch (e) { o = {}; }
    if (!o || typeof o !== 'object') o = {};
    if (!Array.isArray(o.aimee)) o.aimee = [];
    if (!Array.isArray(o.vincent)) o.vincent = [];
    return o;
  }
  function readLocalProgress() {
    try { var o = JSON.parse(lsGet(PROG_KEY, '{}')) || {}; } catch (e) { o = {}; }
    if (!o || typeof o !== 'object') o = {};
    ['aimee', 'vincent'].forEach(function (m) {
      var n = o[m];
      if (!n || typeof n !== 'object') n = {};
      if (!n.visited || typeof n.visited !== 'object') n.visited = {};
      if (!Array.isArray(n.days)) n.days = [];
      o[m] = n;
    });
    return o;
  }

  // ---------- 合併（union）：本地 + 雲端 ----------
  function mergeBookmarks(local, cloud) {
    var out = { aimee: [], vincent: [] };
    ['aimee', 'vincent'].forEach(function (m) {
      var seen = {};
      var src = [].concat(local[m] || [], cloud[m] || []);
      src.sort(function (a, b) { return (parseInt(b.ts, 10) || 0) - (parseInt(a.ts, 10) || 0); });
      src.forEach(function (it) {
        if (!it || !it.key) return;
        if (seen[it.key]) return;
        seen[it.key] = 1;
        out[m].push({
          key: String(it.key),
          id: String(it.id || ''),
          p: parseInt(it.p, 10) || 1,
          text: String(it.text || '').slice(0, 160),
          ts: parseInt(it.ts, 10) || Date.now()
        });
      });
      if (out[m].length > 500) out[m] = out[m].slice(0, 500);
    });
    return out;
  }

  function mergeProgress(local, cloud) {
    var out = {};
    ['aimee', 'vincent'].forEach(function (m) {
      var l = local[m] || {};
      var c = cloud[m] || {};
      var visited = {};
      var lv = l.visited || {};
      var cv = c.visited || {};
      Object.keys(lv).forEach(function (k) { visited[k] = 1; });
      Object.keys(cv).forEach(function (k) { visited[k] = 1; });
      var days = [];
      var seen = {};
      [].concat(l.days || [], c.days || []).forEach(function (d) {
        if (!d || seen[d]) return;
        seen[d] = 1; days.push(d);
      });
      days.sort();
      if (days.length > 400) days = days.slice(-400);
      out[m] = {
        visited: visited,
        days: days,
        last: Math.max(parseInt(l.last, 10) || 0, parseInt(c.last, 10) || 0) || 1,
        first: Math.min(
          (parseInt(l.first, 10) || Date.now()) || Date.now(),
          (parseInt(c.first, 10) || Date.now()) || Date.now()
        )
      };
    });
    return out;
  }

  // ---------- 拉取雲端 ----------
  function pull() {
    if (!token()) return Promise.resolve(null);

    var bmPromise = api('/api/bookmarks', 'GET')
      .then(function (j) {
        var list = j.bookmarks || [];
        var out = { aimee: [], vincent: [] };
        list.forEach(function (b) {
          if (!b || !b.key) return;
          var manual = String(b.manual || '').split('|')[0];
          if (!out[manual]) return;
          out[manual].push({
            key: String(b.key),
            id: String(b.id || ''),
            p: parseInt(b.page, 10) || 1,
            text: String(b.text || ''),
            ts: parseInt(b.ts, 10) || 0
          });
        });
        return out;
      })
      .catch(function () { return { aimee: [], vincent: [] }; });

    var progPromise = api('/api/study', 'GET')
      .then(function (j) {
        var s = j.study || {};
        var out = { aimee: {}, vincent: {} };
        ['aimee', 'vincent'].forEach(function (m) {
          var node = s[m];
          if (node && typeof node === 'object') {
            out[m] = {
              visited: node.visited && typeof node.visited === 'object' ? node.visited : {},
              days: Array.isArray(node.days) ? node.days : [],
              last: parseInt(node.last, 10) || 1,
              first: parseInt(node.first, 10) || Date.now()
            };
          }
        });
        return out;
      })
      .catch(function () { return { aimee: {}, vincent: {} }; });

    return Promise.all([bmPromise, progPromise]).then(function (r) {
      var localBm = readLocalBookmarks();
      var localPr = readLocalProgress();
      var mergedBm = mergeBookmarks(localBm, r[0]);
      var mergedPr = mergeProgress(localPr, r[1]);
      lsSet(BM_KEY, JSON.stringify(mergedBm));
      lsSet(PROG_KEY, JSON.stringify(mergedPr));
      lsSet(SYNC_FLAG, String(Date.now()));
      log('pulled');
      return { bm: mergedBm, pr: mergedPr };
    });
  }

  // ---------- 推送本地到雲端 ----------
  function push() {
    if (syncing) return Promise.resolve();
    if (!token()) return Promise.resolve();
    syncing = true;
    var bm = readLocalBookmarks();
    var pr = readLocalProgress();

    var items = [];
    ['aimee', 'vincent'].forEach(function (m) {
      (bm[m] || []).forEach(function (it) {
        if (!it || !it.key) return;
        items.push({
          key: String(it.key),
          manual: m,
          id: String(it.id || ''),
          page: parseInt(it.p, 10) || 1,
          text: String(it.text || '').slice(0, 400),
          ts: parseInt(it.ts, 10) || Date.now()
        });
      });
    });

    var tasks = [];
    // 書籤：分批寫入（Worker 上限 500 條/次）
    for (var i = 0; i < items.length; i += 200) {
      var chunk = items.slice(i, i + 200);
      if (!chunk.length) continue;
      tasks.push(
        api('/api/bookmarks', 'PUT', { bookmarks: chunk })
          .catch(function () { /* 個別失敗唔影響其他 */ })
      );
    }

    // 學習進度：單一文件
    tasks.push(
      api('/api/study', 'PUT', { study: pr })
        .catch(function () { /* ignore */ })
    );

    return Promise.all(tasks).then(function () {
      lsSet(LAST_PUSH, String(Date.now()));
      syncing = false;
      log('pushed');
    }).catch(function () {
      syncing = false;
    });
  }

  // ---------- 刪除書籤（雲端）----------
  function remove(key) {
    if (!token() || !key) return Promise.resolve();
    return api('/api/bookmarks', 'DELETE', { keys: [String(key)] }).catch(function () { /* ignore */ });
  }

  // ---------- 偵測本地變化（不侵入原有程式）----------
  function schedulePush() {
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { push(); }, 2500);
  }

  function watch() {
    // storage 事件：其他分頁/分頁改動
    window.addEventListener('storage', function (e) {
      if (!e) return;
      if (e.key === BM_KEY || e.key === PROG_KEY) schedulePush();
      // 登入狀態改變 → 即時同步
      if (e.key === TK_KEY) { pull().then(function () { push(); }); }
    }, false);

    // 輪詢偵測（同一分頁內 localStorage.setItem 不觸發 storage 事件）
    var lastBm = lsGet(BM_KEY, '');
    var lastPr = lsGet(PROG_KEY, '');
    var lastTk = lsGet(TK_KEY, '');
    setInterval(function () {
      var b = lsGet(BM_KEY, '');
      var p = lsGet(PROG_KEY, '');
      var t = lsGet(TK_KEY, '');
      if (t !== lastTk) {
        // 剛登入或登出 → 拉取/推送
        lastTk = t;
        if (t) { pull().then(function () { push(); }); }
      }
      if (b !== lastBm || p !== lastPr) {
        lastBm = b; lastPr = p;
        schedulePush();
      }
    }, 4000);
  }

  // ---------- 啟動 ----------
  function boot() {
    try {
      watch();
      if (!token()) return;
      // 先推（確保本地資料上雲），再拉（取得其他裝置資料合併）
      push().then(function () { return pull(); }).catch(function () { /* ignore */ });
    } catch (e) {
      log('boot error');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // 離開頁面前盡量推送
  window.addEventListener('pagehide', function () {
    try {
      if (!token()) return;
      var pr = readLocalProgress();
      var blob = new Blob([JSON.stringify({ study: pr })], { type: 'application/json' });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(API + '/api/study', blob);
      }
    } catch (e) { /* ignore */ }
  }, false);

  window.KKCloudSync = {
    push: push,
    pull: pull,
    remove: remove,
    signedIn: function () { return !!token(); }
  };
})();
