/* kk-sync-cloud.js — 書籤 / 學習進度 雲端同步（Firebase Firestore）
 *
 * 設計原則：零侵入
 *  - 完全唔改 kk-enhance.js 任何一行
 *  - 以「監察 localStorage 變化」方式掛鉤：偵測到本地有新書籤/進度 → 推上雲
 *  - 啟動時拉一次雲端資料，與本地合併（union），唔會覆蓋本地較新資料
 *  - 任何錯誤一律 try/catch，絕不影響原有功能（離線照常用）
 *
 * 識別方式：deviceId（128-bit 隨機 UUID 存於 localStorage）
 *  - 首次使用自動產生，之後沿用
 *  - 路徑 users/{deviceId}/bookmarks/{key} 及 users/{deviceId}/progress/main
 *  - Firestore 安全規則已驗證：只准讀寫自己 deviceId 路徑、欄位型別受限
 *
 * 載入方式：<script src="kk-sync-cloud.js" defer></script>
 */
(function () {
  'use strict';

  // ---- Firebase 配置（karuna-ki-enhanced-v2 專案，tianyuanbuddhistschool@gmail.com）----
  var FB = {
    apiKey: 'AIzaSyDD9RH2d3SbRy12fiwhS5naZu63ZxMyc4Y',
    projectId: 'karuna-ki-enhanced-v2',
    base: 'https://firestore.googleapis.com/v1/projects/karuna-ki-enhanced-v2/databases/(default)/documents'
  };

  var BM_KEY = 'kk_enhance_bookmarks_v1';
  var PROG_KEY = 'kk_enhance_progress_v1';
  var DEV_KEY = 'kk_cloud_device_id';
  var LAST_PUSH = 'kk_cloud_last_push';
  var SYNC_FLAG = 'kk_cloud_synced';

  var deviceId = null;
  var syncing = false;
  var pushTimer = null;

  function log() { /* 靜默：唔污染 console */ }

  function lsGet(k, fb) {
    try { var v = localStorage.getItem(k); return v === null ? fb : v; } catch (e) { return fb; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
  }

  function getDeviceId() {
    if (deviceId) return deviceId;
    var v = lsGet(DEV_KEY, '');
    if (!v || v.length < 32) {
      v = uuid();
      lsSet(DEV_KEY, v);
    }
    deviceId = v;
    return v;
  }

  function uuid() {
    if (window.crypto && window.crypto.randomUUID) {
      try { return window.crypto.randomUUID().replace(/-/g, ''); } catch (e) { /* fallthrough */ }
    }
    var b = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(b);
    else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    var hex = [];
    for (var j = 0; j < 16; j++) hex.push(('0' + b[j].toString(16)).slice(-2));
    return hex.join('');
  }

  // ---------- Firestore REST ----------
  function firestoreUrl(path, docId) {
    var u = FB.base + '/' + path;
    if (docId) u += '/' + encodeURIComponent(docId);
    return u + '?key=' + encodeURIComponent(FB.apiKey);
  }

  function req(method, url, body) {
    var opt = { method: method, headers: { 'Content-Type': 'application/json' } };
    if (body) opt.body = JSON.stringify(body);
    return fetch(url, opt).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function firestoreValue(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'number') {
      return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    }
    if (typeof v === 'boolean') return { booleanValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(firestoreValue) } };
    if (typeof v === 'object') {
      var out = { mapValue: { fields: {} } };
      Object.keys(v).forEach(function (k) { out.mapValue.fields[k] = firestoreValue(v[k]); });
      return out;
    }
    return { stringValue: String(v) };
  }

  function firestoreToJs(v) {
    if (!v || typeof v !== 'object') return v;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return parseInt(v.integerValue, 10);
    if ('doubleValue' in v) return v.doubleValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('nullValue' in v) return null;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(firestoreToJs);
    if ('mapValue' in v) {
      var out = {};
      var f = (v.mapValue && v.mapValue.fields) || {};
      Object.keys(f).forEach(function (k) { out[k] = firestoreToJs(f[k]); });
      return out;
    }
    return v;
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
    var dev = getDeviceId();
    var base = 'users/' + encodeURIComponent(dev);

    var bmPromise = req('GET', firestoreUrl(base + '/bookmarks'))
      .then(function (j) {
        var docs = j.documents || [];
        var out = { aimee: [], vincent: [] };
        docs.forEach(function (d) {
          var f = d.fields || {};
          var it = {
            key: firestoreToJs(f.key) || '',
            id: firestoreToJs(f.id) || '',
            p: parseInt(firestoreToJs(f.p), 10) || 1,
            text: firestoreToJs(f.text) || '',
            ts: parseInt(firestoreToJs(f.ts), 10) || 0
          };
          if (!it.key) return;
          var manual = it.key.split('|')[0];
          if (out[manual]) out[manual].push(it);
        });
        return out;
      })
      .catch(function () { return { aimee: [], vincent: [] }; });

    var progPromise = req('GET', firestoreUrl(base + '/progress', 'main'))
      .then(function (j) {
        var f = j.fields || {};
        var out = { aimee: {}, vincent: {} };
        ['aimee', 'vincent'].forEach(function (m) {
          var node = firestoreToJs(f[m]);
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
    syncing = true;
    var dev = getDeviceId();
    var base = 'users/' + encodeURIComponent(dev);
    var bm = readLocalBookmarks();
    var pr = readLocalProgress();

    var tasks = [];

    // 書籤：逐筆寫入（合併後統一寫，確保雲端有齊）
    ['aimee', 'vincent'].forEach(function (m) {
      (bm[m] || []).forEach(function (it) {
        if (!it || !it.key) return;
        var body = {
          fields: {
            key: firestoreValue(String(it.key)),
            id: firestoreValue(String(it.id || '')),
            p: firestoreValue(parseInt(it.p, 10) || 1),
            text: firestoreValue(String(it.text || '').slice(0, 160)),
            ts: firestoreValue(parseInt(it.ts, 10) || Date.now())
          }
        };
        tasks.push(
          req('PATCH', firestoreUrl(base + '/bookmarks', it.key), body)
            .catch(function () { /* 個別失敗唔影響其他 */ })
        );
      });
    });

    // 進度：單一文件
    var progBody = {
      fields: {
        deviceId: firestoreValue(dev),
        aimee: firestoreValue(pr.aimee || {}),
        vincent: firestoreValue(pr.vincent || {}),
        updatedAt: firestoreValue(Date.now())
      }
    };
    tasks.push(
      req('PATCH', firestoreUrl(base + '/progress', 'main'), progBody)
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
    }, false);

    // 輪詢偵測（同一分頁內 localStorage.setItem 不觸發 storage 事件）
    var lastBm = lsGet(BM_KEY, '');
    var lastPr = lsGet(PROG_KEY, '');
    setInterval(function () {
      var b = lsGet(BM_KEY, '');
      var p = lsGet(PROG_KEY, '');
      if (b !== lastBm || p !== lastPr) {
        lastBm = b; lastPr = p;
        schedulePush();
      }
    }, 4000);
  }

  // ---------- 啟動 ----------
  function boot() {
    try {
      getDeviceId();
      watch();
      // 先推（確保本地資料上雲），再拉（取得其他裝置資料合併）
      push().then(function () { return pull(); }).catch(function () { /* ignore */ });
    } catch (e) {
      log('boot error');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // 離開頁面前盡量推送（用 navigator.sendBeacon 保證）
  window.addEventListener('pagehide', function () {
    try {
      var dev = getDeviceId();
      var pr = readLocalProgress();
      var body = {
        fields: {
          deviceId: firestoreValue(dev),
          aimee: firestoreValue(pr.aimee || {}),
          vincent: firestoreValue(pr.vincent || {}),
          updatedAt: firestoreValue(Date.now())
        }
      };
      var blob = new Blob([JSON.stringify(body)], { type: 'application/json' });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(firestoreUrl('users/' + encodeURIComponent(dev) + '/progress', 'main'), blob);
      }
    } catch (e) { /* ignore */ }
  }, false);

  window.KKCloudSync = { push: push, pull: pull, deviceId: getDeviceId };
})();
