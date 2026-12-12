import {useEffect,useState} from 'react';
import {api} from './api';

type Product={id:number;sku:string;name:string;quantity:number};
type Reservation={id:number;product_id:number;order_reference:string;quantity:number;status:string;expires_at:string|null;created_at:string;sku?:string;product_name?:string};

export default function StockReservations({onNotice,onError}:{onNotice:(s:string)=>void;onError:(s:string)=>void}){
 const [items,setItems]=useState<Reservation[]>([]);
 const [products,setProducts]=useState<Product[]>([]);
 const [productId,setProductId]=useState('');
 const [reference,setReference]=useState('');
 const [quantity,setQuantity]=useState('1');
 const [expiresAt,setExpiresAt]=useState('');
 const [busy,setBusy]=useState(false);
 async function load(){
  try{const [r,p]=await Promise.all([api('/stock-reservations'),api('/products?page=1&pageSize=100')]);setItems(r.items||[]);setProducts(p.products||[])}
  catch(e:any){onError(e.message)}
 }
 useEffect(()=>{load()},[]);
 async function create(e:any){
  e.preventDefault();setBusy(true);
  try{await api('/stock-reservations',{method:'POST',body:JSON.stringify({product_id:Number(productId),order_reference:reference.trim(),quantity:Number(quantity),expires_at:expiresAt?new Date(expiresAt).toISOString():null})});setProductId('');setReference('');setQuantity('1');setExpiresAt('');onNotice('Stock reservation created');await load()}
  catch(e:any){onError(e.message)}finally{setBusy(false)}
 }
 async function update(item:Reservation,status:string){
  try{await api('/stock-reservations/'+item.id+'/status',{method:'PATCH',body:JSON.stringify({status})});onNotice('Reservation '+status.toLowerCase());await load()}
  catch(e:any){onError(e.message)}
 }
 async function expireDue(){
  setBusy(true);
  try{const result=await api('/stock-reservations/expire-due',{method:'POST'});onNotice((result.expired_count||0)+' expired reservations processed');await load()}
  catch(e:any){onError(e.message)}finally{setBusy(false)}
 }
 const active=items.filter(x=>x.status==='ACTIVE').length;
 const reserved=items.filter(x=>x.status==='ACTIVE').reduce((sum,x)=>sum+x.quantity,0);
 return <div className="purchase-workspace">
  <div className="stat-grid"><div className="stat-card"><span>Active reservations</span><strong>{active}</strong></div><div className="stat-card"><span>Units reserved</span><strong>{reserved}</strong></div><div className="stat-card"><span>Total records</span><strong>{items.length}</strong></div></div>
  <div className="panel"><div className="panel-head"><div><h2>Reserve inventory</h2><p className="muted">Hold available stock for a customer order. Active reservations reduce unreserved availability.</p></div></div>
   <form className="alert-rule-form" onSubmit={create}>
    <label className="field">Product<select required value={productId} onChange={e=>setProductId(e.target.value)}><option value="">Choose product</option>{products.map(p=><option key={p.id} value={p.id}>{p.sku} — {p.name} ({p.quantity} units)</option>)}</select></label>
    <label className="field">Order reference<input required maxLength={100} value={reference} onChange={e=>setReference(e.target.value)} placeholder="e.g. SO-1042"/></label>
    <label className="field">Quantity<input required type="number" min="1" step="1" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
    <label className="field">Expires at (optional)<input type="datetime-local" value={expiresAt} onChange={e=>setExpiresAt(e.target.value)}/></label>
    <button className="primary" disabled={busy||!productId||!reference.trim()}>{busy?'Processing...':'Create reservation'}</button>
   </form>
  </div>
  <div className="panel"><div className="panel-head"><div><h2>Reservation register</h2><p className="muted">Manage active holds and track fulfilled, released or expired stock.</p></div><button className="secondary" onClick={expireDue} disabled={busy}>Expire due reservations</button></div>
   <div className="table-wrap"><table><thead><tr><th>ORDER REFERENCE</th><th>PRODUCT</th><th>QUANTITY</th><th>EXPIRES</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{items.map(item=><tr key={item.id}><td><b>{item.order_reference}</b><small>Reservation #{item.id}</small></td><td><b>{item.product_name||'Product #'+item.product_id}</b><small>{item.sku||''}</small></td><td>{item.quantity}</td><td>{item.expires_at?new Date(item.expires_at).toLocaleString():'No expiry'}</td><td><span className={'pill '+(item.status==='ACTIVE'?'good':'')}>{item.status}</span></td><td>{item.status==='ACTIVE'&&<><button className="text-btn" onClick={()=>update(item,'FULFILLED')}>Fulfill</button> <button className="text-btn" onClick={()=>update(item,'RELEASED')}>Release</button></>}</td></tr>)}</tbody></table>{!items.length&&<div className="empty">No stock reservations yet.</div>}</div>
  </div>
 </div>
}
