import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, Home, Minus, Music2, Pause, Plus, Search, ShoppingBag, SlidersHorizontal, Sparkles, UserRound, X } from 'lucide-react';
import { getTelegram, initTelegramMiniApp, registerTelegramMiniAppVisit, telegramHaptic } from '../services/telegram';
import './telegram-shop.css';

const PAGE_SIZE = 12;
const CART_KEY = 'nary_telegram_shop_cart';
const safeCart = () => { try { return JSON.parse(localStorage.getItem(CART_KEY) || '{}'); } catch { return {}; } };

export default function TelegramShop() {
  const [catalog, setCatalog] = useState({ products: [], prices: [], brands: [], categories: [] });
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [query, setQuery] = useState('');
  const [brand, setBrand] = useState('all');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('featured');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [cart, setCart] = useState(safeCart);
  const [activePage, setActivePage] = useState('home');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeProduct, setActiveProduct] = useState(null);
  const [checkoutName, setCheckoutName] = useState(() => localStorage.getItem('nary_shop_customer_name') || '');
  const [checkoutPhone, setCheckoutPhone] = useState(() => localStorage.getItem('nary_shop_customer_phone') || '');
  const [checkoutAddress, setCheckoutAddress] = useState(() => localStorage.getItem('nary_shop_customer_address') || '');
  const [deliveryType, setDeliveryType] = useState('delivery');
  const [paymentSession, setPaymentSession] = useState(null);
  const [paymentState, setPaymentState] = useState('idle');
  const [paymentError, setPaymentError] = useState('');
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicUnavailable, setMusicUnavailable] = useState(false);
  const sentinel = useRef(null);
  const musicRef = useRef(null);

  useEffect(() => {
    initTelegramMiniApp();
    registerTelegramMiniAppVisit();
    const tg = getTelegram();
    if (tg?.setHeaderColor) tg.setHeaderColor('#fffaf7');
    let alive = true;
    fetch('/api/shop/catalog')
      .then(async (response) => { const result = await response.json().catch(() => ({})); if (!response.ok) throw new Error(result.error || 'Shop catalog is unavailable.'); return result; })
      .then((result) => { if (alive) { const products = result.products || []; const availableProductIds = new Set(products.map((product) => String(product.id))); setCatalog({ products, prices: result.prices || [], brands: result.brands || [], categories: result.categories || [] }); setCart((current) => Object.fromEntries(Object.entries(current).filter(([id, quantity]) => availableProductIds.has(id) && Number(quantity) > 0))); setCatalogError(''); } })
      .catch((error) => { if (alive) setCatalogError(error.message || 'Shop catalog is unavailable.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }, [cart]);

  const brandNames = useMemo(() => new Map(catalog.brands.map((item) => [String(item.id), item.name])), [catalog.brands]);
  const categoryNames = useMemo(() => new Map(catalog.categories.map((item) => [String(item.id), item.name])), [catalog.categories]);
  const priceOf = useCallback((product) => {
    return Math.round(((Number(product.shop_price) || 0) + Number.EPSILON) * 100) / 100;
  }, []);
  const supplierStock = useCallback((product) => {
    const row = catalog.prices.find((item) => String(item.product_id) === String(product.id) && String(item.supplier_id) === String(product.shop_supplier_id));
    return Number(row?.stock_qty) || 0;
  }, [catalog.prices]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const found = catalog.products.filter((p) => {
      const matchesText = !q || [p.name_en, p.name_kh, p.barcode].some((value) => String(value || '').toLowerCase().includes(q));
      return matchesText && (brand === 'all' || String(p.brand_id || '') === brand) && (category === 'all' || String(p.category_id || '') === category);
    });
    if (sort === 'price-low') found.sort((a, b) => priceOf(a) - priceOf(b));
    if (sort === 'price-high') found.sort((a, b) => priceOf(b) - priceOf(a));
    if (sort === 'name') found.sort((a, b) => (a.name_en || '').localeCompare(b.name_en || ''));
    return found;
  }, [catalog.products, query, brand, category, sort, priceOf]);
  useEffect(() => { setLimit(PAGE_SIZE); }, [query, brand, category, sort]);
  useEffect(() => {
    if (!sentinel.current || limit >= filtered.length) return undefined;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setLimit((n) => Math.min(n + PAGE_SIZE, filtered.length)); }, { rootMargin: '420px' });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [limit, filtered.length]);

  const cartItems = Object.entries(cart).flatMap(([id, quantity]) => { const product = catalog.products.find((item) => String(item.id) === id); const amount = Number(quantity); return product && Number.isFinite(amount) && amount > 0 ? [{ id, quantity: amount, product }] : []; });
  const count = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const total = cartItems.reduce((sum, item) => sum + priceOf(item.product) * item.quantity, 0);
  const deliveryFee = deliveryType === 'pickup' ? 0 : 1.5;
  const paymentTotal = Number((total + deliveryFee).toFixed(2));
  const changeQty = (product, delta) => {
    telegramHaptic('light');
    setCart((current) => { const next = { ...current }; const amount = (next[String(product.id)] || 0) + delta; if (amount <= 0) delete next[String(product.id)]; else next[String(product.id)] = amount; return next; });
  };

  const toggleMusic = async () => {
    const audio = musicRef.current;
    if (!audio || musicUnavailable) return;
    if (musicPlaying) {
      audio.pause();
      setMusicPlaying(false);
      return;
    }
    try {
      await audio.play();
      setMusicPlaying(true);
    } catch {
      setMusicUnavailable(true);
      setMusicPlaying(false);
    }
  };

  const startCheckout = async () => {
    if (!checkoutName.trim() || !checkoutPhone.trim() || (deliveryType === 'delivery' && !checkoutAddress.trim())) {
      setPaymentError('Add your name, phone, and delivery address to continue.');
      return;
    }
    setPaymentLoading(true);
    setPaymentError('');
    localStorage.setItem('nary_shop_customer_name', checkoutName.trim());
    localStorage.setItem('nary_shop_customer_phone', checkoutPhone.trim());
    localStorage.setItem('nary_shop_customer_address', checkoutAddress.trim());
    try {
      const response = await fetch('/api/payway/create-qr', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: cartItems.map(({ id: product_id, quantity }) => ({ product_id, quantity })), customer: { name: checkoutName.trim(), phone: checkoutPhone.trim(), address: checkoutAddress.trim() }, deliveryType }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not start PayWay checkout.');
      setPaymentSession(result);
      setPaymentState('pending');
    } catch (error) {
      setPaymentError(error.message || 'Could not start checkout. Please try again.');
    } finally {
      setPaymentLoading(false);
    }
  };

  useEffect(() => {
    if (!paymentSession?.tranId || paymentState !== 'pending') return undefined;
    let active = true;
    const poll = async () => {
      try {
        const response = await fetch(`/api/payway/status?tran_id=${encodeURIComponent(paymentSession.tranId)}`);
        const result = await response.json();
        if (active && result.status === 'paid') {
          setPaymentState('paid');
          setCart({});
          telegramHaptic('light');
        }
      } catch {
        // Keep the QR visible and retry while the customer completes payment.
      }
    };
    poll();
    const timer = window.setInterval(poll, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [paymentSession, paymentState]);

  return <main className="shop-shell">
    <header className="shop-topbar"><div className="shop-mark"><span className="shop-mark-icon"><Sparkles size={17} /></span><span>NARY <small>BEAUTY SHOP</small></span></div><div className="shop-top-actions"><button className="shop-music-toggle" onClick={toggleMusic} disabled={musicUnavailable} aria-label={musicPlaying ? 'Pause background music' : 'Play background music'} title={musicUnavailable ? 'Add the shop music file to enable music' : 'Background music'}>{musicPlaying ? <Pause size={16}/> : <Music2 size={16}/>}<span>{musicUnavailable ? 'Music soon' : musicPlaying ? 'Pause' : 'Music'}</span></button><audio ref={musicRef} src="/shop-music.mp3" loop preload="none" onError={() => {setMusicUnavailable(true);setMusicPlaying(false);}}/></div></header>
    {activePage === 'home' && <>
    <section className="shop-hero"><div className="shop-hero-copy"><span className="shop-eyebrow">YOUR BEAUTY, YOUR WAY</span><h1>A little glow<br />goes a long way.</h1><p>Discover skincare picks made for your everyday ritual.</p><a href="#shop-products" onClick={() => telegramHaptic('light')}>Explore collection <span>↓</span></a></div><div className="shop-hero-art"><div className="shop-orb shop-orb-one"/><div className="shop-orb shop-orb-two"/><span>✿</span></div></section>
    <section className="shop-content" id="shop-products">
      <div className="shop-section-heading"><div><span className="shop-eyebrow">THE COLLECTION</span><h2>Find your favorite</h2></div><span className="shop-result-count">{filtered.length} items</span></div>
      <label className="shop-search"><Search size={18}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products"/><SlidersHorizontal size={17}/></label>
      <div className="shop-filter-label">BRANDS</div><div className="shop-chips"><button className={brand === 'all' ? 'active' : ''} onClick={() => setBrand('all')}>All brands</button>{catalog.brands.map((item) => <button key={item.id} className={brand === String(item.id) ? 'active' : ''} onClick={() => setBrand(String(item.id))}>{item.name}</button>)}</div>
      <div className="shop-categories">{catalog.categories.map((item) => <button key={item.id} className={category === String(item.id) ? 'active' : ''} onClick={() => setCategory(category === String(item.id) ? 'all' : String(item.id))}>{item.name}</button>)}</div>
      <div className="shop-sort"><span>{category === 'all' ? 'All skincare' : categoryNames.get(category)}</span><label><select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort products"><option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="name">Name</option></select><ChevronDown size={14}/></label></div>
      {loading ? <div className="shop-loading"><span/>Gathering your favorites…</div> : catalogError ? <div className="shop-empty"><span>♡</span><h3>Shop is taking a moment</h3><p>{catalogError}</p><button onClick={() => window.location.reload()}>Try again</button></div> : filtered.length === 0 ? <div className="shop-empty"><span>♡</span><h3>No products found</h3><p>Try another search or filter.</p><button onClick={() => {setQuery('');setBrand('all');setCategory('all');}}>Clear filters</button></div> : <div className="shop-grid">{filtered.slice(0, limit).map((product) => {
        const image = product.image_url || product.image;
        const quantity = cart[String(product.id)] || 0;
        return <article className="shop-product" key={product.id}>
          <button className="shop-product-image" onClick={() => setActiveProduct(product)} aria-label={`View ${product.name_en || product.name_kh}`}>
            {image ? <img src={image} alt={product.name_en || product.name_kh} loading="lazy"/> : <div className="shop-image-placeholder"><span>{(product.name_en || product.name_kh || 'N').slice(0,1).toUpperCase()}</span><small>NARY BEAUTY</small></div>}
            {product.brand_id && brandNames.has(String(product.brand_id)) && <span className="shop-brand-tag">{brandNames.get(String(product.brand_id))}</span>}
          </button>
          <div className="shop-product-info"><button className="shop-product-name" onClick={() => setActiveProduct(product)}>{product.name_en || product.name_kh || 'Beauty essential'}</button>{product.name_kh && product.name_en && product.name_kh !== product.name_en && <span className="shop-khmer">{product.name_kh}</span>}<div className="shop-product-bottom"><strong>${priceOf(product).toFixed(2)}</strong>{quantity ? <div className="shop-qty"><button aria-label="Remove one" onClick={() => changeQty(product,-1)}><Minus size={14}/></button><b>{quantity}</b><button aria-label="Add one" onClick={() => changeQty(product,1)}><Plus size={14}/></button></div> : <button className="shop-add" aria-label={`Add ${product.name_en || product.name_kh} to cart`} onClick={() => changeQty(product,1)}><Plus size={15}/><span>Add</span></button>}</div></div>
        </article>;
      })}</div>}
      <div ref={sentinel} className="shop-sentinel">{limit < filtered.length ? 'Loading more…' : filtered.length ? 'You’re all caught up ✨' : ''}</div>
    </section>
    <footer className="shop-footer">Made for your everyday glow <span>♡</span></footer>
    </>}

    {activePage === 'cart' && <section className="shop-page shop-cart-page">
      <div className="shop-page-heading"><span className="shop-eyebrow">YOUR SELECTION</span><h1>{paymentState === 'paid' ? 'Payment confirmed' : paymentSession ? 'Scan to pay' : 'Shopping bag'} <small>({count})</small></h1></div>
      {paymentState === 'paid' ? <div className="shop-payment-success"><span><Check size={28}/></span><h3>Payment received</h3><p>Your order <strong>{paymentSession?.tranId}</strong> is confirmed. Thank you for shopping with Nary Beauty.</p><button onClick={() => {setPaymentSession(null);setPaymentState('idle');setActivePage('home');}}>Continue shopping</button></div> : paymentSession ? <div className="shop-payment-view"><span className="shop-eyebrow">ORDER {paymentSession.tranId}</span><h3>Scan with any KHQR banking app</h3>{paymentSession.sandbox && <span className="shop-sandbox-note">Sandbox test · no real payment</span>}<div className="shop-payment-qr">{paymentSession.qrImage ? <img src={paymentSession.qrImage} alt="ABA KHQR payment code"/> : paymentSession.qrString ? <img src={`https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(paymentSession.qrString)}`} alt="ABA KHQR payment code"/> : <div className="shop-qr-missing">QR image unavailable. Please try again.</div>}</div><strong>${Number(paymentSession.amount).toFixed(2)} USD</strong><p><span className="shop-pending-dot"/>Waiting for payment confirmation…</p>{paymentSession.deeplink && <a className="shop-open-aba" href={paymentSession.deeplink}>Open ABA Mobile</a>}{paymentSession.checkoutUrl && <a className="shop-open-aba" href={paymentSession.checkoutUrl} target="_blank" rel="noreferrer">Open secure PayWay checkout</a>}<small>Keep this screen open. We’ll confirm your payment automatically.</small></div> : <>
        <div className="shop-page-cart-items">{count === 0 ? <div className="shop-bag-empty"><ShoppingBag/><p>Your bag is waiting for something lovely.</p><button onClick={() => setActivePage('home')}>Browse products</button></div> : cartItems.map(({ id, quantity, product }) => <div className="shop-bag-item" key={id}><div className="shop-bag-thumb">{(product.image_url || product.image) ? <img src={product.image_url || product.image} alt=""/> : <span>{(product.name_en || 'N').slice(0,1)}</span>}</div><div className="shop-bag-item-info"><strong>{product.name_en || product.name_kh}</strong><span>${priceOf(product).toFixed(2)}</span><div className="shop-qty"><button onClick={() => changeQty(product,-1)} aria-label="Remove one"><Minus size={14}/></button><b>{quantity}</b><button onClick={() => changeQty(product,1)} aria-label="Add one"><Plus size={14}/></button></div></div><strong className="shop-line-total">${(priceOf(product)*quantity).toFixed(2)}</strong></div>)}</div>
        {count > 0 && <>
          <div className="shop-checkout-form"><div className="shop-checkout-form-heading">Where should we send your order?</div><label>Name<input value={checkoutName} onChange={(e) => setCheckoutName(e.target.value)} autoComplete="name" placeholder="Your name"/></label><label>Phone<input value={checkoutPhone} onChange={(e) => setCheckoutPhone(e.target.value)} autoComplete="tel" inputMode="tel" placeholder="Your phone number"/></label><div className="shop-delivery-options"><button className={deliveryType === 'delivery' ? 'active' : ''} onClick={() => setDeliveryType('delivery')}>Delivery <small>+$1.50</small></button><button className={deliveryType === 'pickup' ? 'active' : ''} onClick={() => setDeliveryType('pickup')}>Store pickup <small>Free</small></button></div>{deliveryType === 'delivery' && <label>Delivery address<input value={checkoutAddress} onChange={(e) => setCheckoutAddress(e.target.value)} autoComplete="street-address" placeholder="House, street, area"/></label>}</div>
          <div className="shop-bag-bottom"><div className="shop-total-line"><span>Subtotal</span><strong>${total.toFixed(2)}</strong></div><div className="shop-total-line shop-delivery-line"><span>{deliveryType === 'delivery' ? 'Delivery' : 'Pickup'}</span><strong>{deliveryType === 'delivery' ? `$${deliveryFee.toFixed(2)}` : 'Free'}</strong></div><div className="shop-total-line shop-total-final"><span>Total</span><strong>${paymentTotal.toFixed(2)}</strong></div>{paymentError && <p className="shop-payment-error">{paymentError}</p>}<button disabled={!count || paymentLoading} className="shop-checkout shop-checkout-ready" onClick={startCheckout}>{paymentLoading ? 'Preparing secure payment…' : 'Pay securely with KHQR'} <span>ABA</span></button></div>
        </>}
      </>}
    </section>}

    {activePage === 'profile' && <section className="shop-page shop-profile-page">
      <div className="shop-page-heading"><span className="shop-eyebrow">YOUR DETAILS</span><h1>Profile</h1></div>
      <div className="shop-profile-card"><div className="shop-profile-intro"><span className="shop-profile-avatar"><UserRound size={22}/></span><div><strong>{getTelegram()?.initDataUnsafe?.user?.first_name || 'Shop customer'}</strong><small>{getTelegram()?.initDataUnsafe?.user?.username ? `@${getTelegram().initDataUnsafe.user.username}` : 'Telegram Mini App'}</small></div></div><div className="shop-checkout-form"><label>Name<input value={checkoutName} onChange={(e) => setCheckoutName(e.target.value)} autoComplete="name" placeholder="Your name"/></label><label>Phone<input value={checkoutPhone} onChange={(e) => setCheckoutPhone(e.target.value)} autoComplete="tel" inputMode="tel" placeholder="Your phone number"/></label><label>Delivery address<input value={checkoutAddress} onChange={(e) => setCheckoutAddress(e.target.value)} autoComplete="street-address" placeholder="House, street, area"/></label><button className="shop-detail-add" onClick={() => {localStorage.setItem('nary_shop_customer_name', checkoutName.trim());localStorage.setItem('nary_shop_customer_phone', checkoutPhone.trim());localStorage.setItem('nary_shop_customer_address', checkoutAddress.trim());telegramHaptic('light');}}>Save profile</button></div></div>
      <p className="shop-profile-note">Your contact and delivery details stay on this device and are used to speed up checkout.</p>
    </section>}

    <nav className="shop-bottom-nav" aria-label="Shop navigation">
      <button className={activePage === 'home' ? 'active' : ''} aria-current={activePage === 'home' ? 'page' : undefined} onClick={() => {setActivePage('home');window.scrollTo({top:0,behavior:'smooth'});}}><Home size={20}/><span>Home</span></button>
      <button className={activePage === 'cart' ? 'active' : ''} aria-current={activePage === 'cart' ? 'page' : undefined} onClick={() => {setActivePage('cart');window.scrollTo({top:0,behavior:'smooth'});}}><span className="shop-nav-icon"><ShoppingBag size={20}/>{count > 0 && <i>{count}</i>}</span><span>Cart</span></button>
      <button className={activePage === 'profile' ? 'active' : ''} aria-current={activePage === 'profile' ? 'page' : undefined} onClick={() => {setActivePage('profile');window.scrollTo({top:0,behavior:'smooth'});}}><UserRound size={20}/><span>Profile</span></button>
    </nav>
    {filtersOpen && <div className="shop-overlay shop-filter-overlay" onMouseDown={(e) => {if(e.target===e.currentTarget)setFiltersOpen(false);}}><section className="shop-filter-sheet"><header><div><span className="shop-eyebrow">MAKE IT YOURS</span><h2>Find the right fit</h2></div><button onClick={() => setFiltersOpen(false)} aria-label="Close filters"><X/></button></header><label className="shop-search"><Search size={17}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products"/></label><div className="shop-sheet-label">BRAND</div><div className="shop-chips"><button className={brand === 'all' ? 'active' : ''} onClick={() => setBrand('all')}>All brands</button>{catalog.brands.map((item) => <button key={item.id} className={brand === String(item.id) ? 'active' : ''} onClick={() => setBrand(brand === String(item.id) ? 'all' : String(item.id))}>{item.name}</button>)}</div><div className="shop-sheet-label">CATEGORY</div><div className="shop-chips">{catalog.categories.map((item) => <button key={item.id} className={category === String(item.id) ? 'active' : ''} onClick={() => setCategory(category === String(item.id) ? 'all' : String(item.id))}>{item.name}</button>)}</div><div className="shop-sheet-label">SORT BY</div><div className="shop-sheet-sorts">{[['featured','Featured'],['price-low','Price: low to high'],['price-high','Price: high to low'],['name','Name']].map(([value,label]) => <button key={value} className={sort === value ? 'active' : ''} onClick={() => setSort(value)}>{label}</button>)}</div><div className="shop-sheet-actions"><button onClick={() => {setQuery('');setBrand('all');setCategory('all');setSort('featured');}}>Reset</button><button className="shop-sheet-show" onClick={() => setFiltersOpen(false)}>Show {filtered.length} {filtered.length === 1 ? 'item' : 'items'} <ArrowLeft size={15}/></button></div></section></div>}
    {activeProduct && <div className="shop-overlay" onMouseDown={(e) => {if(e.target===e.currentTarget)setActiveProduct(null);}}><section className="shop-detail"><button className="shop-close" onClick={() => setActiveProduct(null)} aria-label="Close"><X/></button><div className="shop-detail-image">{activeProduct.image_url || activeProduct.image ? <img src={activeProduct.image_url || activeProduct.image} alt={activeProduct.name_en || activeProduct.name_kh}/> : <div className="shop-image-placeholder"><span>{(activeProduct.name_en || 'N').slice(0,1)}</span></div>}</div><div className="shop-detail-body"><span className="shop-eyebrow">{brandNames.get(String(activeProduct.brand_id)) || 'NARY BEAUTY'}{categoryNames.get(String(activeProduct.category_id)) ? ` · ${categoryNames.get(String(activeProduct.category_id))}` : ''}</span><h2>{activeProduct.name_en || activeProduct.name_kh}</h2>{activeProduct.name_kh && <p>{activeProduct.name_kh}</p>}<strong>${priceOf(activeProduct).toFixed(2)}</strong>{activeProduct.shop_description && <p className="shop-product-description">{activeProduct.shop_description}</p>}<div className="shop-detail-facts">{activeProduct.barcode && <span>Product code <b>{activeProduct.barcode}</b></span>}<span>Supplier stock <b>{supplierStock(activeProduct) > 0 ? `${supplierStock(activeProduct)} available` : 'Check availability'}</b></span></div><button className="shop-detail-add" onClick={() => {changeQty(activeProduct,1);setActiveProduct(null);}}><Plus size={18}/> Add to bag</button></div></section></div>}
  </main>;
}
