const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-price-trend-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/productPriceTrendService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addProduct(suffix) {
  return Number(db.prepare('INSERT INTO products(sku,name,category,quantity,unit_price) VALUES(?,?,?,?,?)')
    .run('PRICE-' + suffix + '-' + Date.now(), 'Price product ' + suffix, 'Price Test', 5, 15).lastInsertRowid);
}

test('calculates net price movement and observed price range', () => {
  const productId = addProduct('UP');
  db.prepare('INSERT INTO product_price_history(product_id,old_price,new_price,change_type,changed_at) VALUES(?,?,?,?,?)')
    .run(productId, 10, 10, 'INITIAL', '2026-01-01 00:00:00');
  db.prepare('INSERT INTO product_price_history(product_id,old_price,new_price,change_type,changed_at) VALUES(?,?,?,?,?)')
    .run(productId, 10, 12, 'UPDATE', '2026-02-01 00:00:00');
  db.prepare('INSERT INTO product_price_history(product_id,old_price,new_price,change_type,changed_at) VALUES(?,?,?,?,?)')
    .run(productId, 12, 15, 'UPDATE', '2026-03-01 00:00:00');
  const result = service.getProductPriceTrend({ product_id: productId });
  assert.equal(result.products[0].starting_price, 10);
  assert.equal(result.products[0].ending_price, 15);
  assert.equal(result.products[0].net_price_change_percent, 50);
  assert.equal(result.products[0].price_range, 5);
  assert.equal(result.products[0].price_change_events, 2);
  assert.equal(result.summary.increased, 1);
});

test('validates date ranges, product and supplier filters', () => {
  assert.throws(() => service.getProductPriceTrend({ from: 'bad' }), ValidationError);
  assert.throws(() => service.getProductPriceTrend({ from: '2026-04-01', to: '2026-03-01' }), ValidationError);
  assert.throws(() => service.getProductPriceTrend({ product_id: 999999 }), NotFoundError);
  assert.throws(() => service.getProductPriceTrend({ supplier_id: -1 }), ValidationError);
  assert.throws(() => service.getProductPriceTrend({ limit: 501 }), ValidationError);
});
