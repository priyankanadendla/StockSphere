import {useEffect,useState} from 'react';
import {api} from './api';

type Product={id:number;sku:string;name:string;quantity:number;reorder_level:number};
type Rule={id:number;product_id:number;sku:string;product_name:string;current_quantity:number;reorder_level:number;effective_threshold:number;threshold_quantity:number|null;enabled:number;below_threshold:number};
type Event={id:number;sku:string;product_name:string;quantity_at_trigger:number;threshold_quantity:number;status:string;triggered_at:string};
export default function LowStockAlerts({onNotice,onError}:{onNotice:(s:string)=>void;onError:(s:string)=>void}){
 const [rules,setRules]=useState<Rule[]>([]),[events,setEvents]=useState<Event[]>([]),[products,setProducts]=useState<Product[]>([]);
 const [productId,setProductId]=useState(''),[threshold,setThreshold]=useState(''),[busy,setBusy]=useState(false);
 async function load(){
  try{const [a,p]=await Promise.all([api('/low-stock-alerts'),api('/products?page=1&pageSize=100')]);setRules(a.rules);setEvents(a.events);setProducts(p.products)}
  catch(e:any){onError(e.message)}
 }
 useEffect(()=>{load()},[]);
 async function create(e:any){e.preventDefault();setBusy(true);try{await api('/low-stock-alerts/rules',{method:'POST',body:JSON.stringify({product_id:Number(productId),threshold_quantity:threshold===''?null:Number(threshold)})});setProductId('');setThreshold('');onNotice('Low-stock alert rule created');await load()}catch(e:any){onError(e.message)}finally{setBusy(false)}}
 async function toggle(rule:Rule){try{await api('/low-stock-alerts/rules/'+rule.id,{method:'PUT',body:JSON.stringify({enabled:!rule.enabled})});onNotice('Alert rule updated');await load()}catch(e:any){onError(e.message)}}
 async function remove(rule:Rule){if(!confirm('Delete this alert rule and its event history?'))return;try{await api('/low-stock-alerts/rules/'+rule.id,{method:'DELETE'});onNotice('Alert rule deleted');await load()}catch(e:any){onError(e.message)}}
 async function acknowledge(event:Event){try{await api('/low-stock-alerts/events/'+event.id+'/acknowledge',{method:'POST'});await load()}catch(e:any){onError(e.message)}}
 async function evaluate(){setBusy(true);try{const r=await api('/low-stock-alerts/evaluate',{method:'POST'});onNotice('Evaluated '+r.evaluated+' rules · '+r.created+' new alerts');await load()}catch(e:any){onError(e.message)}finally{setBusy(false)}}
 const assigned=new Set(rules.map(r=>r.product_id));
 return <div className="purchase-workspace">
  <div className="panel"><div className="panel-head"><div><h2>Alert rules</h2><p className="muted">Configure a product-specific threshold or follow its reorder level.</p></div><button className="secondary" onClick={evaluate} disabled={busy}>{busy?'Evaluating...':'Evaluate now'}</button></div>
   <form className="alert-rule-form" onSubmit={create}>
    <label className="field">Product<select required value={productId} onChange={e=>setProductId(e.target.value)}><option value="">Choose product</option>{products.filter(p=>!assigned.has(p.id)).map(p=><option key={p.id} value={p.id}>{p.sku} — {p.name} (reorder at {p.reorder_level})</option>)}</select></label>
    <label className="field">Threshold quantity<input type="number" min="0" step="1" placeholder="Use product reorder level" value={threshold} onChange={e=>setThreshold(e.target.value)}/></label>
    <button className="primary" disabled={busy||!productId}>Add alert rule</button>
   </form>
   <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>CURRENT STOCK</th><th>ALERT THRESHOLD</th><th>STATE</th><th>ENABLED</th><th></th></tr></thead><tbody>{rules.map(r=><tr key={r.id}><td><b>{r.product_name}</b><small>{r.sku}</small></td><td>{r.current_quantity}</td><td>{r.effective_threshold}{r.threshold_quantity===null?' (reorder level)':' (custom)'}</td><td><span className={'pill '+(r.current_quantity<=r.effective_threshold?'low':'good')}>{r.current_quantity<=r.effective_threshold?'Low stock':'Healthy'}</span></td><td><button className="text-btn" onClick={()=>toggle(r)}>{r.enabled?'Enabled':'Disabled'}</button></td><td><button className="text-btn" onClick={()=>remove(r)}>Delete</button></td></tr>)}</tbody></table>{!rules.length&&<div className="empty">No alert rules configured.</div>}</div>
  </div>
  <div className="panel"><div className="panel-head"><div><h2>Alert history</h2><p className="muted">{events.filter(e=>e.status==='UNREAD').length} unread · latest 100 events</p></div></div>
   <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>STOCK AT TRIGGER</th><th>THRESHOLD</th><th>TRIGGERED</th><th>STATUS</th><th></th></tr></thead><tbody>{events.map(e=><tr key={e.id}><td><b>{e.product_name}</b><small>{e.sku}</small></td><td>{e.quantity_at_trigger}</td><td>{e.threshold_quantity}</td><td>{new Date(e.triggered_at+'Z').toLocaleString()}</td><td><span className={'pill '+(e.status==='UNREAD'?'low':'good')}>{e.status}</span></td><td>{e.status==='UNREAD'&&<button className="text-btn" onClick={()=>acknowledge(e)}>Acknowledge</button>}</td></tr>)}</tbody></table>{!events.length&&<div className="empty">No low-stock alerts have been triggered.</div>}</div>
  </div>
 </div>
}
