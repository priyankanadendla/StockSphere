CREATE TABLE IF NOT EXISTS cycle_counts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'IN_PROGRESS'
    CHECK(status IN ('IN_PROGRESS', 'RECONCILED', 'CANCELLED')),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reconciled_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS cycle_count_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cycle_count_id INTEGER NOT NULL REFERENCES cycle_counts(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  expected_quantity INTEGER NOT NULL CHECK(expected_quantity >= 0),
  counted_quantity INTEGER CHECK(counted_quantity IS NULL OR counted_quantity >= 0),
  variance INTEGER GENERATED ALWAYS AS (
    CASE WHEN counted_quantity IS NULL THEN NULL ELSE counted_quantity - expected_quantity END
  ) VIRTUAL,
  counted_at TEXT,
  UNIQUE(cycle_count_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_cycle_counts_status_created
  ON cycle_counts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cycle_count_items_count
  ON cycle_count_items(cycle_count_id, id);
CREATE INDEX IF NOT EXISTS idx_cycle_count_items_product
  ON cycle_count_items(product_id);
