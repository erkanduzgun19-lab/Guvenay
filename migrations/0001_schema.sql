-- Güvenay PRO V15: yalnızca herkese açık ilan verileri burada saklanır.
-- Müşteri talepleri cihazda kalır; erişimi kontrolsüz API üzerinden sunulmaz.
CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  status TEXT,
  room TEXT,
  price INTEGER,
  m2 REAL,
  location TEXT,
  property_type TEXT,
  lat REAL,
  lon REAL,
  coord_source TEXT,
  map_status TEXT,
  map_checked_at TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  missing_rounds INTEGER NOT NULL DEFAULT 0,
  seen_round INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  changed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_listings_category ON listings(category);
CREATE INDEX IF NOT EXISTS idx_listings_seen ON listings(last_seen);
CREATE INDEX IF NOT EXISTS idx_listings_changed ON listings(changed_at);
CREATE TABLE IF NOT EXISTS price_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 listing_id TEXT NOT NULL,
 old_price INTEGER,
 new_price INTEGER,
 changed_at TEXT NOT NULL,
 FOREIGN KEY (listing_id) REFERENCES listings(id)
);
CREATE INDEX IF NOT EXISTS idx_price_events_when ON price_events(changed_at);
CREATE TABLE IF NOT EXISTS crawl_state (
 category TEXT PRIMARY KEY,
 path TEXT NOT NULL,
 next_page INTEGER NOT NULL DEFAULT 1,
 page_count INTEGER NOT NULL DEFAULT 0,
 expected_count INTEGER NOT NULL DEFAULT 0,
 round_number INTEGER NOT NULL DEFAULT 1,
 completed_rounds INTEGER NOT NULL DEFAULT 0,
 last_attempt TEXT,
 last_success TEXT,
 last_error TEXT,
 retry_after TEXT
);
CREATE TABLE IF NOT EXISTS listing_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK(event_type IN ('new','price','removed','returned')),
  old_price INTEGER,
  new_price INTEGER,
  occurred_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_listing_events_order ON listing_events(id);
CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
