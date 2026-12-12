import {useEffect,useState} from 'react';
import {api} from './api';

type Supplier={id:number;name:string};
type Product={id:number;sku:string;name:string;unit_price:number};
type Line={product_id:number;quantity_ordered:number;unit_cost:number};
type Order={id:number;po_number:string;supplier_id:number;supplier_name:string;status:string;order_date:string;expected_date:string|null;notes:string;subtotal:number;line_count?:number;units_ordered?:number;items?:any[]};
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n);

export default function PurchaseOrders({onNotice,onError}:{onNotice:(s:string)=>void;onError:(s:string)=>void}){
 const [orders,setOrders]=useState<Order[]>([]),[suppliers,setSuppliers]=useState<Supplier[]>([]),[products,setProducts]=useState<Product[]>([]);
 const [status,setStatus]=useState(''),[supplierId,setSupplierId]=useState(''),[selected,setSelected]=useState<Order|null>(null);
 const [form,setForm]=useState({supplier_id:'',expected_date:'',notes:''});
 const [lines,setLines]=useState<Line[]>([{product_id:0,quantity_ordered:1,unit_cost:0}]);
 const [busy,setBusy]=useState(false);
 async function load(){try{const [o,s,p]=await Promise.all([api('/purchase-orders'+(status?'?status='+status:'')),api('/suppliers'),api('/products?page=1&pageSize=100')]);setOrders(o.purchaseOrders);setSuppliers(s.suppliers);setProducts(p.products)}catch(e:any){onError(e.message)}}
 useEffect(()=>{load()},[status]);
 async function openOrder(id:number){try{const d=await api('/purchase-orders/'+id);setSelected(d.purchaseOrder)}catch(e:any){onError(e.message)}}
 function updateLine(index:number,key:keyof Line,value:number){setLines(old=>old.map((line,i)=>i===index?{...line,[key]:value}:line))}
 async function create(e:any){e.preventDefault();setBusy(true);try{const valid=lines.filter(l=>l.product_id>0);await api('/purchase-orders',{method:'POST',body:JSON.stringify({...form,supplier_id:Number(form.supplier_id),items:valid})});setForm({supplier_id:'',expected_date:'',notes:''});setLines([{product_id:0,quantity_ordered:1,unit_cost:0}]);onNotice('Draft purchase order created');await load()}catch(e:any){onError(e.message)}finally{setBusy(false)}}
 async function transition(id:number,action:'submit'|'cancel'){try{await api('/purchase-orders/'+id+'/'+action,{method:'POST'});onNotice(action==='submit'?'Purchase order submitted':'Purchase order cancelled');await load();await openOrder(id)}catch(e:any){onError(e.message)}}
 const total=lines.reduce((sum,l)=>sum+Math.max(0,l.quantity_ordered)*Math.max(0,l.unit_cost),0);
 return <div className="purchase-workspace">
  <div className="panel"><div className="panel-head"><div><h2>Create purchase order</h2><p className="muted">Build a supplier order as a draft before submitting it.</p></div></div>
   <form onSubmit={create}>
    <div className="form-grid">
     <label className="field">Supplier<select required value={form.supplier_id} onChange={e=>setForm({...form,supplier_id:e.target.value})}><option value="">Choose supplier</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
     <label className="field">Expected delivery<input type="date" value={form.expected_date} onChange={e=>setForm({...form,expected_date:e.target.value})}/></label>
     <label className="field full-field">Notes<textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
    </div>
    <h3 className="po-subheading">Order lines</h3>
    {lines.map((line,index)=><div className="po-line" key={index}>
     <label className="field">Product<select required value={line.product_id||''} onChange={e=>{const id=Number(e.target.value);const p=products.find(x=>x.id===id);setLines(old=>old.map((l,i)=>i===index?{...l,product_id:id,unit_cost:p?.unit_price||0}:l))}}><option value="">Select product</option>{products.map(p=><option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}</select></label>
     <label className="field">Quantity<input type="number" min="1" step="1" required value={line.quantity_ordered} onChange={e=>updateLine(index,'quantity_ordered',Number(e.target.value))}/></label>
     <label className="field">Unit cost (₹)<input type="number" min="0" step="0.01" required value={line.unit_cost} onChange={e=>updateLine(index,'unit_cost',Number(e.target.value))}/></label>
     <button type="button" className="secondary po-remove" disabled={lines.length===1} onClick={()=>setLines(old=>old.filter((_,i)=>i!==index))}>Remove</button>
    </div>)}
    <div className="po-form-footer"><button type="button" className="secondary" onClick={()=>setLines(old=>[...old,{product_id:0,quantity_ordered:1,unit_cost:0}])}>+ Add line</button><strong>Estimated subtotal: {money(total)}</strong><button className="primary" disabled={busy}>{busy?'Creating...':'Create draft PO'}</button></div>
   </form>
  </div>
  <div className="panel"><div className="panel-head"><div><h2>Purchase orders</h2><p className="muted">{orders.length} orders</p></div><select className="batch-filter" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{['DRAFT','SENT','PARTIALLY_RECEIVED','RECEIVED','CANCELLED'].map(s=><option key={s}>{s}</option>)}</select></div>
   <div className="table-wrap"><table><thead><tr><th>PO NUMBER</th><th>SUPPLIER</th><th>ORDER DATE</th><th>LINES</th><th>SUBTOTAL</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td><b>{o.po_number}</b></td><td>{o.supplier_name}</td><td>{o.order_date}</td><td>{o.line_count||0}</td><td>{money(o.subtotal)}</td><td><span className={'pill '+(o.status==='RECEIVED'?'good':o.status==='CANCELLED'?'low':'warn')}>{o.status.replace('_',' ')}</span></td><td><button className="text-btn" onClick={()=>openOrder(o.id)}>View details</button></td></tr>)}</tbody></table>{!orders.length&&<div className="empty">No purchase orders found.</div>}</div>
  </div>
  {selected&&<div className="panel"><div className="panel-head"><div><h2>{selected.po_number}</h2><p className="muted">{selected.supplier_name} · {selected.status}</p></div><button className="secondary" onClick={()=>setSelected(null)}>Close</button></div>
   <p className="muted">Order date: {selected.order_date} · Expected: {selected.expected_date||'Not specified'}</p>
   <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>ORDERED</th><th>UNIT COST</th><th>LINE TOTAL</th></tr></thead><tbody>{(selected.items||[]).map(item=><tr key={item.id}><td><b>{item.product_name}</b><small>{item.product_sku}</small></td><td>{item.quantity_ordered}</td><td>{money(item.unit_cost)}</td><td>{money(item.line_total)}</td></tr>)}</tbody></table></div>
   <div className="po-form-footer"><strong>Subtotal: {money(selected.subtotal)}</strong><div className="actions">{selected.status==='DRAFT'&&<><button className="secondary" onClick={()=>transition(selected.id,'cancel')}>Cancel draft</button><button className="primary" onClick={()=>transition(selected.id,'submit')}>Submit purchase order</button></>}{selected.status==='SENT'&&<button className="secondary" onClick={()=>transition(selected.id,'cancel')}>Cancel order</button>}</div></div>
  </div>}
 </div>
}
