import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Tags, RefreshCw } from 'lucide-react';
import { api } from './api';

type Category = { id: number; name: string; description: string; product_count: number };

export default function Categories() {
  const [items, setItems] = useState<Category[]>([]);
  const [form, setForm] = useState({ name: '', description: '' });
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const data = await api('/categories');
      setItems(data.categories);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load categories'); }
  }
  useEffect(() => { load(); }, []);

  function reset() { setForm({ name: '', description: '' }); setEditing(null); }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      await api(editing ? '/categories/' + editing : '/categories', {
        method: editing ? 'PUT' : 'POST', body: JSON.stringify(form)
      });
      reset(); await load(); setNotice(editing ? 'Category updated.' : 'Category created.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save category'); }
    finally { setBusy(false); }
  }
  async function remove(item: Category) {
    if (!window.confirm('Delete category "' + item.name + '"?')) return;
    setError(''); setNotice('');
    try { await api('/categories/' + item.id, { method: 'DELETE' }); await load(); setNotice('Category deleted.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to delete category'); }
  }

  return <div className="panel">
    <div className="panel-head"><div><h2><Tags size={17} style={{ verticalAlign: 'middle', marginRight: 7 }} />Product categories</h2><p className="muted">Organize the catalog with reusable categories.</p></div><button className="icon-btn" onClick={load} title="Refresh"><RefreshCw size={16}/></button></div>
    {error && <div className="alert">{error}</div>}{notice && <div className="success">{notice}</div>}
    <form className="form-grid category-form" onSubmit={save}>
      <label className="field">Category name<input value={form.name} maxLength={80} required onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Electronics" /></label>
      <label className="field">Description<input value={form.description} maxLength={300} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Optional description" /></label>
      <div className="category-form-actions"><button className="primary" disabled={busy}><Plus size={15}/>{busy ? 'Saving...' : editing ? 'Update category' : 'Add category'}</button>{editing && <button type="button" className="secondary" onClick={reset}>Cancel</button>}</div>
    </form>
    <div className="table-wrap"><table><thead><tr><th>CATEGORY</th><th>DESCRIPTION</th><th>PRODUCTS</th><th>ACTIONS</th></tr></thead><tbody>
      {items.map(item => <tr key={item.id}><td><b>{item.name}</b></td><td>{item.description || '—'}</td><td>{item.product_count}</td><td><div className="row-actions"><button title="Edit category" onClick={() => { setEditing(item.id); setForm({ name: item.name, description: item.description || '' }); }}><Pencil size={15}/></button><button title="Delete category" onClick={() => remove(item)}><Trash2 size={15}/></button></div></td></tr>)}
    </tbody></table>{!items.length && <div className="empty">No categories found.</div>}</div>
  </div>;
}
