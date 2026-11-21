import { useState } from 'react';
import { Eye, ImageIcon, Plus, Minus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { telegramHaptic } from '../../../services/telegram';

/**
 * CatalogProductCard — Customer showcase grid card showing photo with lazy loading,
 * brand pill, category, Khmer/English names, retail price, quick-view action,
 * and direct 1-tap cart quantity controls.
 */
export default function CatalogProductCard({
  product,
  sellingPrice,
  brandName,
  categoryName,
  inStock = true,
  onSelectProduct,
  inCartQty = 0,
  onAddToCart,
  onIncrement,
  onDecrement,
}) {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  const handleAdd = (e) => {
    e.stopPropagation();
    telegramHaptic('medium');
    if (onAddToCart) {
      onAddToCart(product, sellingPrice);
    }
  };

  const handleIncrement = (e) => {
    e.stopPropagation();
    telegramHaptic('light');
    if (onIncrement) {
      onIncrement(product, sellingPrice);
    }
  };

  const handleDecrement = (e) => {
    e.stopPropagation();
    telegramHaptic('light');
    if (onDecrement) {
      onDecrement(product);
    }
  };

  return (
    <Card
      className={`group overflow-hidden rounded-2xl border bg-card transition-all duration-200 flex flex-col justify-between ${
        inCartQty > 0
          ? 'border-[#000080]/80 shadow-md ring-1 ring-[#000080]/30 dark:border-blue-500/80'
          : 'border-border hover:border-[#000080]/50 hover:shadow-lg hover:shadow-black/5'
      }`}
    >
      {/* Image Container with Zoom effect */}
      <div
        onClick={() => onSelectProduct(product)}
        className="relative w-full aspect-square bg-muted/50 overflow-hidden cursor-pointer flex items-center justify-center border-b border-border/60"
      >
        {product.image_url && !imageError ? (
          <>
            {!imageLoaded && (
              <div className="absolute inset-0 bg-muted/80 animate-pulse flex items-center justify-center">
                <ImageIcon className="w-8 h-8 opacity-20 text-muted-foreground" />
              </div>
            )}
            <img
              src={product.image_url}
              alt={product.name_en || product.name_kh || 'Product Image'}
              loading="lazy"
              decoding="async"
              onLoad={() => setImageLoaded(true)}
              onError={() => setImageError(true)}
              className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-105 ${
                imageLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </>
        ) : (
          <div className="flex flex-col items-center justify-center gap-1.5 text-muted-foreground p-4">
            <ImageIcon className="w-10 h-10 opacity-30" />
            <span className="text-[10px] uppercase font-semibold tracking-wider">No Image</span>
          </div>
        )}

        {/* Top Badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
          {brandName ? (
            <Badge className="bg-[#000080]/90 text-white border-none text-[10px] font-bold px-2 py-0.5 shadow-sm">
              {brandName}
            </Badge>
          ) : (
            <span />
          )}

          {!inStock && (
            <Badge className="bg-muted text-muted-foreground border border-border text-[10px] font-bold px-2 py-0.5 shadow-sm">
              Out of stock
            </Badge>
          )}

          {inCartQty > 0 && (
            <Badge className="bg-emerald-600 text-white font-mono text-[10px] font-bold px-2 py-0.5 shadow-sm animate-fade-slide">
              {inCartQty} in bag
            </Badge>
          )}
        </div>

        {/* Quick Preview Eye Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectProduct(product);
          }}
          className="absolute bottom-2.5 right-2.5 p-2 rounded-xl bg-card/90 text-foreground border border-border shadow-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-card focus:opacity-100"
          title="Quick Preview Details"
        >
          <Eye className="w-4 h-4 text-[#000080] dark:text-blue-400" />
        </button>
      </div>

      {/* Product Details */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div className="space-y-1.5">
          {categoryName && (
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
              {categoryName}
            </span>
          )}

          <h3
            onClick={() => onSelectProduct(product)}
            className="font-bold text-sm sm:text-base text-foreground leading-snug cursor-pointer group-hover:text-[#000080] dark:group-hover:text-blue-400 transition-colors line-clamp-2"
          >
            {product.name_kh}
          </h3>

          <p className="text-xs text-muted-foreground font-medium line-clamp-1">
            {product.name_en}
          </p>
        </div>

        {/* Price & Cart Actions */}
        <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
          <div>
            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">
              Price
            </span>
            <div className="text-base sm:text-lg font-black font-mono text-[#000080] dark:text-blue-400 leading-tight">
              ${sellingPrice.toFixed(2)}
            </div>
          </div>

          {/* Cart Stepper or Add Button */}
          {inCartQty > 0 ? (
            <div className="flex items-center rounded-xl border border-[#000080]/30 bg-[#000080]/5 dark:bg-blue-500/10 dark:border-blue-500/30 p-1">
              <button
                type="button"
                onClick={handleDecrement}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-foreground hover:bg-card active:scale-90 transition-all cursor-pointer"
                title="Decrease quantity"
              >
                <Minus className="w-3.5 h-3.5 text-foreground" />
              </button>
              <span className="w-7 text-center font-mono font-bold text-xs text-[#000080] dark:text-blue-400">
                {inCartQty}
              </span>
              <button
                type="button"
                onClick={handleIncrement}
                disabled={!inStock}
                className="w-7 h-7 rounded-lg flex items-center justify-center bg-[#000080] text-white hover:bg-[#000080]/90 active:scale-90 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed dark:bg-blue-600"
                title="Increase quantity"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onSelectProduct(product)}
                className="h-8 px-2 text-xs font-semibold border-border hover:bg-muted text-muted-foreground hover:text-foreground"
                title="View product details"
              >
                <Eye className="w-3.5 h-3.5" />
              </Button>

              <Button
                size="sm"
                onClick={handleAdd}
                disabled={!inStock}
                className="h-8 px-3 text-xs font-bold bg-[#000080] hover:bg-[#000080]/90 text-white rounded-xl gap-1 shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {inStock ? <Plus className="w-3.5 h-3.5" /> : null}
                <span>{inStock ? 'Add' : 'Sold out'}</span>
              </Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
