import {useEffect,useState} from 'react';
import {api} from './api';
type Supplier={id:number;name:string};
type Row={supplier_id:number;name:string;company:string;total_orders:number;completed_orders:number;cancelled_orders:number;ordered_value:number;received_value:number;units_ordered:number;units_received:number;fulfillment_rate:number;on_time_rate:number|null;overdue_orders:number;on_time_orders:number;late_completed_orders:number};
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n);
export default function SupplierAnalytics({onError}:{onError:(s:string)=>void}){
 const [rows,setRows]=useState<Row[]>([]),[totals,setTotals]=useState<any>({}),[suppliers,setSuppliers]=useState<Supplier[]>([]),[from,setFrom]=useState(''),[to,setTo]=useState(''),[supplierId,setSupplierId]=useState('');
 async function load(){try{const q=new URLSearchParams();if(from)q.set('from',from);if(to)q.set('to',to);if(supplierId)q.set('supplier_id',supplierId);const [d,s]=await Promise.all([api('/supplier-analytics'+(q.toString()?'?'+q.toString():'')),api('/suppliers')]);setRows(d.suppliers);setTotals(d.totals);setSuppliers(s.suppliers)}catch(e:any){onError(e.message)}}
 useEffect(()=>{load()},[]);
 return <div className="purchase-workspace">
  <div className="panel"><div className="panel-head"><div><h2>Supplier performance</h2><p className="muted">Compare delivery reliability, fulfillment and purchasing value.</p></div><button className="secondary" onClick={load}>Apply filters</button></div>
   <div className="supplier-analytics-filters"><label className="field">Order date from<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="field">Order date to<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><label className="field">Supplier<select value={supplierId} onChange={e=>setSupplierId(e.target.value)}><option value="">All suppliers</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>
   <div className="stat-grid"><div className="stat-card"><p>Total suppliers</p><strong>{totals.suppliers||0}</strong></div><div className="stat-card"><p>Purchase orders</p><strong>{totals.total_orders||0}</strong></div><div className="stat-card"><p>Units received</p><strong>{totals.units_received||0}</strong></div><div className="stat-card"><p>Received value</p><strong>{money(totals.received_value||0)}</strong></div></div>
   <div className="table-wrap"><table><thead><tr><th>SUPPLIER</th><th>ORDERS</th><th>COMPLETED</th><th>FULFILLMENT</th><th>ON-TIME RATE</th><th>OVERDUE</th><th>ORDER VALUE</th><th>RECEIVED VALUE</th></tr></thead><tbody>{rows.map(r=><tr key={r.supplier_id}><td><b>{r.name}</b><small>{r.company||'—'}</small></td><td>{r.total_orders}</td><td>{r.completed_orders}</td><td>{r.fulfillment_rate}%<small>{r.units_received} / {r.units_ordered} units</small></td><td>{r.on_time_rate===null?'—':r.on_time_rate+'%'}<small>{r.on_time_orders} on time · {r.late_completed_orders} late</small></td><td><span className={'pill '+(r.overdue_orders?'low':'good')}>{r.overdue_orders}</span></td><td>{money(r.ordered_value)}</td><td>{money(r.received_value)}</td></tr>)}</tbody></table>{!rows.length&&<div className="empty">No supplier purchase activity found for these filters.</div>}</div>
  </div>
 </div>
}
