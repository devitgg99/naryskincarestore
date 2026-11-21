import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  Search,
  Sparkles,
  LogOut,
  Sun,
  Moon,
  Filter,
  X,
  ShoppingBag,
  Send,
  Layers,
  Infinity as InfinityIcon,
  ArrowUp,
  ArrowRight,
} from 'lucide-react';
import { telegramHaptic, setTelegramBackButton } from '../services/telegram';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import CatalogProductCard from './catalog/components/CatalogProductCard';
import ProductDetailDialog from './catalog/components/ProductDetailDialog';
import CatalogPagination from './catalog/components/CatalogPagination';
import CatalogInfiniteScroll from './catalog/components/CatalogInfiniteScroll';
import CustomerOrderBagModal from './catalog/components/CustomerOrderBagModal';
import OrderSuccessDialog from './catalog/components/OrderSuccessDialog';
import { useCustomerCart } from '../hooks/useCustomerCart';

export default function UserProductCatalog({
  products = [],
  brands = [],
  categories = [],
  prices = [],
  currentUser,
  onLogout,
  theme,
  toggleTheme,
  showToast,
  onOrderSubmitted,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState('default'); // 'default' | 'price-asc' | 'price-desc' | 'name-asc'
  const [selectedProductDetails, setSelectedProductDetails] = useState(null);

  // Customer Shopping Bag & Checkout Dialogs
  const cart = useCustomerCart(currentUser?.id);
  const [isCartModalOpen, setIsCartModalOpen] = useState(false);
  const [placedOrderData, setPlacedOrderData] = useState(null);

  // Performance Navigation States: Pagination vs Infinite Scroll
  const [displayMode, setDisplayMode] = useState(
    () => localStorage.getItem('wsp_catalog_display_mode') || 'pagination'
  );
  const [pageSize, setPageSize] = useState(
    () => Number(localStorage.getItem('wsp_catalog_page_size')) || 24
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [infiniteLoadedCount, setInfiniteLoadedCount] = useState(pageSize);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const catalogSectionRef = useRef(null);

  // Sync Telegram native BackButton with modal states (bag modal > product detail > inactive)
  useEffect(() => {
    if (placedOrderData) {
      telegramHaptic('light');
      setTelegramBackButton(true, () => {
        setPlacedOrderData(null);
      });
    } else if (isCartModalOpen) {
      telegramHaptic('light');
      setTelegramBackButton(true, () => {
        setIsCartModalOpen(false);
      });
    } else if (selectedProductDetails) {
      telegramHaptic('light');
      setTelegramBackButton(true, () => {
        setSelectedProductDetails(null);
      });
    } else {
      setTelegramBackButton(false);
    }
    return () => {
      setTelegramBackButton(false);
    };
  }, [placedOrderData, isCartModalOpen, selectedProductDetails]);

  // Monitor scroll position for Floating "Back to Top" button
  useEffect(() => {
    const handleScroll = () => {
      const parentScroll = catalogSectionRef.current?.closest('.overflow-y-auto')?.scrollTop || 0;
      const winScroll = window.scrollY || 0;
      setShowScrollTop(winScroll > 350 || parentScroll > 350);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    const scrollContainer = catalogSectionRef.current?.closest('.overflow-y-auto');
    if (scrollContainer) {
      scrollContainer.addEventListener('scroll', handleScroll, { passive: true });
    }

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (scrollContainer) {
        scrollContainer.removeEventListener('scroll', handleScroll);
      }
    };
  }, []);

  const scrollToTop = useCallback(() => {
    telegramHaptic('light');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const scrollContainer = catalogSectionRef.current?.closest('.overflow-y-auto');
    if (scrollContainer) {
      scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (catalogSectionRef.current) {
      catalogSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const brandMap = useMemo(() => {
    const map = {};
    brands.forEach((b) => { map[b.id] = b.name; });
    return map;
  }, [brands]);

  const categoryMap = useMemo(() => {
    const map = {};
    categories.forEach((c) => { map[c.id] = c.name; });
    return map;
  }, [categories]);

  const stockByProduct = useMemo(() => {
    const stock = new Map();
    prices.forEach((entry) => {
      const quantity = Math.max(0, Number(entry.stock_qty) || 0);
      stock.set(entry.product_id, (stock.get(entry.product_id) || 0) + quantity);
    });
    return stock;
  }, [prices]);

  const getProductSellingPrice = useCallback((product) => {
    if (product.selling_price && Number(product.selling_price) > 0) {
      return Number(product.selling_price);
    }
    const prodPrices = prices.filter((p) => p.product_id === product.id && p.price > 0);
    if (prodPrices.length > 0) {
      const maxSp = Math.max(...prodPrices.map((p) => Number(p.price)));
      return maxSp + 0.20;
    }
    return (Number(product.base_price) || 0) + 0.20;
  }, [prices]);

  const filteredProducts = useMemo(() => {
    return products
      .filter((product) => {
        if (searchTerm.trim()) {
          const query = searchTerm.toLowerCase().trim();
          const matchKh = (product.name_kh || '').toLowerCase().includes(query);
          const matchEn = (product.name_en || '').toLowerCase().includes(query);
          const matchBarcode = (product.barcode || '').toLowerCase().includes(query);
          if (!matchKh && !matchEn && !matchBarcode) return false;
        }

        if (selectedBrand !== 'all') {
          if (selectedBrand === 'none') {
            if (product.brand_id) return false;
          } else if (product.brand_id !== selectedBrand) {
            return false;
          }
        }

        if (selectedCategory !== 'all') {
          if (selectedCategory === 'none') {
            if (product.category_id) return false;
          } else if (product.category_id !== selectedCategory) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        const priceA = getProductSellingPrice(a);
        const priceB = getProductSellingPrice(b);

        if (sortBy === 'price-asc') return priceA - priceB;
        if (sortBy === 'price-desc') return priceB - priceA;
        if (sortBy === 'name-asc') return (a.name_en || '').localeCompare(b.name_en || '');
        return 0;
      });
  }, [products, searchTerm, selectedBrand, selectedCategory, sortBy, getProductSellingPrice]);

  const totalItems = filteredProducts.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  // Keep active page within bounds without extra effect state cascades
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  // Filter change handlers that reset pagination position smoothly
  const handleSearchChange = (val) => {
    setSearchTerm(val);
    setCurrentPage(1);
    setInfiniteLoadedCount(pageSize);
  };

  const handleBrandChange = (val) => {
    setSelectedBrand(val);
    setCurrentPage(1);
    setInfiniteLoadedCount(pageSize);
  };

  const handleCategoryChange = (val) => {
    setSelectedCategory(val);
    setCurrentPage(1);
    setInfiniteLoadedCount(pageSize);
  };

  const handleSortChange = (val) => {
    setSortBy(val);
    setCurrentPage(1);
    setInfiniteLoadedCount(pageSize);
  };

  const handleResetFilters = () => {
    setSelectedBrand('all');
    setSelectedCategory('all');
    setSearchTerm('');
    setSortBy('default');
    setCurrentPage(1);
    setInfiniteLoadedCount(pageSize);
  };

  // Determine current slice of products for optimal DOM performance
  const displayedProducts = useMemo(() => {
    if (displayMode === 'infinite') {
      return filteredProducts.slice(0, infiniteLoadedCount);
    }
    const startIndex = (safeCurrentPage - 1) * pageSize;
    return filteredProducts.slice(startIndex, startIndex + pageSize);
  }, [filteredProducts, displayMode, safeCurrentPage, pageSize, infiniteLoadedCount]);

  const handlePageChange = useCallback((newPage) => {
    setCurrentPage(newPage);
    telegramHaptic('light');

    // Scroll smoothly to catalog top on page navigation
    if (catalogSectionRef.current) {
      catalogSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handlePageSizeChange = useCallback((newSize) => {
    setPageSize(newSize);
    setCurrentPage(1);
    setInfiniteLoadedCount(newSize);
    localStorage.setItem('wsp_catalog_page_size', String(newSize));
    telegramHaptic('light');
  }, []);

  const handleDisplayModeChange = useCallback((mode) => {
    setDisplayMode(mode);
    setCurrentPage(1);
    setInfiniteLoadedCount(pageSize);
    localStorage.setItem('wsp_catalog_display_mode', mode);
    telegramHaptic('medium');
  }, [pageSize]);

  const handleLoadMore = useCallback(() => {
    if (isLoadingMore || infiniteLoadedCount >= filteredProducts.length) return;
    setIsLoadingMore(true);
    telegramHaptic('light');

    // Smooth chunk append
    setTimeout(() => {
      setInfiniteLoadedCount((prev) => Math.min(prev + pageSize, filteredProducts.length));
      setIsLoadingMore(false);
    }, 150);
  }, [isLoadingMore, infiniteLoadedCount, filteredProducts.length, pageSize]);

  const hasActiveFilters = selectedBrand !== 'all' || selectedCategory !== 'all' || searchTerm.trim() !== '';

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans pb-16 sm:pb-8">
      {/* User Header Navigation */}
      <header className="sticky top-0 z-40 h-16 border-b border-border bg-card/90 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between no-print">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#000080] flex items-center justify-center font-black text-white shadow-xs text-sm tracking-tight">
            WP
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-extrabold text-sm sm:text-base tracking-wider text-foreground leading-tight">
                WHOLESALE
              </h1>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5 font-semibold">
                Customer Catalog
              </Badge>
            </div>
            <p className="text-[10px] font-bold text-[#000080] dark:text-blue-400 tracking-widest uppercase">
              Product Showcase
            </p>
          </div>
        </div>

        {/* User Account & Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Order Bag Header Pill */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              telegramHaptic('medium');
              setIsCartModalOpen(true);
            }}
            className="relative h-9 px-3 gap-2 border-border text-foreground hover:border-[#000080]/60 hover:bg-[#000080]/5 cursor-pointer"
            title="View Order Bag"
          >
            <div className="relative">
              <ShoppingBag className="w-4 h-4 text-[#000080] dark:text-blue-400" />
              {cart.totalItems > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-emerald-600 text-white font-mono text-[9px] font-bold px-1 min-w-3.5 h-3.5 flex items-center justify-center rounded-full animate-scale-in">
                  {cart.totalItems}
                </span>
              )}
            </div>
            <span className="text-xs font-bold font-mono">
              {cart.totalItems > 0 ? `$${cart.subtotal.toFixed(2)}` : 'Bag'}
            </span>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            className="h-9 w-9 text-muted-foreground hover:text-foreground cursor-pointer"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-[#000080]" />}
          </Button>

          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted border border-border">
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs ${
                currentUser?.isTelegram
                  ? 'bg-[#0088cc] text-white'
                  : 'bg-[#000080]/10 text-[#000080] dark:text-blue-400'
              }`}
            >
              {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'U'}
            </div>
            <div className="text-left">
              <span className="text-xs font-semibold text-foreground block leading-tight">
                {currentUser?.name || 'Customer'}
              </span>
              {currentUser?.isTelegram ? (
                <span className="text-[9px] text-[#0088cc] flex items-center gap-0.5 leading-none font-semibold">
                  <Send className="w-2.5 h-2.5" /> Telegram
                </span>
              ) : (
                <span className="text-[9px] text-muted-foreground block leading-none font-medium">
                  Browsing Mode
                </span>
              )}
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={onLogout}
            className="h-9 gap-1.5 text-xs font-semibold border-border text-muted-foreground hover:text-destructive hover:border-destructive/40 cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </Button>
        </div>
      </header>

      {/* Main Catalog Body */}
      <main
        ref={catalogSectionRef}
        className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6"
      >
        {/* Welcome & Search Banner */}
        <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-card via-muted/30 to-card border border-border shadow-xs relative overflow-hidden">
          <div className="max-w-2xl space-y-2 relative z-10">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#000080]/10 text-[#000080] dark:text-blue-400 text-xs font-semibold border border-[#000080]/20 mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Official Wholesale Catalog</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Browse Products &amp; Order Instantly
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              Explore authentic skincare and beauty supplies with current retail prices. Tap &quot;Add&quot; on items to build your routine and send orders directly via Telegram!
            </p>

            <div className="pt-3">
              <div className="relative max-w-lg">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  type="text"
                  placeholder="Search products by name in Khmer, English or Barcode..."
                  value={searchTerm}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="pl-10 pr-9 h-11 bg-background text-sm rounded-xl border-border focus:border-[#000080] shadow-xs"
                />
                {searchTerm && (
                  <button
                    onClick={() => handleSearchChange('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Filter Toolbar & View Mode Switcher */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5 p-3.5 bg-card rounded-xl border border-border shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider mr-1">
              <Filter className="w-3.5 h-3.5" />
              <span>Filters:</span>
            </div>

            <select
              value={selectedBrand}
              onChange={(e) => handleBrandChange(e.target.value)}
              className="h-8.5 px-2.5 rounded-lg border border-border bg-background text-foreground text-xs font-medium focus:outline-none focus:ring-1 focus:ring-[#000080]"
            >
              <option value="all">All Brands ({brands.length})</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
              <option value="none">Unbranded</option>
            </select>

            <select
              value={selectedCategory}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="h-8.5 px-2.5 rounded-lg border border-border bg-background text-foreground text-xs font-medium focus:outline-none focus:ring-1 focus:ring-[#000080]"
            >
              <option value="all">All Categories ({categories.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
              <option value="none">Uncategorized</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => handleSortChange(e.target.value)}
              className="h-8.5 px-2.5 rounded-lg border border-border bg-background text-foreground text-xs font-medium focus:outline-none focus:ring-1 focus:ring-[#000080]"
            >
              <option value="default">Sort: Default</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="name-asc">Name: A to Z</option>
            </select>

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="h-8.5 text-xs text-muted-foreground hover:text-foreground px-2 cursor-pointer"
              >
                <X className="w-3 h-3 mr-1" />
                Reset
              </Button>
            )}
          </div>

          {/* Right: Item Stats & Display Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-border">
            <div className="text-xs text-muted-foreground font-medium">
              {displayMode === 'pagination' ? (
                <span>
                  Page <strong className="text-foreground">{safeCurrentPage}</strong> of{' '}
                  <strong className="text-foreground">{totalPages}</strong> ({totalItems} products)
                </span>
              ) : (
                <span>
                  Showing <strong className="text-foreground">{displayedProducts.length}</strong> of{' '}
                  <strong className="text-foreground">{totalItems}</strong> products
                </span>
              )}
            </div>

            {/* Segmented Control for Navigation Modes */}
            <div
              className="inline-flex items-center bg-muted/80 p-0.5 rounded-lg border border-border"
              role="group"
              aria-label="Catalog browsing mode"
            >
              <button
                type="button"
                onClick={() => handleDisplayModeChange('pagination')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  displayMode === 'pagination'
                    ? 'bg-card text-foreground shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                title="Pagination Mode: View products page by page"
              >
                <Layers className="w-3.5 h-3.5 text-[#000080] dark:text-blue-400" />
                <span>Pages</span>
              </button>
              <button
                type="button"
                onClick={() => handleDisplayModeChange('infinite')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  displayMode === 'infinite'
                    ? 'bg-card text-foreground shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                title="Infinite Scroll Mode: Automatically load more products as you scroll"
              >
                <InfinityIcon className="w-3.5 h-3.5 text-[#000080] dark:text-blue-400" />
                <span>Infinite Scroll</span>
              </button>
            </div>
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="p-12 text-center rounded-2xl bg-card border border-border">
            <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-3 text-muted-foreground">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-foreground">No Products Found</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              We couldn&apos;t find any products matching your current search or filter criteria. Try clearing filters or searching another keyword.
            </p>
            {hasActiveFilters && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                className="mt-4 text-xs cursor-pointer"
              >
                Clear Filters
              </Button>
            )}
          </div>
        ) : (
          <div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {displayedProducts.map((product) => (
                <CatalogProductCard
                  key={product.id}
                  product={product}
                  sellingPrice={getProductSellingPrice(product)}
                  brandName={product.brand_id ? brandMap[product.brand_id] : null}
                  categoryName={product.category_id ? categoryMap[product.category_id] : null}
                  inStock={(stockByProduct.get(product.id) || 0) > 0}
                  onSelectProduct={setSelectedProductDetails}
                  inCartQty={cart.getItemQuantity(product.id)}
                  onAddToCart={(prod, price) => cart.addToCart(prod, price, 1)}
                  onIncrement={(prod, price) => cart.addToCart(prod, price, 1)}
                  onDecrement={(prod) => cart.decrementItem(prod.id, 1)}
                />
              ))}
            </div>

            {/* Mode-Specific Pagination or Infinite Scroll Controls */}
            {displayMode === 'pagination' ? (
              <CatalogPagination
                currentPage={safeCurrentPage}
                totalPages={totalPages}
                totalItems={totalItems}
                pageSize={pageSize}
                pageSizeOptions={[12, 24, 48, 96]}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
              />
            ) : (
              <CatalogInfiniteScroll
                hasMore={infiniteLoadedCount < totalItems}
                isLoadingMore={isLoadingMore}
                onLoadMore={handleLoadMore}
                currentCount={displayedProducts.length}
                totalItems={totalItems}
              />
            )}
          </div>
        )}
      </main>

      {/* Product Quick-View Detail Modal */}
      <ProductDetailDialog
        key={selectedProductDetails?.id || 'none'}
        product={selectedProductDetails}
        sellingPrice={selectedProductDetails ? getProductSellingPrice(selectedProductDetails) : 0}
        brandName={selectedProductDetails?.brand_id ? brandMap[selectedProductDetails.brand_id] : null}
        categoryName={selectedProductDetails?.category_id ? categoryMap[selectedProductDetails.category_id] : null}
        inStock={selectedProductDetails ? (stockByProduct.get(selectedProductDetails.id) || 0) > 0 : false}
        onClose={() => setSelectedProductDetails(null)}
        inCartQty={selectedProductDetails ? cart.getItemQuantity(selectedProductDetails.id) : 0}
        onAddToCart={(prod, price, qty) => cart.setCartQuantity(prod.id, qty, prod, price)}
      />

      {/* Customer Order Bag Modal / Checkout Drawer */}
      <CustomerOrderBagModal
        isOpen={isCartModalOpen}
        onClose={() => setIsCartModalOpen(false)}
        cart={cart}
        currentUser={currentUser}
        onOrderSuccess={(orderSummary) => {
          setPlacedOrderData(orderSummary);
          if (onOrderSubmitted) onOrderSubmitted();
        }}
        showToast={showToast}
      />

      {/* Order Placed Success Confirmation Dialog */}
      <OrderSuccessDialog
        isOpen={!!placedOrderData}
        onClose={() => setPlacedOrderData(null)}
        orderData={placedOrderData}
      />

      {/* Floating Order Bag Bottom Bar (Visible whenever cart has items) */}
      {cart.totalItems > 0 && !isCartModalOpen && !selectedProductDetails && (
        <aside 
          aria-label="Shopping Cart Summary"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 z-40 sm:max-w-md animate-fade-slide pointer-events-auto"
        >
          <div className="bg-[#000080] dark:bg-blue-600 text-white p-3 sm:px-5 sm:py-3.5 rounded-2xl shadow-2xl flex items-center justify-between gap-3 border border-white/10 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <div className="relative">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                  <ShoppingBag className="w-5 h-5 text-white" />
                </div>
                <Badge className="absolute -top-1.5 -right-1.5 bg-emerald-500 text-white font-mono text-[10px] font-bold px-1.5 py-0 h-4 rounded-full border border-[#000080]">
                  {cart.totalItems}
                </Badge>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm sm:text-base font-mono">
                    ${cart.subtotal.toFixed(2)}
                  </span>
                  <span className="text-[11px] text-white/80 font-medium">
                    ({cart.uniqueItemsCount} {cart.uniqueItemsCount === 1 ? 'item' : 'items'})
                  </span>
                </div>
                <span className="text-[10px] text-white/70 block">
                  ≈ {Math.round(cart.subtotal * 4100 / 100 * 100).toLocaleString()} ៛
                </span>
              </div>
            </div>

            <Button
              onClick={() => {
                telegramHaptic('medium');
                setIsCartModalOpen(true);
              }}
              className="h-9 px-4 bg-white text-[#000080] hover:bg-white/90 font-black text-xs rounded-xl shadow-sm gap-1.5 cursor-pointer shrink-0"
            >
              <span>View Bag</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </aside>
      )}

      {/* Floating Back to Top Button */}
      {showScrollTop && (
        <button
          type="button"
          onClick={scrollToTop}
          className={`fixed z-40 p-3 rounded-full bg-[#000080] hover:bg-[#000080]/90 text-white shadow-xl hover:shadow-2xl transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#000080] dark:bg-blue-600 dark:hover:bg-blue-500 animate-fade-slide cursor-pointer ${
            cart.totalItems > 0 ? 'bottom-22 sm:bottom-22 right-6' : 'bottom-6 right-6'
          }`}
          title="Back to Top"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      <footer className="w-full py-4 px-6 text-center text-xs text-muted-foreground border-t border-border mt-auto">
        © 2026 Wholesale Portal System • Customer Product Showcase
      </footer>
    </div>
  );
}
