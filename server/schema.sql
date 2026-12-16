-- Online saving for The Steel Factory. Runs on Cloudflare D1. Safe to run again.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL,
  rev INTEGER NOT NULL DEFAULT 0      -- goes up by one with every save
);

-- A phone that is signed in. Only a fingerprint of its key is stored.
CREATE TABLE IF NOT EXISTS tokens (
  hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tokens_user ON tokens(user_id);

-- The newest sign-in code for an email. Only a fingerprint of the code is stored.
CREATE TABLE IF NOT EXISTS codes (
  email TEXT PRIMARY KEY,
  hash TEXT NOT NULL,
  expires INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL
);

-- One row per thing in someone's log: a workout, a weigh-in, the settings. json NULL = deleted.
CREATE TABLE IF NOT EXISTS entries (
  user_id INTEGER NOT NULL,
  key TEXT NOT NULL,
  json TEXT,
  changed INTEGER NOT NULL,           -- when the phone changed it
  rev INTEGER NOT NULL,
  PRIMARY KEY (user_id, key)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS entries_rev ON entries(user_id, rev, key);

-- Daily counters that stop anyone from sending a flood of codes.
CREATE TABLE IF NOT EXISTS hits (
  key TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  day INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
