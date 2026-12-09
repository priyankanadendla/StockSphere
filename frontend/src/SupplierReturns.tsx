import {useEffect,useState} from 'react';
import {api} from './api';

type ReturnItem={id:number;supplier_id:number;product_id:number;quantity:number;reason:string;status:string;reference:string;created_at:string;updated_at:string;supplier_name:string;product_name:string;sku:string};
type Option={id:number;name:string;sku?:string};
const nextStatus:Record<string,string[]>={REQUESTED:['APPROVED','REJECTED'],APPROVED:['SHIPPED','REJECTED'],SHIPPED:['CLOSED'],REJECTED:[],CLOSED:[]};
const dateLabel=(value:string)=>new Date(value+'Z').toLocaleString();

export default function SupplierReturns({onNotice,onError}:{onNotice:(s:string)=>void;onError:(s:string)=>void}){
 const [items,setItems]=useState<ReturnItem[]>([]);
 const [suppliers,setSuppliers]=useState<Option[]>([]);
 const [products,setProducts]=useState<Option[]>([]);
 const [busy,setBusy]=useState(false);
 const [form,setForm]=useState({supplier_id:'',product_id:'',quantity:'1',reason:'',reference:''});
 async function load(){
  try{
   const [r,s,p]=await Promise.all([api('/supplier-returns'),api('/suppliers'),api('/products?page=1&pageSize=100')]);
   setItems(r.returns||[]);setSuppliers(s.suppliers||[]);setProducts(p.products||[]);
  }catch(e:any){onError(e.message)}
 }
 useEffect(()=>{load()},[]);
 async function create(e:any){
  e.preventDefault();setBusy(true);
  try{
   await api('/supplier-returns',{method:'POST',body:JSON.stringify({...form,supplier_id:Number(form.supplier_id),product_id:Number(form.product_id),quantity:Number(form.quantity)})});
   setForm({supplier_id:'',product_id:'',quantity:'1',reason:'',reference:''});onNotice('Supplier return request created');await load();
  }catch(e:any){onError(e.message)}finally{setBusy(false)}
 }
 async function changeStatus(id:number,status:string){
  try{await api('/supplier-returns/'+id+'/status',{method:'PATCH',body:JSON.stringify({status})});onNotice('Return status updated');await load()}
  catch(e:any){onError(e.message)}
 }
 const counts=['REQUESTED','APPROVED','SHIPPED','REJECTED','CLOSED'].map(status=>({status,count:items.filter(x=>x.status===status).length}));
 return <div className="panel">
  <div className="panel-head"><div><h2>Supplier return authorizations</h2><p className="muted">Create return requests and track each approval and dispatch stage.</p></div><button className="secondary" onClick={load}>Refresh</button></div>
  <div className="health-row">{counts.map(x=><div key={x.status}><b>{x.count}</b><small>{x.status}</small></div>)}</div>
  <form className="form-grid" onSubmit={create}>
   <label className="field">Supplier<select required value={form.supplier_id} onChange={e=>setForm({...form,supplier_id:e.target.value})}><option value="">Select supplier</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <label className="field">Product<select required value={form.product_id} onChange={e=>setForm({...form,product_id:e.target.value})}><option value="">Select product</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}{p.sku?' ('+p.sku+')':''}</option>)}</select></label>
   <label className="field">Quantity<input type="number" min="1" step="1" required value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></label>
   <label className="field">Reference (optional)<input maxLength={100} value={form.reference} placeholder="Auto-generated if blank" onChange={e=>setForm({...form,reference:e.target.value})}/></label>
   <label className="field full-field">Return reason<textarea required maxLength={500} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})} placeholder="Describe the defect, damage, or return reason"/></label>
   <div className="full-field"><button className="primary" disabled={busy||!suppliers.length||!products.length}>{busy?'Creating...':'Create return request'}</button></div>
  </form>
  <div className="table-wrap"><table><thead><tr><th>REFERENCE</th><th>SUPPLIER</th><th>PRODUCT</th><th>QTY</th><th>REASON</th><th>STATUS</th><th>CREATED</th><th>NEXT ACTION</th></tr></thead><tbody>
   {items.map(item=><tr key={item.id}><td><b>{item.reference}</b></td><td>{item.supplier_name}</td><td>{item.product_name}<small>{item.sku}</small></td><td>{item.quantity}</td><td>{item.reason}</td><td><span className={'pill '+(['CLOSED','APPROVED'].includes(item.status)?'good':item.status==='REJECTED'?'low':'')}>{item.status}</span></td><td>{dateLabel(item.created_at)}</td><td><div className="row-actions">{(nextStatus[item.status]||[]).map(status=><button key={status} className="secondary" title={'Mark '+status.toLowerCase()} onClick={()=>changeStatus(item.id,status)}>{status}</button>)}</div></td></tr>)}
  </tbody></table>{!items.length&&<div className="empty">No supplier returns yet. Create the first return request above.</div>}</div>
 </div>;
}
