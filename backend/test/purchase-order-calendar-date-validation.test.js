const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-po-date-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const suppliers = require('../src/services/supplierService');
const products = require('../src/services/productService');
const purchaseOrders = require('../src/services/purchaseOrderService');
const { ValidationError } = require('../src/utils/errors');

function setup() {
  const supplier = suppliers.createSupplier({ name: 'PO Date Supplier' });
  const product = products.createProduct({
    sku: `PO-DATE-${Date.now()}-${Math.random()}`,
    name: 'PO date validation item',
    quantity: 0,
    unit_price: 1
  });
  return { supplier, product };
}

test('purchase orders reject calendar-invalid expected dates', () => {
  const { supplier, product } = setup();

  assert.throws(
    () => purchaseOrders.createPurchaseOrder({
      supplier_id: supplier.id,
      expected_date: '2027-02-29',
      items: [{ product_id: product.id, quantity_ordered: 1, unit_cost: 2 }]
    }),
    ValidationError
  );

  assert.equal(purchaseOrders.listPurchaseOrders().purchaseOrders.length, 0);
});

test('purchase orders accept a valid leap-day expected date', () => {
  const { supplier, product } = setup();

  const order = purchaseOrders.createPurchaseOrder({
    supplier_id: supplier.id,
    expected_date: '2028-02-29',
    items: [{ product_id: product.id, quantity_ordered: 1, unit_cost: 2 }]
  });

  assert.equal(order.expected_date, '2028-02-29');
  assert.equal(order.status, 'DRAFT');
});
