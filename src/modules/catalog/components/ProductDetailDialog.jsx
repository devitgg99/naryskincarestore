import { useState } from 'react';
import { ImageIcon, Barcode as BarcodeIcon, ShoppingBag, Plus, Minus, Send, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { telegramHaptic, getTelegram } from '../../../services/telegram';

const TELEGRAM_HANDLE_STORAGE_KEY = 'wsp_telegram_handle';

/**
 * ProductDetailDialog — Quick-preview modal displaying product photo,
 * bilingual names, selling price, availability, category, barcode,
 * quantity selector, direct "Add to Bag" action, and "Inquire on Telegram".
 */
export default function ProductDetailDialog({
  product,
  sellingPrice,
  brandName,
  categoryName,
  inStock = true,
  onClose,
  inCartQty = 0,
  onAddToCart,
}) {
  const [selectedQty, setSelectedQty] = useState(() => (inCartQty > 0 ? inCartQty : 1));
  const [justAdded, setJustAdded] = useState(false);

  const handleIncrement = () => {
    telegramHaptic('light');
    setSelectedQty((prev) => prev + 1);
  };

  const handleDecrement = () => {
    telegramHaptic('light');
    setSelectedQty((prev) => Math.max(1, prev - 1));
  };

  const handleAddOrUpdateCart = () => {
    telegramHaptic('medium');
    if (onAddToCart && product) {
      onAddToCart(product, sellingPrice, selectedQty);
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 2000);
    }
  };

  const handleDirectTelegramInquiry = () => {
    if (!product) return;
    telegramHaptic('light');

    const shopHandle = (localStorage.getItem(TELEGRAM_HANDLE_STORAGE_KEY) || 'NarySkincare').replace(/^@/, '').trim();
    const inquiryText = `Hello Nary Skincare! I would like to inquire about this product:\n\n🛍️ *${product.name_kh || product.name_en}*\n(${product.name_en || ''})\n💵 Price: $${sellingPrice.toFixed(2)}\n${product.barcode ? `🔢 Barcode: ${product.barcode}\n` : ''}\nIs this currently available for order?`;

    const encoded = encodeURIComponent(inquiryText);
    const tgUrl = shopHandle ? `https://t.me/${shopHandle}?text=${encoded}` : `https://t.me/share/url?url=&text=${encoded}`;

    const tg = getTelegram();
    if (tg?.openTelegramLink) {
      try {
        tg.openTelegramLink(tgUrl);
      } catch {
        window.open(tgUrl, '_blank');
      }
    } else {
      window.open(tgUrl, '_blank');
    }
  };

  return (
    <Dialog open={!!product} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg p-0 overflow-hidden rounded-2xl border border-border bg-card">
        {product && (
          <div>
            {/* Product Image Header */}
            <div className="w-full h-64 bg-muted relative overflow-hidden flex items-center justify-center border-b border-border">
              {product.image_url ? (
                <img
                  src={product.image_url}
                  alt={product.name_en || product.name_kh}
                  className="w-full h-full object-contain p-4"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-muted-foreground gap-2">
                  <ImageIcon className="w-12 h-12 opacity-30" />
                  <span className="text-xs">No image uploaded</span>
                </div>
              )}

              {brandName && (
                <Badge className="absolute top-3 left-3 bg-[#000080] text-white">
                  {brandName}
                </Badge>
              )}

              {inCartQty > 0 && (
                <Badge className="absolute top-3 right-3 bg-emerald-600 text-white font-mono text-xs font-bold">
                  {inCartQty} in bag
                </Badge>
              )}
            </div>

            {/* Product Info Body */}
            <div className="p-6 space-y-4">
              <div>
                <h3 className="text-xl font-bold text-foreground leading-snug">
                  {product.name_kh}
                </h3>
                <p className="text-sm text-muted-foreground font-medium mt-0.5">
                  {product.name_en}
                </p>
              </div>

              {/* Specs Grid */}
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-muted/40 border border-border">
                <div>
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Selling Price
                  </span>
                  <span className="text-2xl font-black font-mono text-[#000080] dark:text-blue-400">
                    ${sellingPrice.toFixed(2)}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Availability
                  </span>
                  <Badge variant="outline" className={`mt-1 font-semibold ${inStock ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5' : 'border-border text-muted-foreground bg-muted'}`}>
                    {inStock ? 'In Stock' : 'Out of Stock'}
                  </Badge>
                </div>

                {categoryName && (
                  <div>
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                      Category
                    </span>
                    <span className="text-xs font-semibold text-foreground">
                      {categoryName}
                    </span>
                  </div>
                )}

                {product.barcode && (
                  <div>
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                      Barcode
                    </span>
                    <span className="text-xs font-mono font-bold text-foreground flex items-center gap-1 mt-0.5">
                      <BarcodeIcon className="w-3.5 h-3.5 text-muted-foreground" />
                      {product.barcode}
                    </span>
                  </div>
                )}
              </div>

              {/* Quantity Stepper & Add to Bag Card */}
              <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-foreground block">Select Quantity</span>
                    <span className="text-[11px] text-muted-foreground">
                      Subtotal: <strong className="text-foreground font-mono">${(sellingPrice * selectedQty).toFixed(2)}</strong>
                    </span>
                  </div>

                  {/* Stepper */}
                  <div className="flex items-center rounded-xl border border-border bg-card p-1">
                    <button
                      type="button"
                      onClick={handleDecrement}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-foreground hover:bg-muted active:scale-95 transition-all"
                      title="Decrease quantity"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-10 text-center font-mono font-bold text-sm text-foreground">
                      {selectedQty}
                    </span>
                    <button
                      type="button"
                      onClick={handleIncrement}
                      disabled={!inStock}
                      className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#000080] text-white hover:bg-[#000080]/90 active:scale-95 transition-all dark:bg-blue-600"
                      title="Increase quantity"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <Button
                    onClick={handleAddOrUpdateCart}
                    disabled={!inStock}
                    className={`flex-1 h-11 rounded-xl text-xs sm:text-sm font-bold gap-2 transition-all ${
                      justAdded
                        ? 'bg-emerald-600 hover:bg-emerald-600 text-white'
                        : 'bg-[#000080] hover:bg-[#000080]/90 text-white dark:bg-blue-600 dark:hover:bg-blue-500'
                    }`}
                  >
                    {justAdded ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Added to Bag!</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-4 h-4" />
                        <span>
                          {inCartQty > 0 ? 'Update in Bag' : 'Add to Order Bag'} • ${(sellingPrice * selectedQty).toFixed(2)}
                        </span>
                      </>
                    )}
                  </Button>

                  <Button
                    variant="outline"
                    onClick={handleDirectTelegramInquiry}
                    className="h-11 px-3 border-border hover:bg-muted text-muted-foreground hover:text-foreground text-xs font-semibold gap-1.5"
                    title="Inquire directly on Telegram"
                  >
                    <Send className="w-4 h-4 text-[#0088cc]" />
                    <span className="hidden sm:inline">Inquire</span>
                  </Button>
                </div>
              </div>

              {/* Close Button */}
              <div className="flex justify-end pt-1">
                <Button
                  variant="ghost"
                  onClick={onClose}
                  className="h-9 px-4 text-xs font-semibold text-muted-foreground hover:text-foreground"
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
