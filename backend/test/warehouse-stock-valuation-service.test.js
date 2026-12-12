const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-warehouse-valuation-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/warehouseStockValuationService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

test('values warehouse stock from batch cost and current product retail price', () => {
  const warehouse = db.prepare('INSERT INTO warehouses(name,code) VALUES(?,?)').run('Valuation Warehouse', 'VAL');
  const product = db.prepare('INSERT INTO products(sku,name,category,quantity,unit_price) VALUES(?,?,?,?,?)')
    .run('WH-VAL-' + Date.now(), 'Warehouse valuation product', 'Warehouse Test', 10, 12);
  db.prepare('INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,unit_cost,warehouse_id) VALUES(?,?,?,?,?,?)')
    .run(Number(product.lastInsertRowid), 'VAL-KNOWN-' + Date.now(), 6, 6, 5, 1);
  db.prepare('INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,unit_cost,warehouse_id) VALUES(?,?,?,?,?,?)')
    .run(Number(product.lastInsertRowid), 'VAL-UNKNOWN-' + Date.now(), 4, 4, 0, Number(warehouse.lastInsertRowid));
  const main = service.getWarehouseStockValuation({ warehouse_id: 1 });
  const other = service.getWarehouseStockValuation({ warehouse_id: Number(warehouse.lastInsertRowid) });
  assert.equal(main.summary.cost_value, 30);
  assert.equal(main.summary.known_cost_units, 6);
  assert.equal(other.summary.unknown_cost_units, 4);
  assert.equal(other.summary.retail_value, 48);
});

test('validates warehouse/product filters and pagination', () => {
  assert.throws(() => service.getWarehouseStockValuation({ warehouse_id: 999999 }), NotFoundError);
  assert.throws(() => service.getWarehouseStockValuation({ product_id: -1 }), ValidationError);
  assert.throws(() => service.getWarehouseStockValuation({ limit: 0 }), ValidationError);
});
