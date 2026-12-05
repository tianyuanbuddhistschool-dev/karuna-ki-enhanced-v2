# WIN神慈悲靈氣 — 煥新版 v2

四語（粵/中/英/越）慈悲靈氣教學系統，在原有 v8 核心邏輯之上加設**增強層**，不覆蓋舊系統。

## 線上版本（三個版本，內容一致）

| 版本 | 網址 |
|---|---|
| 正式版 | https://karuna-ki-enhanced-v2.pages.dev/?sharecode=GYGKUIROG5 |
| 更新版 | https://staging.karuna-ki-enhanced-v2.pages.dev/?sharecode=GYGKUIROG5 |
| 後備版 | https://jk.karuna-ki-enhanced-v2.pages.dev/?sharecode=GYGKUIROG5 |
| Firebase Hosting | https://karuna-ki-enhanced-v2.web.app/?sharecode=GYGKUIROG5 |

音頻另設三個 Cloudflare Pages 專案（22,546 個 MP3，1.6GB）：

| 專案 | 網址 |
|---|---|
| Aimee 語音 | https://karuna-ki-aimee-audio-v2.pages.dev |
| Vincent 語音 | https://karuna-ki-vincent-audio-v2.pages.dev |
| 神聖頻率 BGM | https://karuna-ki-bgm-audio.pages.dev |

## 增強層功能

| 檔案 | 職責 |
|---|---|
| `kk-enhance.css` | 增強層樣式（搜尋面板、書籤、進度條、手機適配） |
| `kk-enhance.js` | 全文搜尋、書籤、學習進度、閱讀進度條 |
| `kk-sync-cloud.js` | 書籤／進度 雲端同步（Cloudflare Worker + D1） |
| `bgm.js` | 神聖頻率背景音樂（963Hz「Frequency of God」，sessionStorage 記憶開關與播放位置） |

### 增強層設計原則

- **零侵入**：完全不改原 v8 核心（`app.js` / `player.js` / `content.json`）
- **離線優先**：所有功能先寫 `localStorage`，雲端只做合併，離線照常用
- **防注入**：搜尋結果一律 HTML 轉義後才插入 DOM

## 雲端同步設計

**資料層 = Cloudflare D1，經 `karuna-sync` Worker 存取；認證用原系統嘅 session token。**

Worker：`https://karuna-sync.tianyuanbuddhistschool.workers.dev`

| 端點 | 方法 | 用途 |
|---|---|---|
| `/api/bookmarks` | GET | 取得書籤清單 |
| `/api/bookmarks` | PUT | 寫入書籤（單筆或 `{bookmarks:[...]}` 批量，上限 500 條） |
| `/api/bookmarks` | DELETE | 刪除書籤（`{keys:[...]}`） |
| `/api/study` | GET / PUT | 增強層學習進度（visited / days / last） |

### 為何唔直接用 Firestore（重要）

初版曾用 Firestore REST 直接做同步，實測發現**越權寫入漏洞**：
規則只檢查 `deviceId` 格式（32-64 字元），無法驗證擁有權 →
任何人都能寫入唔屬於自己嘅 `deviceId` 路徑（實測回 HTTP 200）。

Firebase Auth 喺呢個專案開唔到（Identity Platform 未 provision，
`identityplatform.googleapis.com` 啟用被拒），所以無法用 `request.auth.uid` 判斷。

最終方案：沿用原系統既有嘅 Worker + D1 帳號體系（email/密碼 + session token），
越權存取直接 401/403。**Firestore 規則已改為完全封鎖**
（`allow read, write: if false`，已實測讀/寫/列舉全部 403）。

### 同步規則

- 認證：沿用原系統 session token（`localStorage` 的 `kk_tk`）
- **未登入 → 同步靜默跳過**，本地書籤／進度功能完全不受影響
- 合併策略：union（本地 + 雲端），以 `ts` 新舊排序，不覆蓋本地較新資料
- 書籤欄位驗證：`key` ≤160 字元、`manual` 必須 `aimee`/`vincent`、`page` 1-999、`text` ≤500 字元
- 進度資料上限 64KB

## 部署

三平台分工：

| 平台 | 用途 | 帳號 |
|---|---|---|
| **Cloudflare** | Pages 靜態託管（主站 + 三個音頻專案）+ Worker/D1 資料層 | tianyuanbuddhistschool@gmail.com |
| **Firebase** | Hosting（靜態託管）+ 未來 Functions；Firestore 已封鎖 | tianyuanbuddhistschool@gmail.com |
| **GitHub** | 原始碼倉庫（本 repo） | tianyuanbuddhistschool-dev |

> **帳號分工**：892 帳號（`chunkin892` / `chunkin892-creator`）淨係用嚟做小巴系統，
> 唔好用嚟做靈氣／佛學系統。靈氣系統一律用 `tianyuanbuddhistschool`。

### 部署指令

```bash
# Cloudflare 主站（三個分支）
npx wrangler pages deploy site --project-name=karuna-ki-enhanced-v2 --branch=main
npx wrangler pages deploy site --project-name=karuna-ki-enhanced-v2 --branch=staging
npx wrangler pages deploy site --project-name=karuna-ki-enhanced-v2 --branch=jk

# Worker（書籤／進度 API）
cd worker
npx wrangler d1 execute karuna-sync --file=./schema.sql --remote   # 首次或加表
npx wrangler deploy

# Firebase（Hosting + Firestore 規則）
cd firebase
firebase deploy --only hosting,firestore:rules --project=karuna-ki-enhanced-v2
```

### 音頻 manifest

音頻檔案不入 Git（1.6GB / 22,546 檔）。`manifest-*.json` 記錄每個檔案的
路徑、大小、SHA256，供完整性核對與重建：

```bash
python make_manifest.py
```

## 實測腳本

| 腳本 | 覆蓋範圍 |
|---|---|
| `test_new_site.js` | 主站頁面、資源載入、SW 註冊 |
| `test_audio_cf.js` | 音頻 CDN 狀態碼、MIME、`readyState` |
| `test_worker_api.js` | Worker 書籤／進度端點、欄位驗證、跨用戶隔離（14 項） |
| `test_sync_e2e.js` | 真實瀏覽器端到端：登入→同步→清空→拉回、未登入不影響本地（9 項） |
| `test_firestore_locked.js` | Firestore 完全封鎖驗證（讀/寫/列舉全部 403） |
