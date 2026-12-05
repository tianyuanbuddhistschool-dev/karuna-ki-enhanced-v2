-- Karuna Ki 帳號與進度同步
CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,
  email       TEXT UNIQUE NOT NULL,
  name        TEXT,
  pass_hash   TEXT,
  salt        TEXT,
  provider    TEXT NOT NULL DEFAULT 'email',
  role        TEXT NOT NULL DEFAULT 'user',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  device      TEXT,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS progress (
  user_id     TEXT NOT NULL,
  manual      TEXT NOT NULL,
  page        INTEGER NOT NULL DEFAULT 1,
  seg         INTEGER NOT NULL DEFAULT 0,
  lang        TEXT,
  speed       REAL,
  mode        TEXT,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, manual)
);

-- 書籤（2026-12-05 煥新版）：每個書籤一份，用 key 作識別
-- manual = 'aimee' | 'vincent'
CREATE TABLE IF NOT EXISTS bookmarks (
  user_id     TEXT NOT NULL,
  bkey        TEXT NOT NULL,
  manual      TEXT NOT NULL,
  item_id     TEXT NOT NULL DEFAULT '',
  page        INTEGER NOT NULL DEFAULT 1,
  text        TEXT NOT NULL DEFAULT '',
  ts          INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, bkey)
);

CREATE INDEX IF NOT EXISTS idx_bookmarks_user_manual ON bookmarks(user_id, manual);

-- 增強層學習進度（visited 集合 / days / last），與 progress 表並存互不覆蓋
CREATE TABLE IF NOT EXISTS study (
  user_id     TEXT PRIMARY KEY,
  data        TEXT NOT NULL,
  updated_at  INTEGER NOT NULL
);
