CREATE TABLE IF NOT EXISTS low_stock_alert_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE,
  threshold_quantity INTEGER CHECK(threshold_quantity IS NULL OR threshold_quantity >= 0),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  below_threshold INTEGER NOT NULL DEFAULT 0 CHECK(below_threshold IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS low_stock_alert_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_id INTEGER NOT NULL REFERENCES low_stock_alert_rules(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity_at_trigger INTEGER NOT NULL CHECK(quantity_at_trigger >= 0),
  threshold_quantity INTEGER NOT NULL CHECK(threshold_quantity >= 0),
  status TEXT NOT NULL DEFAULT 'UNREAD' CHECK(status IN ('UNREAD','ACKNOWLEDGED')),
  triggered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  acknowledged_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_low_stock_alert_events_status_date
  ON low_stock_alert_events(status, triggered_at DESC);
CREATE INDEX IF NOT EXISTS idx_low_stock_alert_events_product
  ON low_stock_alert_events(product_id, triggered_at DESC);
