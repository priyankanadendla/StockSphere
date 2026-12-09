import {useEffect,useState} from 'react';
import {api} from './api';
type Product={id:number;sku:string;name:string;quantity:number};
type Barcode={id:number;product_id:number;code:string;symbology:string;is_primary:number;sku:string;product_name:string;quantity:number};
export default function Barcodes({onNotice,onError}:{onNotice:(s:string)=>void;onError:(s:string)=>void}){
 const [products,setProducts]=useState<Product[]>([]),[barcodes,setBarcodes]=useState<Barcode[]>([]);
 const [productId,setProductId]=useState(''),[code,setCode]=useState(''),[symbology,setSymbology]=useState('CODE128'),[primary,setPrimary]=useState(true),[search,setSearch]=useState(''),[scan,setScan]=useState(''),[found,setFound]=useState<any>(null),[busy,setBusy]=useState(false);
 async function load(){try{const [p,b]=await Promise.all([api('/products?page=1&pageSize=100'),api('/barcodes'+(search?'?q='+encodeURIComponent(search):''))]);setProducts(p.products);setBarcodes(b.barcodes)}catch(e:any){onError(e.message)}}
 useEffect(()=>{load()},[search]);
 async function create(e:any){e.preventDefault();setBusy(true);try{await api('/barcodes',{method:'POST',body:JSON.stringify({product_id:Number(productId),code,symbology,is_primary:primary})});setCode('');setProductId('');onNotice('Barcode assigned to product');await load()}catch(e:any){onError(e.message)}finally{setBusy(false)}}
 async function setPrimaryBarcode(b:Barcode){try{await api('/barcodes/'+b.id,{method:'PUT',body:JSON.stringify({is_primary:true})});onNotice('Primary barcode updated');await load()}catch(e:any){onError(e.message)}}
 async function remove(b:Barcode){if(!confirm('Remove this barcode assignment?'))return;try{await api('/barcodes/'+b.id,{method:'DELETE'});onNotice('Barcode removed');await load()}catch(e:any){onError(e.message)}}
 async function lookup(e:any){e.preventDefault();setFound(null);try{const d=await api('/barcodes/lookup/'+encodeURIComponent(scan));setFound(d.product)}catch(e:any){onError(e.message)}}
 return <div className="purchase-workspace">
  <div className="panel"><div className="panel-head"><div><h2>Scan or look up a barcode</h2><p className="muted">USB/Bluetooth keyboard-wedge scanners can type directly into this field.</p></div></div>
   <form className="barcode-scan" onSubmit={lookup}><input autoFocus value={scan} onChange={e=>setScan(e.target.value)} placeholder="Scan barcode or enter code" required/><button className="primary">Find product</button></form>
   {found&&<div className="barcode-result"><div><b>{found.name}</b><small>{found.sku} · {found.barcode} ({found.symbology})</small></div><strong>{found.quantity} units in stock</strong></div>}
  </div>
  <div className="panel"><div className="panel-head"><div><h2>Assign product barcode</h2><p className="muted">A product can have multiple identifiers and one primary code.</p></div></div>
   <form className="barcode-form" onSubmit={create}>
    <label className="field">Product<select required value={productId} onChange={e=>setProductId(e.target.value)}><option value="">Choose product</option>{products.map(p=><option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}</select></label>
    <label className="field">Barcode value<input required minLength={3} maxLength={128} value={code} onChange={e=>setCode(e.target.value)} placeholder="Enter or scan code"/></label>
    <label className="field">Symbology<select value={symbology} onChange={e=>setSymbology(e.target.value)}>{['CODE128','EAN13','UPC_A','QR'].map(x=><option key={x}>{x}</option>)}</select></label>
    <label className="barcode-primary"><input type="checkbox" checked={primary} onChange={e=>setPrimary(e.target.checked)}/> Set as primary barcode</label>
    <button className="primary" disabled={busy}>{busy?'Saving...':'Assign barcode'}</button>
   </form>
  </div>
  <div className="panel"><div className="toolbar"><div><h2>Barcode register</h2><p className="muted">{barcodes.length} codes</p></div><div className="search"><input placeholder="Search code, SKU or product" value={search} onChange={e=>setSearch(e.target.value)}/></div></div>
   <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>BARCODE</th><th>TYPE</th><th>PRIMARY</th><th>STOCK</th><th></th></tr></thead><tbody>{barcodes.map(b=><tr key={b.id}><td><b>{b.product_name}</b><small>{b.sku}</small></td><td>{b.code}</td><td>{b.symbology}</td><td>{b.is_primary?'Yes':<button className="text-btn" onClick={()=>setPrimaryBarcode(b)}>Make primary</button>}</td><td>{b.quantity}</td><td><button className="text-btn" onClick={()=>remove(b)}>Remove</button></td></tr>)}</tbody></table>{!barcodes.length&&<div className="empty">No barcodes assigned yet.</div>}</div>
  </div>
 </div>
}
