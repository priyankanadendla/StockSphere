const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function buildFilters(options = {}) {
  const conditions = [];
  const params = {};
  if (options.category) { conditions.push('p.category=@category'); params.category=String(options.category).trim(); }
  if (options.supplier_id !== undefined) {
    const supplierId=Number(options.supplier_id);
    if(!Number.isSafeInteger(supplierId)||supplierId<=0) throw new ValidationError('Invalid supplier_id');
    if(!db.prepare('SELECT id FROM suppliers WHERE id=?').get(supplierId)) throw new NotFoundError('Supplier not found');
    conditions.push('p.supplier_id=@supplierId');params.supplierId=supplierId;
  }
  return {where:conditions.length?'WHERE '+conditions.join(' AND '):'',params};
}

function getInventoryValuation(options = {}) {
  const {where,params}=buildFilters(options);
  const products=db.prepare(`
    SELECT p.id,p.sku,p.name,p.category,p.quantity,p.unit_price,s.name AS supplier_name,
      COALESCE(SUM(CASE WHEN b.unit_cost>0 THEN b.quantity_available ELSE 0 END),0) AS known_cost_units,
      COALESCE(SUM(CASE WHEN b.unit_cost>0 THEN b.quantity_available*b.unit_cost ELSE 0 END),0) AS cost_value,
      COALESCE(SUM(CASE WHEN b.quantity_available>0 AND b.unit_cost<=0 THEN b.quantity_available ELSE 0 END),0) AS unknown_batch_units
    FROM products p
    LEFT JOIN suppliers s ON s.id=p.supplier_id
    LEFT JOIN product_batches b ON b.product_id=p.id
    ${where}
    GROUP BY p.id ORDER BY p.name COLLATE NOCASE
  `).all(params).map(row=>{
    const unknownCostUnits=Math.max(0,row.quantity-row.known_cost_units);
    return {...row,unknown_cost_units:unknownCostUnits,
      weighted_average_cost:row.known_cost_units?Number((row.cost_value/row.known_cost_units).toFixed(2)):null,
      retail_value:Number((row.quantity*row.unit_price).toFixed(2))};
  });
  const totals=products.reduce((sum,p)=>({
    products:sum.products+1,units:sum.units+p.quantity,known_cost_units:sum.known_cost_units+p.known_cost_units,
    unknown_cost_units:sum.unknown_cost_units+p.unknown_cost_units,
    cost_value:Number((sum.cost_value+p.cost_value).toFixed(2)),
    retail_value:Number((sum.retail_value+p.retail_value).toFixed(2))
  }),{products:0,units:0,known_cost_units:0,unknown_cost_units:0,cost_value:0,retail_value:0});
  return {products,totals,filters:{category:options.category||null,supplier_id:params.supplierId||null}};
}

function getStockAging(options = {}) {
  const {where,params}=buildFilters(options);
  const rows=db.prepare(`
    SELECT b.id,b.product_id,b.batch_number,b.quantity_available,b.unit_cost,b.received_at,b.expiry_date,
      p.sku,p.name AS product_name,p.category,s.name AS supplier_name,
      CAST(julianday('now')-julianday(date(b.received_at)) AS INTEGER) AS age_days
    FROM product_batches b JOIN products p ON p.id=b.product_id
    LEFT JOIN suppliers s ON s.id=p.supplier_id
    ${where ? where + ' AND ' : 'WHERE '}b.quantity_available>0
    ORDER BY age_days DESC,p.name,b.batch_number
  `).all(params);
  const aging=rows.map(row=>({...row,age_bucket:row.age_days<=30?'0-30 days':row.age_days<=60?'31-60 days':row.age_days<=90?'61-90 days':'90+ days'}));
  const buckets=['0-30 days','31-60 days','61-90 days','90+ days'];
  const summary=buckets.map(bucket=>({bucket,batches:aging.filter(x=>x.age_bucket===bucket).length,units:aging.filter(x=>x.age_bucket===bucket).reduce((n,x)=>n+x.quantity_available,0)}));
  return {batches:aging,summary,filters:{category:options.category||null,supplier_id:params.supplierId||null}};
}

module.exports={getInventoryValuation,getStockAging};
