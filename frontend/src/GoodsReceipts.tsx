import {useEffect,useState} from 'react';
import {api} from './api';

type Warehouse={id:number;name:string;code:string};
type Order={id:number;po_number:string;supplier_name:string;status:string;items?:any[]};
type ReceiptLine={purchase_order_item_id:number;quantity_received:number;batch_number:string;expiry_date:string};
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n);

export default function GoodsReceipts({onNotice,onError}:{onNotice:(s:string)=>void;onError:(s:string)=>void}){
 const [orders,setOrders]=useState<Order[]>([]),[receipts,setReceipts]=useState<any[]>([]),[warehouses,setWarehouses]=useState<Warehouse[]>([]);
 const [selectedId,setSelectedId]=useState(''),[selected,setSelected]=useState<Order|null>(null),[warehouseId,setWarehouseId]=useState('1');
 const [lines,setLines]=useState<ReceiptLine[]>([]),[notes,setNotes]=useState(''),[busy,setBusy]=useState(false);
 async function load(){
  try{
   const [o,r,w]=await Promise.all([api('/purchase-orders'),api('/goods-receipts'),api('/warehouses')]);
   setOrders(o.purchaseOrders.filter((x:Order)=>['SENT','PARTIALLY_RECEIVED'].includes(x.status)));
   setReceipts(r.goodsReceipts);setWarehouses(w.warehouses);
  }catch(e:any){onError(e.message)}
 }
 useEffect(()=>{load()},[]);
 async function choose(id:string){
  setSelectedId(id);setSelected(null);setLines([]);
  if(!id)return;
  try{
   const d=await api('/purchase-orders/'+id);const order=d.purchaseOrder;setSelected(order);
   setLines((order.items||[]).filter((x:any)=>x.quantity_received<x.quantity_ordered).map((x:any)=>({
    purchase_order_item_id:x.id,quantity_received:x.quantity_ordered-x.quantity_received,
    batch_number:'',expiry_date:''
   })));
  }catch(e:any){onError(e.message)}
 }
 function update(index:number,key:keyof ReceiptLine,value:string|number){
  setLines(old=>old.map((line,i)=>i===index?{...line,[key]:value}:line));
 }
 async function receive(e:any){
  e.preventDefault();if(!selected)return;
  const items=lines.filter(x=>x.quantity_received>0);
  if(!items.length){onError('Enter at least one received quantity');return}
  setBusy(true);
  try{
   const result=await api('/goods-receipts/purchase-orders/'+selected.id+'/receive',{method:'POST',body:JSON.stringify({notes,items,warehouse_id:Number(warehouseId)})});
   onNotice('Goods receipt '+result.goodsReceipt.receipt_number+' recorded successfully');
   setNotes('');await load();await choose(selected.id.toString());
  }catch(e:any){onError(e.message)}finally{setBusy(false)}
 }
 async function viewReceipt(id:number){
  try{const d=await api('/goods-receipts/'+id);onNotice(d.goodsReceipt.receipt_number+' · '+d.goodsReceipt.items.length+' lines · '+d.goodsReceipt.items.reduce((n:number,x:any)=>n+x.quantity_received,0)+' units received')}
  catch(e:any){onError(e.message)}
 }
 return <div className="purchase-workspace">
  <div className="panel">
   <div className="panel-head"><div><h2>Receive supplier delivery</h2><p className="muted">Record full or partial deliveries against a submitted purchase order.</p></div></div>
   <label className="field">Purchase order<select value={selectedId} onChange={e=>choose(e.target.value)}><option value="">Choose an outstanding purchase order</option>{orders.map(o=><option key={o.id} value={o.id}>{o.po_number} — {o.supplier_name} ({o.status.replace('_',' ')})</option>)}</select></label>
   {selected&&<form onSubmit={receive}>
    <div className="grn-order-meta"><b>{selected.po_number}</b><span>{selected.supplier_name}</span><span>{selected.status.replace('_',' ')}</span></div>
    <label className="field grn-warehouse">Receiving warehouse<select value={warehouseId} onChange={e=>setWarehouseId(e.target.value)}>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}</select></label>
    <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>ORDERED</th><th>RECEIVED</th><th>OUTSTANDING</th><th>THIS DELIVERY</th><th>BATCH NUMBER</th><th>EXPIRY (OPTIONAL)</th></tr></thead><tbody>
     {(selected.items||[]).map((item:any,index:number)=>{
      const lineIndex=lines.findIndex(x=>x.purchase_order_item_id===item.id);
      const outstanding=item.quantity_ordered-item.quantity_received;
      return <tr key={item.id}><td><b>{item.product_name}</b><small>{item.product_sku}</small></td><td>{item.quantity_ordered}</td><td>{item.quantity_received}</td><td>{outstanding}</td><td>{lineIndex>=0?<input className="grn-input qty" type="number" min="0" max={outstanding} step="1" value={lines[lineIndex].quantity_received} onChange={e=>update(lineIndex,'quantity_received',Number(e.target.value))}/>:<span className="muted">Complete</span>}</td><td>{lineIndex>=0?<input className="grn-input" required={lines[lineIndex].quantity_received>0} value={lines[lineIndex].batch_number} onChange={e=>update(lineIndex,'batch_number',e.target.value)} placeholder="Batch ID"/>:'—'}</td><td>{lineIndex>=0?<input className="grn-input" type="date" value={lines[lineIndex].expiry_date} onChange={e=>update(lineIndex,'expiry_date',e.target.value)}/ >:'—'}</td></tr>
     })}
    </tbody></table></div>
    <label className="field grn-notes">Delivery note / remarks<textarea value={notes} onChange={e=>setNotes(e.target.value)} maxLength={2000}/></label>
    <div className="po-form-footer"><span className="muted">Stock and PO quantities update atomically when receipt is saved.</span><button className="primary" disabled={busy}>{busy?'Saving receipt...':'Record goods receipt'}</button></div>
   </form>}
   {!orders.length&&!selected&&<div className="empty">No submitted purchase orders have outstanding quantities.</div>}
  </div>
  <div className="panel"><div className="panel-head"><div><h2>Goods receipt history</h2><p className="muted">{receipts.length} receipts recorded</p></div></div>
   <div className="table-wrap"><table><thead><tr><th>RECEIPT</th><th>PURCHASE ORDER</th><th>SUPPLIER</th><th>RECEIVED AT</th><th>LINES</th><th>UNITS</th><th></th></tr></thead><tbody>{receipts.map(r=><tr key={r.id}><td><b>{r.receipt_number}</b></td><td>{r.po_number}</td><td>{r.supplier_name}</td><td>{new Date(r.received_at+'Z').toLocaleString()}</td><td>{r.line_count}</td><td>{r.units_received}</td><td><button className="text-btn" onClick={()=>viewReceipt(r.id)}>Details</button></td></tr>)}</tbody></table>{!receipts.length&&<div className="empty">No goods receipts recorded yet.</div>}</div>
  </div>
 </div>
}
