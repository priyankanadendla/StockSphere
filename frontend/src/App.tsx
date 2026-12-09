import {useEffect,useState} from 'react';
import {api,token} from './api';
import {downloadCsv} from './utils/exportCsv';
import {LayoutDashboard,Package,Truck,ArrowLeftRight,BarChart3,LogOut,Plus,Search,Download,Boxes,AlertTriangle,IndianRupee,Trash2,Edit3,RefreshCw} from 'lucide-react';

type Product={id:number;sku:string;name:string;category:string;description:string;quantity:number;reorder_level:number;unit_price:number;supplier_id:number|null;supplier_name?:string};
type Supplier={id:number;name:string;email:string;phone:string;company:string};
type Stats={products:number;suppliers:number;units:number;lowStock:number;inventoryValue:number};
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n);
export default function App(){
 const [logged,setLogged]=useState(!!token()),[user,setUser]=useState(''),[page,setPage]=useState('Dashboard');
 const [products,setProducts]=useState<Product[]>([]),[suppliers,setSuppliers]=useState<Supplier[]>([]),[stats,setStats]=useState<Stats>({products:0,suppliers:0,units:0,lowStock:0,inventoryValue:0});
 const [query,setQuery]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [modal,setModal]=useState<'product'|'supplier'|'adjust'|''>(''),[editing,setEditing]=useState<Product|null>(null),[adjustId,setAdjustId]=useState(0);
 const [form,setForm]=useState<any>({});
 async function load(){
  try {const [p,s,d]=await Promise.all([api('/products?q='+encodeURIComponent(query)),api('/suppliers'),api('/dashboard')]);setProducts(p.products);setSuppliers(s.suppliers);setStats(d.stats);}
  catch(e:any){setError(e.message)}
 }
 useEffect(()=>{if(logged)load()},[logged,query]);
 async function login(e:any){e.preventDefault();setBusy(true);setError('');try{const d=await api('/auth/login',{method:'POST',body:JSON.stringify({email:e.target.email.value,password:e.target.password.value})});localStorage.setItem('stocksphere_token',d.token);setUser(d.user.name);setLogged(true)}catch(e:any){setError(e.message)}finally{setBusy(false)}}
 function logout(){localStorage.removeItem('stocksphere_token');setLogged(false);setUser('')}
 function openProduct(p?:Product){setEditing(p||null);setForm(p?{...p}:{sku:'',name:'',category:'General',description:'',quantity:0,reorder_level:5,unit_price:0,supplier_id:''});setModal('product')}
 async function saveProduct(e:any){e.preventDefault();try{const body={...form,quantity:Number(form.quantity),reorder_level:Number(form.reorder_level),unit_price:Number(form.unit_price),supplier_id:form.supplier_id?Number(form.supplier_id):null};await api(editing?'/products/'+editing.id:'/products',{method:editing?'PUT':'POST',body:JSON.stringify(body)});setModal('');setNotice('Product saved successfully');load()}catch(e:any){setError(e.message)}}
 async function removeProduct(id:number){if(!confirm('Delete this product?'))return;try{await api('/products/'+id,{method:'DELETE'});setNotice('Product deleted');load()}catch(e:any){setError(e.message)}}
 async function saveSupplier(e:any){e.preventDefault();try{await api('/suppliers',{method:'POST',body:JSON.stringify(form)});setModal('');setNotice('Supplier added');load()}catch(e:any){setError(e.message)}}
 async function adjust(e:any){e.preventDefault();try{await api(`/products/${adjustId}/adjust`,{method:'POST',body:JSON.stringify({change_amount:Number(form.change_amount),reason:form.reason||'Manual adjustment',note:form.note||''})});setModal('');setNotice('Stock updated');load()}catch(e:any){setError(e.message)}}
 if(!logged)return <main className="login-wrap"><form className="login-card" onSubmit={login}><div className="brand-mark">S</div><h1>StockSphere</h1><p className="muted">Inventory & supply management</p>{error&&<div className="alert">{error}</div>}<label>Email<input name="email" type="email" defaultValue="admin@stocksphere.local" required/></label><label>Password<input name="password" type="password" defaultValue="Admin123!" required/></label><button className="primary full" disabled={busy}>{busy?'Signing in...':'Sign in'}</button><small>Demo account is prefilled for you.</small></form></main>;
 return <div className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark">S</span><b>StockSphere</b></div><div className="nav-label">WORKSPACE</div>{[[LayoutDashboard,'Dashboard'],[Package,'Products'],[Truck,'Suppliers'],[ArrowLeftRight,'Stock movements'],[BarChart3,'Supplier analytics']].map(([Icon,label]:any)=><button className={'nav-item '+(page===label?'active':'')} onClick={()=>setPage(label)} key={label}><Icon size={18}/>{label}</button>)}<div className="side-bottom"><div className="user-chip"><div className="avatar">A</div><div><b>{user||'Admin'}</b><small>Administrator</small></div></div><button className="nav-item" onClick={logout}><LogOut size={18}/>Sign out</button></div></aside>
 <main className="main"><header className="topbar"><div><span className="muted">Workspace / </span><b>{page}</b></div><div className="top-right"><span className="status-dot"/> System operational <button className="icon-btn" onClick={load} title="Refresh"><RefreshCw size={17}/></button></div></header>
 <section className="content"><div className="page-heading"><div><p className="eyebrow">INVENTORY OVERVIEW</p><h1>{page}</h1><p className="muted">Monitor and manage your inventory operations.</p></div><div className="actions">{page==='Products'&&<button className="primary" onClick={()=>openProduct()}><Plus size={17}/> Add product</button>}{page==='Suppliers'&&<button className="primary" onClick={()=>{setForm({name:'',email:'',phone:'',company:''});setModal('supplier')}}><Plus size={17}/> Add supplier</button>}</div></div>
 {error&&<div className="alert dismiss" onClick={()=>setError('')}>{error} Ã—</div>}{notice&&<div className="success dismiss" onClick={()=>setNotice('')}>{notice} Ã—</div>}
 {page==='Dashboard'&&<><div className="stat-grid"><Stat icon={<Package/>} label="Total products" value={stats.products}/><Stat icon={<Boxes/>} label="Units in stock" value={stats.units}/><Stat icon={<AlertTriangle/>} label="Low stock items" value={stats.lowStock} warning/><Stat icon={<IndianRupee/>} label="Inventory value" value={money(stats.inventoryValue)}/></div><div className="panel"><div className="panel-head"><div><h2>Inventory health</h2><p className="muted">Current stock levels across your catalog</p></div><button className="text-btn" onClick={()=>setPage('Products')}>View products â†’</button></div><div className="health-row"><div><b>{stats.products-stats.lowStock}</b><small>Healthy stock</small></div><div><b className="warning-text">{stats.lowStock}</b><small>Needs attention</small></div><div><b>{stats.suppliers}</b><small>Active suppliers</small></div></div><div className="progress"><span style={{width:`${stats.products?Math.max(0,(stats.products-stats.lowStock)/stats.products*100):0}%`}}/></div></div><div className="panel"><div className="panel-head"><div><h2>Low stock products</h2><p className="muted">Items at or below their reorder level</p></div></div><ProductTable rows={products.filter(p=>p.quantity<=p.reorder_level)} onEdit={openProduct} onDelete={removeProduct} onAdjust={(id:number)=>{setAdjustId(id);setForm({change_amount:1,reason:'Restock'});setModal('adjust')}}/></div></>}
 {page==='Products'&&<div className="panel"><div className="toolbar"><div><h2>Product catalog</h2><p className="muted">{products.length} products found</p></div><div className="actions"><button className="secondary" onClick={()=>downloadCsv('stocksphere-products.csv',['ID','SKU','Product','Category','Description','Quantity','Reorder level','Unit price (INR)','Supplier'],products.map(p=>[p.id,p.sku,p.name,p.category,p.description,p.quantity,p.reorder_level,p.unit_price,p.supplier_name||'']))} disabled={!products.length}><Download size={16}/> Export CSV</button><div className="search"><Search size={17}/><input placeholder="Search name, SKU or category..." value={query} onChange={e=>setQuery(e.target.value)}/></div></div></div><ProductTable rows={products} onEdit={openProduct} onDelete={removeProduct} onAdjust={(id:number)=>{setAdjustId(id);setForm({change_amount:1,reason:'Manual adjustment'});setModal('adjust')}}/></div>}
 {page==='Suppliers'&&<div className="panel"><div className="panel-head"><div><h2>Supplier directory</h2><p className="muted">Manage your supply partners</p></div></div><div className="table-wrap"><table><thead><tr><th>SUPPLIER</th><th>COMPANY</th><th>EMAIL</th><th>PHONE</th></tr></thead><tbody>{suppliers.map(s=><tr key={s.id}><td><b>{s.name}</b></td><td>{s.company||'â€”'}</td><td>{s.email||'â€”'}</td><td>{s.phone||'â€”'}</td></tr>)}</tbody></table>{!suppliers.length&&<div className="empty">No suppliers yet.</div>}</div></div>}
 {page==='Supplier analytics'&&<SupplierAnalytics/>}{page==='Stock movements'&&<Movements/>}
 </section></main>
 {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal('')}}><form className="modal" onSubmit={modal==='product'?saveProduct:modal==='supplier'?saveSupplier:adjust}><div className="modal-head"><h2>{modal==='product'?(editing?'Edit product':'Add product'):modal==='supplier'?'Add supplier':'Adjust stock'}</h2><button type="button" className="icon-btn" onClick={()=>setModal('')}>Ã—</button></div>
 {modal==='product'&&<><div className="form-grid"><Field label="SKU" name="sku" value={form.sku} set={setForm} required/><Field label="Product name" name="name" value={form.name} set={setForm} required/><Field label="Category" name="category" value={form.category} set={setForm}/><Field label="Quantity" name="quantity" type="number" min={0} value={form.quantity} set={setForm}/><Field label="Reorder level" name="reorder_level" type="number" min={0} value={form.reorder_level} set={setForm}/><Field label="Unit price (â‚¹)" name="unit_price" type="number" min={0} value={form.unit_price} set={setForm}/><label className="field full-field">Supplier<select value={form.supplier_id||''} onChange={e=>setForm({...form,supplier_id:e.target.value})}><option value="">No supplier</option>{suppliers.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label><label className="field full-field">Description<textarea value={form.description||''} onChange={e=>setForm({...form,description:e.target.value})}/></label></div></>}
 {modal==='supplier'&&<div className="form-grid"><Field label="Supplier name" name="name" value={form.name} set={setForm} required/><Field label="Company" name="company" value={form.company} set={setForm}/><Field label="Email" name="email" value={form.email} set={setForm}/><Field label="Phone" name="phone" value={form.phone} set={setForm}/></div>}
 {modal==='adjust'&&<div className="form-grid"><Field label="Change in quantity (+/-)" name="change_amount" type="number" value={form.change_amount} set={setForm} required/><Field label="Reason" name="reason" value={form.reason} set={setForm} required/><label className="field full-field">Note<textarea value={form.note||''} onChange={e=>setForm({...form,note:e.target.value})}/></label></div>}
 <div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal('')}>Cancel</button><button className="primary">Save changes</button></div></form></div>}
 </div>
}
function Stat({icon,label,value,warning=false}:any){return <div className="stat-card"><div className={'stat-icon '+(warning?'warn':'')}>{icon}</div><p>{label}</p><strong>{value}</strong></div>}
function Field({label,name,value,set,type='text',required=false,min}:{label:string;name:string;value:any;set:React.Dispatch<React.SetStateAction<any>>;type?:string;required?:boolean;min?:number}){return <label className="field">{label}<input type={type} value={value??''} required={required} min={min} onChange={e=>set((f:any)=>({...f,[name]:e.target.value}))}/></label>}
function ProductTable({rows,onEdit,onDelete,onAdjust}:{rows:Product[];onEdit:(p:Product)=>void;onDelete:(id:number)=>void;onAdjust:(id:number)=>void}){return <div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>STOCK</th><th>UNIT PRICE</th><th>SUPPLIER</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{rows.map((p:Product)=><tr key={p.id}><td><b>{p.name}</b><small>{p.sku}</small></td><td>{p.category}</td><td><b>{p.quantity}</b><small>Reorder at {p.reorder_level}</small></td><td>{money(p.unit_price)}</td><td>{p.supplier_name||'â€”'}</td><td><span className={'pill '+(p.quantity<=p.reorder_level?'low':'good')}>{p.quantity<=p.reorder_level?'Low stock':'In stock'}</span></td><td><div className="row-actions"><button title="Adjust stock" onClick={()=>onAdjust(p.id)}><ArrowLeftRight size={15}/></button><button title="Edit" onClick={()=>onEdit(p)}><Edit3 size={15}/></button><button title="Delete" onClick={()=>onDelete(p.id)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table>{!rows.length&&<div className="empty">No products found. Add your first product to get started.</div>}</div>}
function Movements(){const [items,setItems]=useState<any[]>([]);useEffect(()=>{api('/movements').then(d=>setItems(d.movements)).catch(()=>{})},[]);return <div className="panel"><div className="panel-head"><div><h2>Stock movement history</h2><p className="muted">Latest 100 stock adjustments</p></div></div><div className="table-wrap"><table><thead><tr><th>PRODUCT</th><th>CHANGE</th><th>REASON</th><th>NOTE</th><th>DATE</th></tr></thead><tbody>{items.map(m=><tr key={m.id}><td><b>{m.product_name}</b><small>{m.sku}</small></td><td className={m.change_amount>0?'positive':'negative'}>{m.change_amount>0?'+':''}{m.change_amount}</td><td>{m.reason}</td><td>{m.note||'â€”'}</td><td>{new Date(m.created_at+'Z').toLocaleString()}</td></tr>)}</tbody></table>{!items.length&&<div className="empty">No stock movements recorded yet.</div>}</div></div>}


function SupplierAnalytics(){
 const [data,setData]=useState<any>({suppliers:[],summary:{}});
 const [search,setSearch]=useState('');
 const [sortBy,setSortBy]=useState('inventory_value');
 const [order,setOrder]=useState('desc');
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  setLoading(true);
  api('/suppliers/analytics?search='+encodeURIComponent(search)+'&sortBy='+sortBy+'&order='+order)
   .then(d=>{if(active){setData(d);setError('')}})
   .catch(e=>{if(active)setError(e.message)})
   .finally(()=>{if(active)setLoading(false)});
  return ()=>{active=false};
 },[search,sortBy,order]);
 const summary=data.summary||{};
 const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(Number(n||0));
 return <div>
  {error&&<div className="alert">{error}</div>}
  <div className="stat-grid">
   <Stat icon={<Truck/>} label="Total suppliers" value={summary.total_suppliers||0}/>
   <Stat icon={<Package/>} label="Products supplied" value={summary.total_products||0}/>
   <Stat icon={<Boxes/>} label="Total stock units" value={summary.total_stock||0}/>
   <Stat icon={<IndianRupee/>} label="Inventory value" value={money(summary.inventory_value||0)}/>
  </div>
  <div className="panel">
   <div className="toolbar">
    <div><h2>Supplier performance</h2><p className="muted">Compare supplier contribution and inventory activity</p></div>
    <div className="analytics-controls">
     <div className="search"><Search size={17}/><input placeholder="Search supplier or company..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
     <select value={sortBy} onChange={e=>setSortBy(e.target.value)}>
      <option value="inventory_value">Inventory value</option><option value="name">Supplier name</option><option value="products">Products</option><option value="stock">Stock quantity</option><option value="movements">Movements</option>
     </select>
     <select value={order} onChange={e=>setOrder(e.target.value)}><option value="desc">Descending</option><option value="asc">Ascending</option></select>
    </div>
   </div>
   {loading?<div className="empty">Loading supplier analytics...</div>:
    <div className="table-wrap"><table>
     <thead><tr><th>SUPPLIER</th><th>COMPANY</th><th>PRODUCTS</th><th>STOCK</th><th>INVENTORY VALUE</th><th>MOVEMENTS</th><th>STOCK IN</th><th>STOCK OUT</th></tr></thead>
     <tbody>{(data.suppliers||[]).map((s:any)=><tr key={s.id}>
      <td><b>{s.name}</b><small>{s.email||'No email'}</small></td><td>{s.company||'—'}</td><td>{s.product_count}</td><td>{s.total_stock}</td><td><b>{money(s.inventory_value)}</b></td><td>{s.movement_count}</td><td className="positive">+{s.stock_in}</td><td className="negative">{s.stock_out}</td>
     </tr>)}</tbody>
    </table>{!data.suppliers?.length&&<div className="empty">No supplier analytics available.</div>}</div>}
  </div>
 </div>;
}
