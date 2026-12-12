const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-goods-receipt-filters-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/services/goodsReceiptService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

test('validates receipt IDs and purchase order filters', () => {
  for (const id of [0, -1, 'invalid', 1.5]) {
    assert.throws(() => service.getReceiptOrThrow(id), ValidationError);
  }
  assert.throws(() => service.getReceiptOrThrow(999999), NotFoundError);
  assert.throws(() => service.listGoodsReceipts({ purchase_order_id: 0 }), ValidationError);
  assert.throws(() => service.listGoodsReceipts({ purchase_order_id: 'bad' }), ValidationError);
  assert.throws(() => service.receiveAgainstPurchaseOrder(999999, { items: [] }), NotFoundError);
});