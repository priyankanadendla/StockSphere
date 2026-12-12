import {useEffect,useState} from 'react';
import {api} from './api';

type CountItem={id:number;product_id:number;sku:string;name:string;expected_quantity:number;counted_quantity:number|null;variance:number|null};
type CycleCount={id:number;reference:string;title:string;status:string;created_at:string;reconciled_at?:string;items:CountItem[];summary:{totalItems:number;countedItems:number;varianceItems:number};adjustedItems?:number};
type CountListItem={id:number;reference:string;title:string;status:string;created_at:string;total_items:number;counted_items:number;variance_items:number};

export default function CycleCounts({onNotice,onError}:{onNotice:(message:string)=>void;onError:(message:string)=>void}){
 const [counts,setCounts]=useState<CountListItem[]>([]);
 const [selected,setSelected]=useState<CycleCount|null>(null);
 const [title,setTitle]=useState('');
 const [draft,setDraft]=useState<Record<number,string>>({});
 const [busy,setBusy]=useState(false);
 async function load(){try{const data=await api('/cycle-counts');setCounts(data.cycleCounts)}catch(e:any){onError(e.message)}}
 async function openCount(id:number){try{const data=await api('/cycle-counts/'+id);setSelected(data.cycleCount);setDraft(Object.fromEntries(data.cycleCount.items.map((item:CountItem)=>[item.product_id,item.counted_quantity===null?'':String(item.counted_quantity)])))}catch(e:any){onError(e.message)}}
 useEffect(()=>{load()},[]);
 async function create(e:any){e.preventDefault();setBusy(true);try{const data=await api('/cycle-counts',{method:'POST',body:JSON.stringify({title})});setTitle('');setSelected(data.cycleCount);setDraft({});await load();onNotice('Cycle count created. Enter physical quantities to continue.')}catch(e:any){onError(e.message)}finally{setBusy(false)}}
 async function saveCounts(){if(!selected)return;setBusy(true);try{
  const items=selected.items.filter(item=>draft[item.product_id]!==undefined&&draft[item.product_id].trim()!=='').map(item=>({productId:item.product_id,countedQuantity:Number(draft[item.product_id])}));
  const data=await api('/cycle-counts/'+selected.id+'/items',{method:'PUT',body:JSON.stringify({items})});
  setSelected(data.cycleCount);await load();onNotice('Physical counts saved.');
 }catch(e:any){onError(e.message)}finally{setBusy(false)}}
 async function reconcile(){if(!selected)return;setBusy(true);try{const data=await api('/cycle-counts/'+selected.id+'/reconcile',{method:'POST'});setSelected(data.cycleCount);await load();onNotice('Reconciliation completed. '+data.cycleCount.adjustedItems+' product(s) adjusted.')}catch(e:any){onError(e.message)}finally{setBusy(false)}}
 async function cancel(){if(!selected||!confirm('Cancel this cycle count?'))return;setBusy(true);try{const data=await api('/cycle-counts/'+selected.id+'/cancel',{method:'POST'});setSelected(data.cycleCount);await load();onNotice('Cycle count cancelled.')}catch(e:any){onError(e.message)}finally{setBusy(false)}}
 return <div className="cycle-counts">
  <div className="panel"><div className="panel-head"><div><h2>Start a cycle count</h2><p className="muted">Create a count sheet with a snapshot of current stock for every product.</p></div></div>
   <form className="cycle-count-create" onSubmit={create}><input value={title} onChange={e=>setTitle(e.target.value)} maxLength={120} placeholder="e.g. December warehouse count" required/><button className="primary" disabled={busy||!title.trim()}>{busy?'Creating...':'Create count sheet'}</button></form>
  </div>
  <div className="panel"><div className="panel-head"><div><h2>Cycle count history</h2><p className="muted">Review active, reconciled and cancelled count sheets.</p></div><button className="text-btn" onClick={load}>Refresh</button></div>
   <div className="table-wrap"><table><thead><tr><th>REFERENCE</th><th>COUNT SHEET</th><th>STATUS</th><th>COUNTED</th><th>VARIANCES</th><th>CREATED</th></tr></thead><tbody>{counts.map(item=><tr key={item.id} className="cycle-count-row" onClick={()=>openCount(item.id)}><td><b>{item.reference}</b></td><td>{item.title}</td><td><span className={'pill '+(item.status==='RECONCILED'?'good':item.status==='IN_PROGRESS'?'low':'')}>{item.status.replace('_',' ')}</span></td><td>{item.counted_items}/{item.total_items}</td><td>{item.variance_items}</td><td>{new Date(item.created_at+'Z').toLocaleDateString()}</td></tr>)}</tbody></table>{!counts.length&&<div className="empty">No cycle counts yet. Create your first count sheet above.</div>}</div>
  </div>
  {selected&&<div className="panel"><div className="panel-head"><div><p className="eyebrow">{selected.reference}</p><h2>{selected.title}</h2><p className="muted">{selected.summary.countedItems} of {selected.summary.totalItems} counted · {selected.summary.varianceItems} variances</p></div><div className="cycle-count-actions"><span className={'pill '+(selected.status==='RECONCILED'?'good':selected.status==='IN_PROGRESS'?'low':'')}>{selected.status.replace('_',' ')}</span><button className="secondary" onClick={()=>setSelected(null)}>Close</button></div></div>
   <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>SKU</th><th>SNAPSHOT QTY</th><th>PHYSICAL COUNT</th><th>VARIANCE</th></tr></thead><tbody>{selected.items.map(item=><tr key={item.id}><td><b>{item.name}</b></td><td>{item.sku}</td><td>{item.expected_quantity}</td><td>{selected.status==='IN_PROGRESS'?<input className="counted-quantity" type="number" min="0" step="1" value={draft[item.product_id]??''} onChange={e=>setDraft(old=>({...old,[item.product_id]:e.target.value}))} placeholder="Enter count"/>:(item.counted_quantity??'—')}</td><td className={item.variance===null?'':item.variance<0?'negative':item.variance>0?'positive':''}>{item.variance===null?'—':item.variance>0?'+'+item.variance:item.variance}</td></tr>)}</tbody></table></div>
   {selected.status==='IN_PROGRESS'&&<div className="cycle-count-footer"><p className="muted">Save physical counts first. Reconciliation is enabled only after every product has a count.</p><div className="cycle-count-actions"><button className="secondary" disabled={busy} onClick={cancel}>Cancel count</button><button className="secondary" disabled={busy} onClick={saveCounts}>Save counts</button><button className="primary" disabled={busy||selected.summary.countedItems!==selected.summary.totalItems} onClick={reconcile}>Reconcile stock</button></div></div>}
   {selected.status==='RECONCILED'&&<p className="success">Reconciled successfully. Stock changes were recorded in stock movement history.</p>}
  </div>}
 </div>;
}
