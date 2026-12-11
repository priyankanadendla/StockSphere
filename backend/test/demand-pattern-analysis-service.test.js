const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-demand-pattern-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/demandPatternAnalysisService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addProduct(suffix) {
  return Number(db.prepare('INSERT INTO products(sku,name,category,quantity,unit_price) VALUES(?,?,?,?,?)')
    .run('DP-' + suffix + '-' + Date.now(), 'Demand product ' + suffix, (suffix === 'NONE' ? 'No History' : 'Demand Test'), 20, 3).lastInsertRowid);
}
function addOutbound(productId, units, daysAgo) {
  db.prepare('INSERT INTO stock_movements(product_id,change_amount,reason,created_at) VALUES(?,?,?,datetime("now",?))')
    .run(productId, -units, 'Sale', '-' + daysAgo + ' days');
}

test('includes zero-demand days when classifying variability', () => {
  const stable = addProduct('STABLE');
  const intermittent = addProduct('INTERMITTENT');
  for (let day = 1; day <= 30; day += 1) addOutbound(stable, 2, day);
  addOutbound(intermittent, 20, 2);
  const result = service.getDemandPatternAnalysis({ history_days: 30, category: 'Demand Test' });
  const byId = new Map(result.products.map((product) => [product.product_id, product]));
  assert.equal(byId.get(stable).pattern, 'STABLE');
  assert.equal(byId.get(intermittent).pattern, 'INTERMITTENT');
  assert.equal(byId.get(intermittent).zero_demand_days, 29);
  assert.equal(byId.get(stable).average_daily_demand, 2);
});

test('returns an explicit no-history state and validates filters', () => {
  addProduct('NONE');
  const result = service.getDemandPatternAnalysis({ history_days: 7, category: 'No History' });
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].pattern, 'NO_OUTBOUND_HISTORY');
  assert.equal(result.summary.products, 1);
  assert.throws(() => service.getDemandPatternAnalysis({ history_days: 2 }), ValidationError);
  assert.throws(() => service.getDemandPatternAnalysis({ product_id: 999999 }), NotFoundError);
  assert.throws(() => service.getDemandPatternAnalysis({ supplier_id: -1 }), ValidationError);
});
