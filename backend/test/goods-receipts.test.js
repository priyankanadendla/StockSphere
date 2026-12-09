const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-goods-receipts-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const productService = require('../src/services/productService');
const supplierService = require('../src/services/supplierService');
const purchaseOrderService = require('../src/services/purchaseOrderService');
const goodsReceiptService = require('../src/services/goodsReceiptService');
const { ValidationError, ConflictError } = require('../src/utils/errors');

function setup(quantity = 10) {
  const supplier = supplierService.createSupplier({name:'Goods Receipt Supplier'});
  const product = productService.createProduct({sku:`GRN-${Date.now()}-${Math.random()}`,name:'Receipt test item',quantity:0,unit_price:15});
  const po = purchaseOrderService.createPurchaseOrder({supplier_id:supplier.id,items:[{product_id:product.id,quantity_ordered:quantity,unit_cost:12.5}]});
  purchaseOrderService.submitPurchaseOrder(po.id);
  return {supplier,product,po};
}

test('partial receipts update stock, batch ledger, PO outstanding quantity and receipt history',()=>{
  const {product,po}=setup(10);
  const item=po.items[0];
  const first=goodsReceiptService.receiveAgainstPurchaseOrder(po.id,{items:[{purchase_order_item_id:item.id,quantity_received:4,batch_number:'LOT-A',expiry_date:'2027-06-30'}]});
  assert.match(first.receipt_number,/^GRN-\d{8}-\d{6}$/);
  assert.equal(first.items[0].quantity_received,4);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity,4);
  assert.equal(db.prepare('SELECT quantity_available FROM product_batches WHERE product_id=? AND batch_number=?').get(product.id,'LOT-A').quantity_available,4);
  assert.equal(purchaseOrderService.getOrderOrThrow(po.id).status,'PARTIALLY_RECEIVED');
  assert.equal(purchaseOrderService.getOrderOrThrow(po.id).items[0].quantity_received,4);
  const second=goodsReceiptService.receiveAgainstPurchaseOrder(po.id,{items:[{purchase_order_item_id:item.id,quantity_received:6,batch_number:'LOT-B',expiry_date:'2027-08-30'}]});
  assert.equal(purchaseOrderService.getOrderOrThrow(po.id).status,'RECEIVED');
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity,10);
  assert.equal(goodsReceiptService.listGoodsReceipts({purchase_order_id:po.id}).goodsReceipts.length,2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM stock_movements WHERE product_id=? AND reason='Goods receipt'").get(product.id).n,2);
  assert.equal(second.items[0].batch_number,'LOT-B');
});

test('receipt rejects draft/cancelled orders, foreign line IDs and over-receipt',()=>{
  const {supplier,product}=setup(3);
  const draft=purchaseOrderService.createPurchaseOrder({supplier_id:supplier.id,items:[{product_id:product.id,quantity_ordered:1,unit_cost:1}]});
  assert.throws(()=>goodsReceiptService.receiveAgainstPurchaseOrder(draft.id,{items:[{purchase_order_item_id:draft.items[0].id,quantity_received:1,batch_number:'DRAFT'}]}),ConflictError);
  assert.throws(()=>goodsReceiptService.receiveAgainstPurchaseOrder(poIdNotFound(),{items:[]}),ValidationError);
  assert.throws(()=>goodsReceiptService.receiveAgainstPurchaseOrder(poIdNotFound(),{items:[]}),ValidationError);
  assert.throws(()=>goodsReceiptService.receiveAgainstPurchaseOrder(draft.id,{items:[{purchase_order_item_id:999999,quantity_received:1,batch_number:'NO'}]}),ConflictError);
  const sent=purchaseOrderService.submitPurchaseOrder(po.id);
  assert.throws(()=>goodsReceiptService.receiveAgainstPurchaseOrder(po.id,{items:[{purchase_order_item_id:sent.items[0].id,quantity_received:4,batch_number:'OVER'}]}),ConflictError);
});

function poIdNotFound(){return 999999;}

test('receipt validates batch, expiry, duplicate line and quantity input before changing stock',()=>{
  const {product,po}=setup(2);
  const item=po.items[0];
  const base={purchase_order_item_id:item.id,quantity_received:1,batch_number:'VALID'};
  assert.throws(()=>goodsReceiptService.receiveAgainstPurchaseOrder(po.id,{items:[{...base,quantity_received:0}]}),ValidationError);
  assert.throws(()=>goodsReceiptService.receiveAgainstPurchaseOrder(po.id,{items:[{...base,batch_number:''}]}),ValidationError);
  assert.throws(()=>goodsReceiptService.receiveAgainstPurchaseOrder(po.id,{items:[{...base,expiry_date:'2020-01-01'}]}),ValidationError);
  assert.throws(()=>goodsReceiptService.receiveAgainstPurchaseOrder(po.id,{items:[base,base]}),ValidationError);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity,0);
});

test('reusing a batch number requires matching expiry, supplier and unit cost',()=>{
  const {product,po}=setup(4);
  const item=po.items[0];
  goodsReceiptService.receiveAgainstPurchaseOrder(po.id,{items:[{purchase_order_item_id:item.id,quantity_received:1,batch_number:'SAME',expiry_date:'2027-07-01'}]});
  assert.throws(()=>goodsReceiptService.receiveAgainstPurchaseOrder(po.id,{items:[{purchase_order_item_id:item.id,quantity_received:1,batch_number:'SAME',expiry_date:'2027-07-02'}]}),ConflictError);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity,1);
});
