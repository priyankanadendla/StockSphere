import {useEffect,useMemo,useState} from 'react';
import {api} from './api';

type Product={id:number;name:string;sku:string};
type Trend={period:string;movement_count:number;units_in:number;units_out:number;net_change:number};
type Response={period:string;trends:Trend[];totals:{movement_count:number;units_in:number;units_out:number;net_change:number}};

const number=(value:number)=>new Intl.NumberFormat('en-IN').format(value);
const label=(value:string,period:string)=>period==='month'
 ? new Date(value+'T00:00:00').toLocaleDateString('en-IN',{month:'short',year:'numeric'})
 : period==='week'
 ? new Date(value+'T00:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short'})
 : new Date(value+'T00:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short'});

export default function MovementTrends({onError}:{onError:(message:string)=>void}){
 const [period,setPeriod]=useState('day');
 const [from,setFrom]=useState('');
 const [to,setTo]=useState('');
 const [productId,setProductId]=useState('');
 const [products,setProducts]=useState<Product[]>([]);
 const [data,setData]=useState<Response|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setLocalError]=useState('');

 async function load(){
  setBusy(true);setLocalError('');
  try{
   const query=new URLSearchParams({period});
   if(from)query.set('from',from);
   if(to)query.set('to',to);
   if(productId)query.set('product_id',productId);
   const result=await api('/reports/movement-trends?'+query.toString());
   setData(result);
  }catch(e:any){setLocalError(e.message);onError(e.message)}
  finally{setBusy(false)}
 }
 useEffect(()=>{api('/products?page=1&pageSize=100').then(result=>setProducts(result.products||[])).catch((e:any)=>onError(e.message))},[]);
 useEffect(()=>{load()},[period]);
 const maxUnits=useMemo(()=>Math.max(1,...(data?.trends||[]).flatMap(item=>[item.units_in,item.units_out])),[data]);
 const maxMovements=Math.max(1,...(data?.trends||[]).map(item=>item.movement_count));
 return <div className="purchase-workspace">
  <section className="panel">
   <div className="panel-head"><div><h2>Stock movement trends</h2><p className="muted">Compare incoming and outgoing stock across time periods.</p></div><button className="secondary" onClick={load} disabled={busy}>{busy?'Loading...':'Apply filters'}</button></div>
   <div className="inventory-report-filters">
    <label className="field">Group by<select value={period} onChange={e=>setPeriod(e.target.value)}><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option></select></label>
    <label className="field">Product<select value={productId} onChange={e=>setProductId(e.target.value)}><option value="">All products</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}</select></label>
    <label className="field">From<input type="date" value={from} max={to||undefined} onChange={e=>setFrom(e.target.value)}/></label>
    <label className="field">To<input type="date" value={to} min={from||undefined} onChange={e=>setTo(e.target.value)}/></label>
   </div>
   {error&&<p className="muted">{error}</p>}
   <div className="stat-grid">
    <div className="stat-card"><p>Total movements</p><strong>{number(data?.totals.movement_count||0)}</strong></div>
    <div className="stat-card"><p>Units received</p><strong className="positive">{number(data?.totals.units_in||0)}</strong></div>
    <div className="stat-card"><p>Units issued</p><strong className="negative">{number(data?.totals.units_out||0)}</strong></div>
    <div className="stat-card"><p>Net stock change</p><strong>{number(data?.totals.net_change||0)}</strong></div>
   </div>
  </section>
  <section className="panel">
   <div className="panel-head"><div><h2>Incoming vs outgoing units</h2><p className="muted">Bar lengths are scaled to the largest value in this result.</p></div></div>
   {!data?.trends.length?<div className="empty">{busy?'Loading movement data...':'No stock movements found for these filters.'}</div>:
    <div style={{display:'grid',gap:18}}>
     {data.trends.map(item=><div key={item.period} style={{display:'grid',gridTemplateColumns:'90px minmax(0,1fr)',gap:12,alignItems:'center'}}>
      <b style={{fontSize:13}}>{label(item.period,period)}</b>
      <div style={{display:'grid',gap:6}}>
       <div style={{display:'flex',alignItems:'center',gap:8}}><div style={{height:10,width:(item.units_in/maxUnits*100)+'%',minWidth:item.units_in?3:0,background:'#16a36a',borderRadius:6}}/><small>{number(item.units_in)} in</small></div>
       <div style={{display:'flex',alignItems:'center',gap:8}}><div style={{height:10,width:(item.units_out/maxUnits*100)+'%',minWidth:item.units_out?3:0,background:'#d97757',borderRadius:6}}/><small>{number(item.units_out)} out</small></div>
       <small className="muted">{number(item.movement_count)} movements · net {item.net_change>0?'+':''}{number(item.net_change)}</small>
      </div>
     </div>)}
    </div>}
   <div style={{display:'flex',gap:18,marginTop:22,fontSize:13}}><span><i style={{display:'inline-block',width:10,height:10,background:'#16a36a',borderRadius:3,marginRight:6}}/>Units in</span><span><i style={{display:'inline-block',width:10,height:10,background:'#d97757',borderRadius:3,marginRight:6}}/>Units out</span></div>
  </section>
  <section className="panel">
   <div className="panel-head"><div><h2>Period breakdown</h2><p className="muted">Exact movement totals for each bucket.</p></div></div>
   <div className="table-wrap"><table><thead><tr><th>PERIOD</th><th>MOVEMENTS</th><th>UNITS IN</th><th>UNITS OUT</th><th>NET CHANGE</th></tr></thead><tbody>{(data?.trends||[]).map(item=><tr key={item.period}><td><b>{label(item.period,period)}</b></td><td>{number(item.movement_count)}</td><td className="positive">+{number(item.units_in)}</td><td className="negative">-{number(item.units_out)}</td><td>{item.net_change>0?'+':''}{number(item.net_change)}</td></tr>)}</tbody></table></div>
  </section>
 </div>
}
