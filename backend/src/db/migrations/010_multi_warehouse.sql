CREATE TABLE IF NOT EXISTS warehouses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  code TEXT NOT NULL COLLATE NOCASE UNIQUE,
  address TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO warehouses(id,name,code,address,is_active)
VALUES(1,'Main Warehouse','MAIN','',1);

ALTER TABLE product_batches
  ADD COLUMN warehouse_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE goods_receipts
  ADD COLUMN warehouse_id INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS warehouse_stock (
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(warehouse_id,product_id)
);

INSERT INTO warehouse_stock(warehouse_id,product_id,quantity)
SELECT warehouse_id,product_id,SUM(quantity_available)
FROM product_batches GROUP BY warehouse_id,product_id
HAVING SUM(quantity_available)>0;

CREATE TRIGGER IF NOT EXISTS trg_product_batches_stock_insert
AFTER INSERT ON product_batches
WHEN NEW.quantity_available>0
BEGIN
  INSERT INTO warehouse_stock(warehouse_id,product_id,quantity)
  VALUES(NEW.warehouse_id,NEW.product_id,NEW.quantity_available)
  ON CONFLICT(warehouse_id,product_id) DO UPDATE SET
    quantity=quantity+NEW.quantity_available,updated_at=CURRENT_TIMESTAMP;
END;

CREATE TRIGGER IF NOT EXISTS trg_product_batches_stock_update
AFTER UPDATE OF quantity_available,warehouse_id,product_id ON product_batches
BEGIN
  UPDATE warehouse_stock SET quantity=quantity-OLD.quantity_available,updated_at=CURRENT_TIMESTAMP
  WHERE warehouse_id=OLD.warehouse_id AND product_id=OLD.product_id;
  DELETE FROM warehouse_stock WHERE warehouse_id=OLD.warehouse_id AND product_id=OLD.product_id AND quantity<=0;
  INSERT INTO warehouse_stock(warehouse_id,product_id,quantity)
  SELECT NEW.warehouse_id,NEW.product_id,NEW.quantity_available WHERE NEW.quantity_available>0
  ON CONFLICT(warehouse_id,product_id) DO UPDATE SET
    quantity=quantity+NEW.quantity_available,updated_at=CURRENT_TIMESTAMP;
END;

CREATE TRIGGER IF NOT EXISTS trg_product_batches_stock_delete
AFTER DELETE ON product_batches
BEGIN
  UPDATE warehouse_stock SET quantity=quantity-OLD.quantity_available,updated_at=CURRENT_TIMESTAMP
  WHERE warehouse_id=OLD.warehouse_id AND product_id=OLD.product_id;
  DELETE FROM warehouse_stock WHERE warehouse_id=OLD.warehouse_id AND product_id=OLD.product_id AND quantity<=0;
END;

CREATE INDEX IF NOT EXISTS idx_product_batches_warehouse
  ON product_batches(warehouse_id,product_id,quantity_available);
CREATE INDEX IF NOT EXISTS idx_warehouse_stock_product
  ON warehouse_stock(product_id,warehouse_id);

CREATE TRIGGER IF NOT EXISTS trg_product_batches_warehouse_insert
BEFORE INSERT ON product_batches
WHEN NOT EXISTS(SELECT 1 FROM warehouses WHERE id=NEW.warehouse_id)
BEGIN
  SELECT RAISE(ABORT,'invalid product batch warehouse_id');
END;

CREATE TRIGGER IF NOT EXISTS trg_product_batches_warehouse_update
BEFORE UPDATE OF warehouse_id ON product_batches
WHEN NOT EXISTS(SELECT 1 FROM warehouses WHERE id=NEW.warehouse_id)
BEGIN
  SELECT RAISE(ABORT,'invalid product batch warehouse_id');
END;

CREATE TRIGGER IF NOT EXISTS trg_goods_receipts_warehouse_insert
BEFORE INSERT ON goods_receipts
WHEN NOT EXISTS(SELECT 1 FROM warehouses WHERE id=NEW.warehouse_id)
BEGIN
  SELECT RAISE(ABORT,'invalid goods receipt warehouse_id');
END;

CREATE TRIGGER IF NOT EXISTS trg_goods_receipts_warehouse_update
BEFORE UPDATE OF warehouse_id ON goods_receipts
WHEN NOT EXISTS(SELECT 1 FROM warehouses WHERE id=NEW.warehouse_id)
BEGIN
  SELECT RAISE(ABORT,'invalid goods receipt warehouse_id');
END;
