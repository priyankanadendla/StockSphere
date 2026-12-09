const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-purchase-orders-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const productService = require('../src/services/productService');
const supplierService = require('../src/services/supplierService');
const poService = require('../src/services/purchaseOrderService');
const { ValidationError, ConflictError } = require('../src/utils/errors');

function setup() {
  const supplier = supplierService.createSupplier({name:'PO Supplier'});
  const product = productService.createProduct({sku:`PO-${Date.now()}-${Math.random()}`,name:'PO test item',quantity:0,unit_price:12});
  return {supplier,product};
}
test('creates draft purchase orders with product snapshots and calculated totals',()=>{
  const {supplier,product}=setup();
  const po=poService.createPurchaseOrder({supplier_id:supplier.id,expected_date:'2027-01-15',notes:'Quarterly replenishment',items:[{product_id:product.id,quantity_ordered:8,unit_cost:11.25}]});
  assert.equal(po.status,'DRAFT');
  assert.match(po.po_number,/^PO-\d{8}-\d{4}$/);
  assert.equal(po.subtotal,90);
  assert.equal(po.items[0].product_sku,product.sku);
  assert.equal(po.items[0].line_total,90);
  productService.updateProduct(product.id,{name:'Renamed later'});
  assert.equal(poService.getOrderOrThrow(po.id).items[0].product_name,'PO test item');
});
test('drafts can be edited and submitted, but submitted orders are immutable',()=>{
  const {supplier,product}=setup();
  const po=poService.createPurchaseOrder({supplier_id:supplier.id,items:[{product_id:product.id,quantity_ordered:2,unit_cost:5}]});
  const updated=poService.updateDraftPurchaseOrder(po.id,{notes:'Updated',items:[{product_id:product.id,quantity_ordered:4,unit_cost:6}]});
  assert.equal(updated.subtotal,24);
  const sent=poService.submitPurchaseOrder(po.id);
  assert.equal(sent.status,'SENT');
  assert.throws(()=>poService.updateDraftPurchaseOrder(po.id,{notes:'not allowed'}),ConflictError);
  assert.throws(()=>poService.submitPurchaseOrder(po.id),ConflictError);
});
test('cancellation is allowed only before any receipt and terminal states cannot be cancelled',()=>{
  const {supplier,product}=setup();
  const po=poService.createPurchaseOrder({supplier_id:supplier.id,items:[{product_id:product.id,quantity_ordered:1,unit_cost:1}]});
  assert.equal(poService.cancelPurchaseOrder(po.id).status,'CANCELLED');
  assert.throws(()=>poService.cancelPurchaseOrder(po.id),ConflictError);
  assert.throws(()=>poService.createPurchaseOrder({supplier_id:supplier.id,items:[{product_id:product.id,quantity_ordered:0,unit_cost:1}]}),ValidationError);
});
test('list filters validate status and supplier',()=>{
  const {supplier,product}=setup();
  poService.createPurchaseOrder({supplier_id:supplier.id,items:[{product_id:product.id,quantity_ordered:3,unit_cost:2}]});
  assert.equal(poService.listPurchaseOrders({status:'DRAFT',supplier_id:supplier.id}).purchaseOrders.length,1);
  assert.throws(()=>poService.listPurchaseOrders({status:'INVALID'}),ValidationError);
  assert.throws(()=>poService.listPurchaseOrders({supplier_id:'bad'}),ValidationError);
});
