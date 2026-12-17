import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, EyeOff, Image as ImageIcon, Search, SlidersHorizontal, Store, Tag, Users } from 'lucide-react';
import { db } from '../services/db';
import TelegramRegistrationsPanel from './TelegramRegistrationsPanel';

const makeDraft = (product) => ({
  shop_visible: Boolean(product.shop_visible),
  shop_price: product.shop_price == null ? '' : String(product.shop_price),
  shop_supplier_id: product.shop_supplier_id || '',
  shop_description: product.shop_description || '',
});

const PAGE_SIZE = 24;

export default function ShopManager({ products, suppliers, prices, brands, categories, onRefresh, showToast }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [activeSection, setActiveSection] = useState('products');
  const [drafts, setDrafts] = useState({});
  const [saving, setSaving] = useState('');
  const sentinelRef = useRef(null);

  useEffect(() => {
    setDrafts(Object.fromEntries(products.map((product) => [String(product.id), makeDraft(product)])));
  }, [products]);

  const brandNames = useMemo(() => new Map(brands.map((brand) => [String(brand.id), brand.name])), [brands]);
  const categoryNames = useMemo(() => new Map(categories.map((category) => [String(category.id), category.name])), [categories]);
  const suppliersByProduct = useMemo(() => {
    const map = new Map();
    prices.forEach((price) => {
      if (!price.supplier_id) return;
      const list = map.get(String(price.product_id)) || [];
      if (!list.some((entry) => String(entry.supplier_id) === String(price.supplier_id))) {
        list.push({ supplier_id: price.supplier_id, price: Number(price.price) || 0 });
      }
      map.set(String(price.product_id), list);
    });
    return map;
  }, [prices]);
  const filteredProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    return products.filter((product) => {
      const draft = drafts[String(product.id)] || makeDraft(product);
      const matchesText = !search || [product.name_en, product.name_kh, product.barcode].some((value) => String(value || '').toLowerCase().includes(search));
      const matchesFilter = filter === 'all' || (filter === 'shown' ? draft.shop_visible : !draft.shop_visible);
      const matchesBrand = brandFilter === 'all' || (brandFilter === 'none' ? !product.brand_id : String(product.brand_id || '') === brandFilter);
      const matchesCategory = categoryFilter === 'all' || (categoryFilter === 'none' ? !product.category_id : String(product.category_id || '') === categoryFilter);
      const matchesSupplier = supplierFilter === 'all' || (supplierFilter === 'none' ? !draft.shop_supplier_id : String(draft.shop_supplier_id || '') === supplierFilter);
      return matchesText && matchesFilter && matchesBrand && matchesCategory && matchesSupplier;
    });
  }, [products, drafts, query, filter, brandFilter, categoryFilter, supplierFilter]);
  const shownProducts = filteredProducts.slice(0, limit);

  useEffect(() => { setLimit(PAGE_SIZE); }, [query, filter, brandFilter, categoryFilter, supplierFilter]);
  useEffect(() => {
    if (!sentinelRef.current || limit >= filteredProducts.length) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setLimit((current) => Math.min(current + PAGE_SIZE, filteredProducts.length));
    }, { rootMargin: '360px' });
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [limit, filteredProducts.length]);

  const setDraft = (productId, field, value) => {
    setDrafts((current) => ({ ...current, [String(productId)]: { ...current[String(productId)], [field]: value } }));
  };

  const save = async (product) => {
    const id = String(product.id);
    const draft = drafts[id] || makeDraft(product);
    const supplierId = draft.shop_supplier_id || '';
    const shopPrice = Number(draft.shop_price);
    if (draft.shop_visible && (!Number.isFinite(shopPrice) || shopPrice <= 0 || !supplierId)) {
      showToast('Set a shop price and choose one supplier before listing this product.', 'warning');
      return;
    }
    if (draft.shop_visible && !(suppliersByProduct.get(id) || []).some((row) => String(row.supplier_id) === String(supplierId))) {
      showToast('Choose a supplier that has a price record for this product.', 'warning');
      return;
    }
    setSaving(id);
    try {
      await db.saveProduct({
        ...product,
        shop_visible: Boolean(draft.shop_visible),
        shop_price: shopPrice > 0 ? shopPrice : null,
        shop_supplier_id: supplierId || null,
        shop_description: draft.shop_description.trim() || null,
      });
      await onRefresh();
      showToast(`${product.name_en || product.name_kh} shop settings saved.`, 'success');
    } catch (error) {
      showToast(error.message || 'Could not save shop settings.', 'error');
    } finally {
      setSaving('');
    }
  };

  const liveCount = products.filter((product) => product.shop_visible).length;

  return (
    <section className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-foreground"><Store className="h-5 w-5 text-rose-700"/>Telegram Shop</div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Choose what customers can shop</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Set a shop-only price and one supplying vendor for each listed item. Your regular selling prices and other supplier prices stay as they are.</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm"><strong className="text-lg">{liveCount}</strong><span className="ml-2 text-muted-foreground">products live in shop</span></div>
      </header>

      <div role="tablist" aria-label="Telegram shop administration" className="flex gap-2 border-b border-border">
        <button role="tab" aria-selected={activeSection === 'products'} onClick={() => setActiveSection('products')} className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold ${activeSection === 'products' ? 'border-rose-700 text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}><Store className="h-4 w-4"/>Products</button>
        <button role="tab" aria-selected={activeSection === 'registrations'} onClick={() => setActiveSection('registrations')} className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold ${activeSection === 'registrations' ? 'border-rose-700 text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}><Users className="h-4 w-4"/>Telegram users</button>
      </div>

      <div hidden={activeSection !== 'products'}>
      <div className="flex flex-col gap-2">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-card px-3 text-muted-foreground">
          <Search className="h-4 w-4 shrink-0"/><input className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a product by name or barcode"/>
        </label>
        <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
          <span className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground"><SlidersHorizontal className="h-4 w-4"/>Filters</span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:flex xl:flex-1">
            <select aria-label="Filter by brand" value={brandFilter} onChange={(event) => setBrandFilter(event.target.value)} className="h-10 rounded-lg border border-border bg-card px-3 text-xs text-foreground"><option value="all">All brands</option><option value="none">No brand</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select>
            <select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="h-10 rounded-lg border border-border bg-card px-3 text-xs text-foreground"><option value="all">All categories</option><option value="none">No category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
            <select aria-label="Filter by supplying vendor" value={supplierFilter} onChange={(event) => setSupplierFilter(event.target.value)} className="h-10 rounded-lg border border-border bg-card px-3 text-xs text-foreground"><option value="all">All supplying vendors</option><option value="none">No vendor assigned</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select>
            <div className="flex rounded-lg border border-border bg-card p-1">
              {[['all', 'All'], ['shown', 'In shop'], ['hidden', 'Not listed']].map(([value, label]) => <button key={value} onClick={() => setFilter(value)} className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold ${filter === value ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted'}`}>{label}</button>)}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground"><span>{shownProducts.length} of {filteredProducts.length} matching products loaded</span>{(brandFilter !== 'all' || categoryFilter !== 'all' || supplierFilter !== 'all' || filter !== 'all' || query) && <button className="font-semibold text-foreground underline" onClick={() => {setQuery('');setFilter('all');setBrandFilter('all');setCategoryFilter('all');setSupplierFilter('all');}}>Clear filters</button>}</div>

      <div className="grid gap-3 xl:grid-cols-2">
        {shownProducts.map((product) => {
          const id = String(product.id);
          const draft = drafts[id] || makeDraft(product);
          const supplierOptions = suppliersByProduct.get(id) || [];
          const dirty = JSON.stringify(draft) !== JSON.stringify(makeDraft(product));
          return (
            <article key={id} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <div className="flex items-start gap-3 border-b border-border p-4">
                <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted text-muted-foreground">
                  {product.image_url ? <img src={product.image_url} alt="" className="h-full w-full object-cover"/> : <ImageIcon className="h-6 w-6 opacity-50"/>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h2 className="truncate text-sm font-bold">{product.name_en || product.name_kh}</h2>{draft.shop_visible && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-700"><Eye className="h-3 w-3"/>Listed</span>}</div>
                  {product.name_kh && <p className="mt-1 truncate text-xs text-muted-foreground">{product.name_kh}</p>}
                  <p className="mt-1 text-[11px] text-muted-foreground">{brandNames.get(String(product.brand_id)) || 'No brand'} · {categoryNames.get(String(product.category_id)) || 'No category'}{product.barcode ? ` · ${product.barcode}` : ''}</p>
                </div>
                <label className="flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-xs font-semibold">
                  <input type="checkbox" checked={draft.shop_visible} onChange={(event) => setDraft(product.id, 'shop_visible', event.target.checked)} className="accent-rose-700"/>
                  {draft.shop_visible ? <Eye className="h-4 w-4 text-emerald-700"/> : <EyeOff className="h-4 w-4 text-muted-foreground"/>}
                  <span className="hidden sm:inline">Show in shop</span>
                </label>
              </div>
              <div className="grid gap-3 p-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs font-semibold">Shop price (USD)
                  <div className="flex h-10 items-center rounded-lg border border-border bg-background px-3"><span className="mr-2 text-muted-foreground">$</span><input type="number" min="0.01" step="0.01" value={draft.shop_price} onChange={(event) => setDraft(product.id, 'shop_price', event.target.value)} placeholder="e.g. 10.00" className="w-full bg-transparent text-sm outline-none"/></div>
                  <span className="block text-[10px] font-normal text-muted-foreground">Independent from the wholesale selling price.</span>
                </label>
                <label className="space-y-1.5 text-xs font-semibold">Supplying vendor <span className="text-rose-700">(choose one)</span>
                  <select value={draft.shop_supplier_id} onChange={(event) => setDraft(product.id, 'shop_supplier_id', event.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm font-normal outline-none">
                    <option value="">Select one vendor</option>
                    {supplierOptions.map((row) => { const supplier = suppliers.find((item) => String(item.id) === String(row.supplier_id)); return <option key={row.supplier_id} value={row.supplier_id}>{supplier?.name || 'Vendor'} · cost ${row.price.toFixed(2)}</option>; })}
                  </select>
                  <span className="block text-[10px] font-normal text-muted-foreground">Other vendor price records will not be changed.</span>
                </label>
                <label className="space-y-1.5 text-xs font-semibold sm:col-span-2">Customer product details
                  <textarea value={draft.shop_description} onChange={(event) => setDraft(product.id, 'shop_description', event.target.value)} maxLength={1000} rows={2} placeholder="Describe the product, benefits, size, or how to use it" className="w-full resize-y rounded-lg border border-border bg-background px-3 py-2 text-sm font-normal outline-none focus:ring-2 focus:ring-rose-700/20"/>
                </label>
              </div>
              <div className="flex items-center justify-between border-t border-border bg-muted/30 px-4 py-3">
                <span className="flex items-center gap-1 text-[10px] text-muted-foreground"><Tag className="h-3 w-3"/>Only the selected supplier is saved on shop orders.</span>
                <button disabled={!dirty || saving === id} onClick={() => save(product)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-foreground px-3 text-xs font-bold text-background disabled:cursor-not-allowed disabled:opacity-40">{saving === id ? 'Saving…' : <><Check className="h-4 w-4"/>Save settings</>}</button>
              </div>
            </article>
          );
        })}
      </div>
      {shownProducts.length > 0 && limit < filteredProducts.length && <div ref={sentinelRef} className="py-5 text-center text-xs text-muted-foreground">Loading more products…</div>}
      {!filteredProducts.length && <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">No products match this view.</div>}
      </div>
      <div hidden={activeSection !== 'registrations'}>
        <TelegramRegistrationsPanel />
      </div>
    </section>
  );
}
