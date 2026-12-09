import {useEffect,useState} from 'react';
import {api} from './api';
type Audit={id:number;actor_email:string;action:string;entity_type:string;entity_id:string;http_method:string;route:string;status_code:number;request_data:any;created_at:string};
export default function ActivityLogs({onError}:{onError:(s:string)=>void}){
 const [items,setItems]=useState<Audit[]>([]),[page,setPage]=useState(1),[pageSize]=useState(25),[totalPages,setTotalPages]=useState(0);
 const [entity,setEntity]=useState(''),[action,setAction]=useState('');
 async function load(next=page){
  try{const q=new URLSearchParams({page:String(next),pageSize:String(pageSize)});if(entity)q.set('entity_type',entity);if(action)q.set('action',action);const d=await api('/audit-logs?'+q.toString());setItems(d.items);setPage(d.pagination.page);setTotalPages(d.pagination.totalPages)}
  catch(e:any){onError(e.message)}
 }
 useEffect(()=>{load(1)},[entity,action]);
 return <div className="panel">
  <div className="panel-head"><div><h2>Inventory activity audit</h2><p className="muted">Successful authenticated changes across StockSphere, newest first.</p></div><button className="secondary" onClick={()=>load()}>Refresh</button></div>
  <div className="audit-filters"><label className="field">Resource<select value={entity} onChange={e=>setEntity(e.target.value)}><option value="">All resources</option>{['products','suppliers','categories','cycle-counts','batches','purchase-orders','goods-receipts','low-stock-alerts','barcodes'].map(x=><option key={x}>{x}</option>)}</select></label><label className="field">Action contains<input value={action} onChange={e=>setAction(e.target.value)} placeholder="e.g. POST or adjust"/></label></div>
  <div className="table-wrap"><table><thead><tr><th>WHEN</th><th>ACTOR</th><th>ACTION</th><th>RESOURCE</th><th>HTTP</th><th>STATUS</th><th>REQUEST SUMMARY</th></tr></thead><tbody>{items.map(item=><tr key={item.id}><td>{new Date(item.created_at+'Z').toLocaleString()}</td><td>{item.actor_email||'System'}</td><td><b>{item.action}</b><small>{item.route}</small></td><td>{item.entity_type}{item.entity_id?' #'+item.entity_id:''}</td><td>{item.http_method}</td><td><span className={'pill '+(item.status_code<400?'good':'low')}>{item.status_code}</span></td><td><code className="audit-json">{JSON.stringify(item.request_data)}</code></td></tr>)}</tbody></table>{!items.length&&<div className="empty">No audit events match these filters.</div>}</div>
  <div className="pagination-bar"><span className="muted">Page {page} of {Math.max(1,totalPages)}</span><div className="pagination-controls"><button className="secondary" disabled={page<=1} onClick={()=>load(page-1)}>Previous</button><button className="secondary" disabled={page>=totalPages} onClick={()=>load(page+1)}>Next</button></div></div>
 </div>
}
