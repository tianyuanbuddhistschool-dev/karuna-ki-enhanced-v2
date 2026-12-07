/* WIN神 無限靈氣 · Service Worker
   職責：
   1) 應用外殼快取（HTML / CSS / JS / 圖示）→ 離線都開得返
   2) 語音 MP3 永久快取（kk-audio-v1）→ 一經下載，離線照播
   注意：語音快取唔會隨版本更新被清除，唔會要你重複下載。 */
'use strict';

var VERSION = 'v9';
var SHELL = 'kk-shell-' + VERSION;
var AUDIO = 'kk-audio-v1';
var CONTENT = 'kk-content-v1';   // 文字內容（chunk / manifest / 語音清單）永久快取，跟版本無關

var SHELL_ASSETS = [
  './',
  './index.html',
  './practice.html',
  './practice.json',
  './practice.js',
  './pwa.webmanifest',
  './assets/logo.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './assets/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  // 逐個預抓外殼（12 個細檔），單個失敗唔會累死整個 install
  // → 第一日裝好就有完整外殼，之後斷網都一定開得返（唔會白屏）
  e.waitUntil(
    caches.open(SHELL).then(function (c) {
      return Promise.all(SHELL_ASSETS.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        // 只清舊外殼，語音快取 kk-audio-* 永久保留
        if (k.indexOf('kk-shell-') === 0 && k !== SHELL) return caches.delete(k);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isAudio(url) {
  return url.href.indexOf('https://karuna-ki-bgm-audio.pages.dev/assets/bgm_source_3.mp3') >= 0 ||
         url.href.indexOf('karuna-ki-practice-audio.pages.dev/practice/') >= 0 ||
         url.href.indexOf('karuna-ki-aimee-audio-v2.pages.dev/aimee/guided/') >= 0 ||
         url.href.indexOf('karuna-ki-vincent-audio-v2.pages.dev/vincent/guided/') >= 0 ||
         url.pathname.indexOf('/assets/bgm_963.mp3') >= 0 ||
         url.pathname.indexOf('/assets/tts/book/') >= 0 ||
         url.pathname.indexOf('/assets/tts/') >= 0 ||
         url.pathname.indexOf('/assets/tts_pages/') >= 0;
}

/* 文字內容：翻頁用的 chunk JSON、manifest、語音清單
   —— 下載語音時會一併預存，斷網都可以翻頁睇文字。 */
function isContent(url) {
  var p = url.pathname;
  return /\/data\/p\d+-\d+\.json$/.test(p) ||
         /\/data\/manifest\.json$/.test(p) ||
         /\/manifest\.json$/.test(p) ||
         /\/audio\/[a-z]{3}\.txt$/.test(p);
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  // 1) 語音（**包括跨域音頻站 karuna-ki-vincent-audio**）：快取優先，命中即播（離線可用）
  //    ⚠️ 必須喺 origin 檢查之前處理 —— Vincent 音頻喺另一個 pages.dev 域名，
  //       如果先 return，跨域音頻永遠入唔到離線快取，等於下載完都冇用。
  if (isAudio(url)) {
    // 頁面自己下載（帶 dl=1 標記）時，SW 只做轉發，避免重複佔空間
    if (url.searchParams.get('dl') === '1') return;
    e.respondWith(
      caches.open(AUDIO).then(function (c) {
        return c.match(req, { ignoreSearch: true }).then(function (hit) {
          // 防污染：SPA 對唔存在嘅 MP3 會返 200 + HTML（index.html），
          // 若曾被快取，media 會攞到 HTML → err=4 而且永遠唔會更新。
          // 命中 cache 但 content-type 唔係 audio → 視為 miss，重新抓並覆蓋。
          var badHit = hit && /text\/html/i.test(hit.headers.get('content-type') || '');
          if (hit && !badHit) return hit;
          return fetch(req).then(function (res) {
            var ct = res && res.headers ? (res.headers.get('content-type') || '') : '';
            var typeOk = !/text\/html/i.test(ct);
            // opaque 回應（no-cors 跨域）status 係 0、ok 係 false，但一樣可以快取重播
            var cacheable = res && (res.status === 200 || res.type === 'opaque') && typeOk;
            if (badHit) {
              // 清走舊嘅 HTML 假檔，避免下次再命中
              c.keys().then(function (keys) {
                keys.forEach(function (k) { if (k.url.indexOf(url.pathname) >= 0) c.delete(k).catch(function () {}); });
              }).catch(function () {});
            }
            if (cacheable) {
              var copy = res.clone();
              c.put(req, copy).catch(function () {});
            }
            return res;
          });
        });
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // 1.5) 文字內容（chunk / manifest / 清單）：先給快取（離線即開），同時背景更新
  if (isContent(url)) {
    e.respondWith(
      caches.open(CONTENT).then(function (c) {
        return c.match(req, { ignoreSearch: true }).then(function (hit) {
          var net = fetch(req).then(function (res) {
            if (res && res.ok) c.put(req, res.clone()).catch(function () {});
            return res;
          }).catch(function () { return hit || Response.error(); });
          return hit || net;
        });
      })
    );
    return;
  }

  // 2) 頁面導航：網絡優先（確保更新即時），斷網回落快取
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(SHELL).then(function (c) { c.put(req, copy).catch(function () {}); });
        return res;
      }).catch(function () {
        // 忽略 query string（sharecode）找回同一頁，避免「同一頁但 key 唔同」而 miss
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          return caches.match('./index.html', { ignoreSearch: true }).then(function (h2) {
            return h2 || caches.match('./', { ignoreSearch: true }) || Response.error();
          });
        });
      })
    );
    return;
  }

  // 3) 其他同源資源（JS / CSS / JSON / 圖片）：網絡優先
  //    → 手機永遠拎到最新版，唔會因為舊快取見到舊介面；冇網絡時先用快取
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(SHELL).then(function (c) { c.put(req, copy).catch(function () {}); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        return hit || Response.error();
      });
    })
  );
});

self.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.type === 'SKIP_WAITING') self.skipWaiting();
  if (d.type === 'AUDIO_STATS' && e.source) {
    caches.open(AUDIO).then(function (c) { return c.keys(); }).then(function (keys) {
      e.source.postMessage({ type: 'AUDIO_STATS_RESULT', count: keys.length, id: d.id });
    });
  }
  if (d.type === 'CLEAR_AUDIO') {
    caches.delete(AUDIO).then(function () {
      if (e.source) e.source.postMessage({ type: 'AUDIO_CLEARED' });
    });
  }
});
