-- Amigo Database Schema

-- Cards table - phrases with SR state
CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY,
  english TEXT NOT NULL,
  spanish TEXT NOT NULL,
  spanish_alt TEXT,
  audio_path TEXT NOT NULL,
  source_messages TEXT NOT NULL DEFAULT '[]', -- JSON array
  contacts TEXT NOT NULL DEFAULT '[]', -- JSON array
  first_seen INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  frequency INTEGER NOT NULL DEFAULT 1,
  interval INTEGER NOT NULL DEFAULT 0,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  due_date INTEGER NOT NULL,
  repetitions INTEGER NOT NULL DEFAULT 0,
  last_review INTEGER,
  status TEXT NOT NULL DEFAULT 'learning' CHECK (status IN ('learning', 'reviewing', 'mastered', 'retired'))
);

-- Index for due cards lookup
CREATE INDEX IF NOT EXISTS idx_cards_due ON cards(due_date, status);
CREATE INDEX IF NOT EXISTS idx_cards_status ON cards(status);

-- Scans table - scan history
CREATE TABLE IF NOT EXISTS scans (
  id TEXT PRIMARY KEY,
  timestamp INTEGER NOT NULL,
  messages_processed INTEGER NOT NULL DEFAULT 0,
  messages_filtered INTEGER NOT NULL DEFAULT 0,
  phrases_extracted INTEGER NOT NULL DEFAULT 0,
  phrases_new INTEGER NOT NULL DEFAULT 0,
  scan_type TEXT NOT NULL CHECK (scan_type IN ('initial', 'expansion', 'scheduled', 'manual'))
);

CREATE INDEX IF NOT EXISTS idx_scans_timestamp ON scans(timestamp);

-- Config table - key-value store for settings
CREATE TABLE IF NOT EXISTS config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Track last processed message to avoid re-processing
CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
