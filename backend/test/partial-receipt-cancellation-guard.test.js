const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-po-cancel-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const suppliers = require('../src/services/supplierService');
const products = require('../src/services/productService');
const purchaseOrders = require('../src/services/purchaseOrderService');
const { ConflictError } = require('../src/utils/errors');

test('partially received purchase orders cannot be cancelled', () => {
  const supplier = suppliers.createSupplier({ name: 'Partial Receipt Supplier' });
  const product = products.createProduct({
    sku: `PO-PARTIAL-${Date.now()}-${Math.random()}`,
    name: 'Partially received item',
    quantity: 0,
    unit_price: 10
  });
  const order = purchaseOrders.createPurchaseOrder({
    supplier_id: supplier.id,
    items: [{ product_id: product.id, quantity_ordered: 5, unit_cost: 8 }]
  });

  db.prepare('UPDATE purchase_order_items SET quantity_received=1 WHERE purchase_order_id=?').run(order.id);

  assert.throws(() => purchaseOrders.cancelPurchaseOrder(order.id), ConflictError);
  assert.equal(purchaseOrders.getOrderOrThrow(order.id).status, 'DRAFT');
});
