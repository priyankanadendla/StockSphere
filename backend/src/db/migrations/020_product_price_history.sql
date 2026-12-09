CREATE TABLE IF NOT EXISTS product_price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  old_price REAL,
  new_price REAL NOT NULL CHECK(new_price >= 0),
  change_type TEXT NOT NULL CHECK(change_type IN ('INITIAL','UPDATE')),
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_product_price_history_product_date
  ON product_price_history(product_id, changed_at DESC);
CREATE TRIGGER IF NOT EXISTS trg_product_price_history_insert
AFTER INSERT ON products
BEGIN
  INSERT INTO product_price_history(product_id, old_price, new_price, change_type)
  VALUES(NEW.id, NULL, NEW.unit_price, 'INITIAL');
END;
CREATE TRIGGER IF NOT EXISTS trg_product_price_history_update
AFTER UPDATE OF unit_price ON products
WHEN OLD.unit_price <> NEW.unit_price
BEGIN
  INSERT INTO product_price_history(product_id, old_price, new_price, change_type)
  VALUES(NEW.id, OLD.unit_price, NEW.unit_price, 'UPDATE');
END;
