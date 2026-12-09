CREATE TABLE IF NOT EXISTS product_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  batch_number TEXT NOT NULL,
  quantity_received INTEGER NOT NULL CHECK(quantity_received > 0),
  quantity_available INTEGER NOT NULL CHECK(quantity_available >= 0 AND quantity_available <= quantity_received),
  manufacture_date TEXT,
  expiry_date TEXT,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  unit_cost REAL NOT NULL DEFAULT 0 CHECK(unit_cost >= 0),
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(product_id, batch_number)
);

CREATE INDEX IF NOT EXISTS idx_product_batches_product_available
  ON product_batches(product_id, quantity_available, expiry_date);
CREATE INDEX IF NOT EXISTS idx_product_batches_expiry
  ON product_batches(expiry_date, quantity_available);

-- Existing inventory predates lot tracking. Preserve its quantity in a clearly
-- marked legacy lot with unknown expiry instead of inventing expiry dates.
INSERT OR IGNORE INTO product_batches(
  product_id, batch_number, quantity_received, quantity_available,
  expiry_date, unit_cost, received_at
)
SELECT id, 'LEGACY-' || sku, CASE WHEN quantity > 0 THEN quantity ELSE 1 END,
  quantity, NULL, unit_price, created_at
FROM products;
