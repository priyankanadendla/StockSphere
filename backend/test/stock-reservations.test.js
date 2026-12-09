const os=require('node:os');
const path=require('node:path');
process.env.DB_PATH=path.join(os.tmpdir(),`stocksphere-reservations-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');
const assert=require('node:assert/strict');
const db=require('../src/db');
const products=require('../src/services/productService');
const reservations=require('../src/services/stock-reservationsService');

function setup(){
  const product=products.createProduct({sku:`RSV-${Date.now()}-${Math.random()}`,name:'Reservation test item',quantity:30,unit_price:5});
  return product;
}
function reserve(product,order_reference,expires_at){
  return reservations.create({product_id:product.id,order_reference,quantity:2,expires_at});
}

test('expires only active reservations whose expiry timestamp is due',()=>{
  const product=setup();
  const past=reserve(product,'ORDER-PAST','2000-01-01 00:00:00');
  const future=reserve(product,'ORDER-FUTURE','2999-01-01 00:00:00');
  const noExpiry=reserve(product,'ORDER-NO-EXPIRY',null);
  const released=reserve(product,'ORDER-RELEASED','2000-01-01 00:00:00');
  reservations.updateStatus(released.id,'RELEASED');
  const result=reservations.expireDueReservations();
  assert.equal(result.expired_count,2);
  assert.deepEqual(result.items.map(item=>item.id).sort((a,b)=>a-b),[past.id,released.id-1].filter(id=>id===past.id));
  assert.equal(db.prepare('SELECT status FROM stock_reservations WHERE id=?').get(past.id).status,'EXPIRED');
  assert.equal(db.prepare('SELECT status FROM stock_reservations WHERE id=?').get(future.id).status,'ACTIVE');
  assert.equal(db.prepare('SELECT status FROM stock_reservations WHERE id=?').get(noExpiry.id).status,'ACTIVE');
  assert.equal(db.prepare('SELECT status FROM stock_reservations WHERE id=?').get(released.id).status,'RELEASED');
});

test('expiry is idempotent and reports zero when nothing is due',()=>{
  const product=setup();
  reserve(product,'ORDER-DUE','2000-01-01 00:00:00');
  const first=reservations.expireDueReservations();
  const second=reservations.expireDueReservations();
  assert.equal(first.expired_count,1);
  assert.equal(second.expired_count,0);
  assert.deepEqual(second.items,[]);
});

test('expiry does not change fulfilled reservations',()=>{
  const product=setup();
  const item=reserve(product,'ORDER-FULFILLED','2000-01-01 00:00:00');
  reservations.updateStatus(item.id,'FULFILLED');
  const result=reservations.expireDueReservations();
  assert.equal(result.expired_count,0);
  assert.equal(db.prepare('SELECT status FROM stock_reservations WHERE id=?').get(item.id).status,'FULFILLED');
});
