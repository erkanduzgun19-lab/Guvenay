CREATE TABLE IF NOT EXISTS listing_presence (
 listing_id TEXT PRIMARY KEY,
 status TEXT NOT NULL DEFAULT 'unchecked',
 checked_at TEXT,
 good_at TEXT,
 reason TEXT,
 http_status INTEGER,
 FOREIGN KEY(listing_id) REFERENCES listings(id)
);
CREATE INDEX IF NOT EXISTS idx_presence_checked ON listing_presence(checked_at);
CREATE INDEX IF NOT EXISTS idx_presence_good ON listing_presence(status,good_at);
