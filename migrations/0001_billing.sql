CREATE TABLE IF NOT EXISTS user_wallets (
  email TEXT PRIMARY KEY,
  credits INTEGER NOT NULL DEFAULT 2,
  total_purchased INTEGER NOT NULL DEFAULT 0,
  total_spent INTEGER NOT NULL DEFAULT 0,
  daily_used INTEGER NOT NULL DEFAULT 0,
  daily_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  stripe_session_id TEXT UNIQUE,
  model TEXT,
  meta TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_credit_ledger_email_created ON credit_ledger (email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_wallets_daily_date ON user_wallets (daily_date);
