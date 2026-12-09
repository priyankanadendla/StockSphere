import {useEffect,useState} from 'react';
import {api} from './api';
type Supplier={id:number;name:string};
type ValuationRow={id:number;sku:string;name:string;category:string;quantity:number;known_cost_units:number;unknown_cost_units:number;cost_value:number;weighted_average_cost:number|null;retail_value:number;supplier_name:string|null};
type AgingRow={id:number;batch_number:string;sku:string;product_name:string;quantity_available:number;age_days:number;age_bucket:string;expiry_date:string|null};
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n);
export default function InventoryReports({onError}:{onError:(s:string)=>void}){
 const [valuation,setValuation]=useState<ValuationRow[]>([]),[aging,setAging]=useState<AgingRow[]>([]),[totals,setTotals]=useState<any>({}),[buckets,setBuckets]=useState<any[]>([]),[suppliers,setSuppliers]=useState<Supplier[]>([]);
 const [category,setCategory]=useState(''),[supplierId,setSupplierId]=useState('');
 async function load(){
  try{const q=new URLSearchParams();if(category.trim())q.set('category',category.trim());if(supplierId)q.set('supplier_id',supplierId);const suffix=q.toString()?'?'+q.toString():'';
   const [v,a,s]=await Promise.all([api('/reports/inventory-valuation'+suffix),api('/reports/stock-aging'+suffix),api('/suppliers')]);
   setValuation(v.products);setTotals(v.totals);setAging(a.batches);setBuckets(a.summary);setSuppliers(s.suppliers);
  }catch(e:any){onError(e.message)}
 }
 useEffect(()=>{load()},[]);
 return <div className="purchase-workspace">
  <div className="panel"><div className="panel-head"><div><h2>Inventory valuation</h2><p className="muted">Known purchase cost is separated from legacy stock with unknown cost.</p></div><button className="secondary" onClick={load}>Apply filters</button></div>
   <div className="inventory-report-filters"><label className="field">Category<input value={category} onChange={e=>setCategory(e.target.value)} placeholder="All categories"/></label><label className="field">Supplier<select value={supplierId} onChange={e=>setSupplierId(e.target.value)}><option value="">All suppliers</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>
   <div className="stat-grid"><div className="stat-card"><p>On-hand units</p><strong>{totals.units||0}</strong></div><div className="stat-card"><p>Known cost value</p><strong>{money(totals.cost_value||0)}</strong></div><div className="stat-card"><p>Unknown-cost units</p><strong>{totals.unknown_cost_units||0}</strong></div><div className="stat-card"><p>Retail value</p><strong>{money(totals.retail_value||0)}</strong></div></div>
   <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>ON HAND</th><th>KNOWN COST UNITS</th><th>AVG COST</th><th>COST VALUE</th><th>UNKNOWN COST</th><th>RETAIL VALUE</th></tr></thead><tbody>{valuation.map(p=><tr key={p.id}><td><b>{p.name}</b><small>{p.sku} · {p.category}</small></td><td>{p.quantity}</td><td>{p.known_cost_units}</td><td>{p.weighted_average_cost===null?'Unknown':money(p.weighted_average_cost)}</td><td>{money(p.cost_value)}</td><td>{p.unknown_cost_units}</td><td>{money(p.retail_value)}</td></tr>)}</tbody></table>{!valuation.length&&<div className="empty">No inventory matches these filters.</div>}</div>
  </div>
  <div className="panel"><div className="panel-head"><div><h2>Stock aging</h2><p className="muted">Age is measured from each batch's recorded receipt date.</p></div></div>
   <div className="stat-grid">{buckets.map(b=><div className="stat-card" key={b.bucket}><p>{b.bucket}</p><strong>{b.units} units</strong><small>{b.batches} batches</small></div>)}</div>
   <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>BATCH</th><th>QUANTITY</th><th>AGE</th><th>AGE BUCKET</th><th>EXPIRY</th></tr></thead><tbody>{aging.map(b=><tr key={b.id}><td><b>{b.product_name}</b><small>{b.sku}</small></td><td>{b.batch_number}</td><td>{b.quantity_available}</td><td>{b.age_days} days</td><td>{b.age_bucket}</td><td>{b.expiry_date||'Unknown'}</td></tr>)}</tbody></table>{!aging.length&&<div className="empty">No positive batch balances found.</div>}</div>
  </div>
 </div>
}
