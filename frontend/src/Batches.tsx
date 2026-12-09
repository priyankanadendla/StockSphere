import {useEffect,useState} from 'react';
import {api} from './api';

type Product={id:number;sku:string;name:string;quantity:number};
type Supplier={id:number;name:string};
type Warehouse={id:number;name:string;code:string};
type Batch={id:number;product_id:number;sku:string;product_name:string;batch_number:string;quantity_received:number;quantity_available:number;manufacture_date:string|null;expiry_date:string|null;supplier_name:string|null;warehouse_name?:string;unit_cost:number;expiry_status:string};
type Summary={total_batches:number;expired_batches:number;expiring_soon_batches:number;units_in_batches:number};

const blank={product_id:'',batch_number:'',quantity:'',manufacture_date:'',expiry_date:'',supplier_id:'',unit_cost:'0',warehouse_id:'1'};
export default function Batches({onNotice,onError}:{onNotice:(message:string)=>void;onError:(message:string)=>void}){
 const [products,setProducts]=useState<Product[]>([]);
 const [suppliers,setSuppliers]=useState<Supplier[]>([]);
 const [warehouses,setWarehouses]=useState<Warehouse[]>([]);
 const [batches,setBatches]=useState<Batch[]>([]);
 const [summary,setSummary]=useState<Summary>({total_batches:0,expired_batches:0,expiring_soon_batches:0,units_in_batches:0});
 const [status,setStatus]=useState('');
 const [form,setForm]=useState<any>(blank);
 const [busy,setBusy]=useState(false);
 const [quantities,setQuantities]=useState<Record<number,string>>({});
 const [reasons,setReasons]=useState<Record<number,string>>({});
 async function load(){
  try{
   const [batchData,productData,supplierData,warehouseData]=await Promise.all([api('/batches'+(status?'?status='+status:'')),api('/products?page=1&pageSize=100'),api('/suppliers'),api('/warehouses')]);
   setBatches(batchData.batches);setSummary(batchData.summary);setProducts(productData.products);setSuppliers(supplierData.suppliers);setWarehouses(warehouseData.warehouses);
  }catch(e:any){onError(e.message)}
 }
 useEffect(()=>{load()},[status]);
 async function receive(e:any){
  e.preventDefault();setBusy(true);
  try{
   await api('/batches',{method:'POST',body:JSON.stringify({...form,product_id:Number(form.product_id),quantity:Number(form.quantity),unit_cost:Number(form.unit_cost),supplier_id:form.supplier_id?Number(form.supplier_id):null,warehouse_id:Number(form.warehouse_id||1),manufacture_date:form.manufacture_date||null})});
   setForm(blank);await load();onNotice('Batch received and product stock updated.');
  }catch(e:any){onError(e.message)}finally{setBusy(false)}
 }
 async function issue(batch:Batch){
  const quantity=Number(quantities[batch.id]||1);if(!Number.isSafeInteger(quantity)||quantity<=0){onError('Enter a positive whole issue quantity');return}
  setBusy(true);try{await api('/batches/'+batch.id+'/issue',{method:'POST',body:JSON.stringify({quantity,note:'Issued from batch management'})});await load();onNotice('Batch stock issued successfully.')}catch(e:any){onError(e.message)}finally{setBusy(false)}
 }
 async function dispose(batch:Batch){
  const quantity=Number(quantities[batch.id]||1);const reason=reasons[batch.id]||'DAMAGED';
  if(!Number.isSafeInteger(quantity)||quantity<=0){onError('Enter a positive whole disposal quantity');return}
  if(!confirm('Dispose '+quantity+' unit(s) from '+batch.batch_number+' as '+reason+'?'))return;
  setBusy(true);try{await api('/batches/'+batch.id+'/dispose',{method:'POST',body:JSON.stringify({quantity,reason,note:'Disposed from batch management'})});await load();onNotice('Batch stock disposed and movement recorded.')}catch(e:any){onError(e.message)}finally{setBusy(false)}
 }
 const statusClass=(value:string)=>value==='EXPIRED'?'low':value==='EXPIRING_SOON'?'warn':value==='ACTIVE'?'good':'';
 return <div className="batch-workspace">
  <div className="stat-grid">
   <div className="stat-card"><p>Total batches</p><strong>{summary.total_batches}</strong></div>
   <div className="stat-card"><p>Units in batches</p><strong>{summary.units_in_batches}</strong></div>
   <div className="stat-card"><p>Expiring soon (30 days)</p><strong className="warning-text">{summary.expiring_soon_batches}</strong></div>
   <div className="stat-card"><p>Expired batches</p><strong className="negative">{summary.expired_batches}</strong></div>
  </div>
  <div className="panel">
   <div className="panel-head"><div><h2>Receive a new batch</h2><p className="muted">Record lot number, received units, expiry and supplier details.</p></div></div>
   <form className="batch-form" onSubmit={receive}>
    <label className="field">Product<select required value={form.product_id} onChange={e=>setForm({...form,product_id:e.target.value})}><option value="">Select product</option>{products.map(p=><option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}</select></label>
    <label className="field">Batch / lot number<input required maxLength={80} value={form.batch_number} onChange={e=>setForm({...form,batch_number:e.target.value})} placeholder="LOT-2026-001"/></label>
    <label className="field">Quantity received<input required type="number" min="1" step="1" value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></label>
    <label className="field">Expiry date<input required type="date" value={form.expiry_date} onChange={e=>setForm({...form,expiry_date:e.target.value})}/></label>
    <label className="field">Manufacture date<input type="date" value={form.manufacture_date} onChange={e=>setForm({...form,manufacture_date:e.target.value})}/></label>
    <label className="field">Warehouse<select required value={form.warehouse_id} onChange={e=>setForm({...form,warehouse_id:e.target.value})}>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}</select></label>
    <label className="field">Supplier<select value={form.supplier_id} onChange={e=>setForm({...form,supplier_id:e.target.value})}><option value="">No supplier</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label className="field">Unit cost (₹)<input type="number" min="0" step="0.01" value={form.unit_cost} onChange={e=>setForm({...form,unit_cost:e.target.value})}/></label>
    <div className="batch-form-submit"><button className="primary" disabled={busy||!form.product_id||!form.batch_number||!form.quantity||!form.expiry_date}>{busy?'Saving...':'Receive batch'}</button></div>
   </form>
  </div>
  <div className="panel">
   <div className="panel-head"><div><h2>Batch register</h2><p className="muted">Expiry is calculated from the batch expiry date. Legacy stock is marked as unknown expiry.</p></div><select className="batch-filter" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All batches</option><option value="ACTIVE">Active</option><option value="EXPIRING_SOON">Expiring soon</option><option value="EXPIRED">Expired</option><option value="UNKNOWN">Unknown expiry</option><option value="DEPLETED">Depleted</option></select></div>
   <div className="table-wrap"><table><thead><tr><th>PRODUCT / SKU</th><th>WAREHOUSE</th><th>BATCH</th><th>AVAILABLE</th><th>EXPIRY</th><th>SUPPLIER</th><th>STATUS</th><th>STOCK ACTIONS</th></tr></thead><tbody>
    {batches.map(batch=><tr key={batch.id}><td><b>{batch.product_name}</b><small>{batch.sku}</small></td><td>{batch.warehouse_name||'Main Warehouse'}</td><td><b>{batch.batch_number}</b><small>Received: {batch.quantity_received}</small></td><td>{batch.quantity_available}</td><td>{batch.expiry_date||'Unknown'}</td><td>{batch.supplier_name||'—'}</td><td><span className={'pill '+statusClass(batch.expiry_status)}>{batch.expiry_status.replace('_',' ')}</span></td><td><div className="batch-actions"><input aria-label={'Quantity for '+batch.batch_number} type="number" min="1" max={batch.quantity_available} step="1" value={quantities[batch.id]??'1'} onChange={e=>setQuantities(old=>({...old,[batch.id]:e.target.value}))} disabled={!batch.quantity_available}/><button className="secondary" disabled={busy||!batch.quantity_available||batch.expiry_status==='EXPIRED'} onClick={()=>issue(batch)}>Issue</button><select aria-label="Disposal reason" value={reasons[batch.id]??(batch.expiry_status==='EXPIRED'?'EXPIRED':'DAMAGED')} onChange={e=>setReasons(old=>({...old,[batch.id]:e.target.value}))} disabled={!batch.quantity_available}><option value="DAMAGED">Damaged</option><option value="RECALLED">Recalled</option>{batch.expiry_status==='EXPIRED'&&<option value="EXPIRED">Expired</option>}</select><button className="text-btn" disabled={busy||!batch.quantity_available} onClick={()=>dispose(batch)}>Dispose</button></div></td></tr>)}
   </tbody></table>{!batches.length&&<div className="empty">No batches match this filter.</div>}</div>
  </div>
 </div>;
}
