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
| `kk-sync-cloud.js` | 書籤／進度 雲端同步（Firebase Firestore REST） |
| `bgm.js` | 神聖頻率背景音樂（963Hz「Frequency of God」，sessionStorage 記憶開關與播放位置） |

### 增強層設計原則

- **零侵入**：完全不改原 v8 核心（`app.js` / `player.js` / `content.json`）
- **離線優先**：所有功能先寫 `localStorage`，雲端只做合併，離線照常用
- **防注入**：搜尋結果一律 HTML 轉義後才插入 DOM

## 雲端同步設計

資料路徑：`users/{deviceId}/bookmarks/{key}`、`users/{deviceId}/progress/main`

- `deviceId` = 首次使用時產生的 128-bit 隨機 UUID（存 `localStorage`），作為裝置識別
- 合併策略：union（本地 + 雲端），以 `ts` 新舊排序，不覆蓋本地較新資料
- Firestore 規則（`firebase/firestore.rules`）：
  - `deviceId` 須符合 `^[A-Za-z0-9_-]{32,64}$`
  - 進度文件的 `deviceId` 欄位必須與路徑一致
  - 書籤只准 `key/id/p/text/ts`；進度只准 `deviceId/aimee/vincent/updatedAt`
  - 其餘路徑一律 `allow read, write: if false`

## 部署

三平台分工：

| 平台 | 用途 | 帳號 |
|---|---|---|
| **Cloudflare** | Pages 靜態託管（主站 + 三個音頻專案） | tianyuanbuddhistschool@gmail.com |
| **Firebase** | Firestore 資料庫 + Hosting（`karuna-ki-enhanced-v2`） | tianyuanbuddhistschool@gmail.com |
| **GitHub** | 原始碼倉庫（本 repo） | tianyuanbuddhistschool-dev |

### 部署指令

```bash
# Cloudflare 主站（三個分支）
npx wrangler pages deploy site --project-name=karuna-ki-enhanced-v2 --branch=main
npx wrangler pages deploy site --project-name=karuna-ki-enhanced-v2 --branch=staging
npx wrangler pages deploy site --project-name=karuna-ki-enhanced-v2 --branch=jk

# Firebase（Firestore 規則 + Hosting）
cd firebase
firebase deploy --only firestore:rules,hosting --project=karuna-ki-enhanced-v2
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
| `test_cloud_sync.js` | 同步層載入、書籤／進度上雲、清空後拉回、跨裝置隔離 |
| `test_firestore_rules.js` | 合法寫入 200、非法欄位 403、越界寫入 403、無關路徑 403 |
