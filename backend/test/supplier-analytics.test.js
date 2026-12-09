const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-supplier-analytics-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const productService = require('../src/services/productService');
const supplierService = require('../src/services/supplierService');
const poService = require('../src/services/purchaseOrderService');
const receiptService = require('../src/services/goodsReceiptService');
const analytics = require('../src/services/supplierAnalyticsService');
const { ValidationError } = require('../src/utils/errors');

test('supplier analytics reflects PO completion, received quantities, spend and delivery reliability',()=>{
  const supplier=supplierService.createSupplier({name:'Analytics supplier'});
  const product=productService.createProduct({sku:`SA-${Date.now()}`,name:'Analytics product',quantity:0,unit_price:20});
  const po=poService.createPurchaseOrder({supplier_id:supplier.id,expected_date:'2027-01-01',items:[{product_id:product.id,quantity_ordered:10,unit_cost:12}]});
  poService.submitPurchaseOrder(po.id);
  receiptService.receiveAgainstPurchaseOrder(po.id,{items:[{purchase_order_item_id:po.items[0].id,quantity_received:4,batch_number:'SA-LOT-1'}]});
  let result=analytics.listSupplierPerformance({supplier_id:supplier.id});
  assert.equal(result.suppliers[0].total_orders,1);
  assert.equal(result.suppliers[0].units_ordered,10);
  assert.equal(result.suppliers[0].units_received,4);
  assert.equal(result.suppliers[0].fulfillment_rate,40);
  assert.equal(result.suppliers[0].ordered_value,120);
  assert.equal(result.suppliers[0].received_value,48);
  receiptService.receiveAgainstPurchaseOrder(po.id,{items:[{purchase_order_item_id:po.items[0].id,quantity_received:6,batch_number:'SA-LOT-2'}]});
  result=analytics.listSupplierPerformance({supplier_id:supplier.id});
  assert.equal(result.suppliers[0].completed_orders,1);
  assert.equal(result.suppliers[0].fulfillment_rate,100);
  assert.equal(result.suppliers[0].on_time_orders,1);
  assert.equal(result.totals.received_value,120);
});

test('supplier analytics validates date ranges and supplier filters',()=>{
  assert.throws(()=>analytics.listSupplierPerformance({from:'bad'}),ValidationError);
  assert.throws(()=>analytics.listSupplierPerformance({from:'2027-02-01',to:'2027-01-01'}),ValidationError);
  assert.throws(()=>analytics.listSupplierPerformance({supplier_id:'abc'}),ValidationError);
  const emptyPeriod=analytics.listSupplierPerformance({from:'2025-01-01',to:'2025-12-31'});
  assert.ok(emptyPeriod.suppliers.every(row=>row.total_orders===0));
});
