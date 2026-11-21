import { useState, useEffect, useMemo } from 'react';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  Send,
  Copy,
  Check,
  MapPin,
  Phone,
  User,
  Truck,
  Store,
  ArrowRight,
  X,
  AlertCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { db } from '../../../services/db';
import { generateInvoiceId } from '../../invoice/invoiceUtils';
import { telegramHaptic, telegramNotification, getTelegram } from '../../../services/telegram';

const KHR_EXCHANGE_RATE = 4100;
const CUSTOMER_INFO_STORAGE_KEY = 'wsp_customer_order_info';
const TELEGRAM_HANDLE_STORAGE_KEY = 'wsp_telegram_handle';

const formatKHR = (usd) => {
  const khr = Math.round(((Number(usd) || 0) * KHR_EXCHANGE_RATE) / 100) * 100;
  return `${khr.toLocaleString()} ៛`;
};

/**
 * CustomerOrderBagModal — Interactive customer order bag modal / checkout drawer.
 * Supports line items editing, delivery toggle, customer info, dual currency,
 * direct order submission to database, and Telegram instant checkout.
 */
export default function CustomerOrderBagModal({
  isOpen,
  onClose,
  cart,
  currentUser,
  onOrderSuccess,
  showToast,
}) {
  const { cartItems, totalItems, subtotal, setCartQuantity, decrementItem, removeFromCart, clearCart, isEmpty } = cart;

  // Delivery options: 'delivery' (+$1.50) or 'pickup' ($0.00)
  const [deliveryType, setDeliveryType] = useState('delivery');
  const deliveryFee = deliveryType === 'delivery' ? 1.50 : 0.00;

  // Customer contact state (persisted in localStorage)
  const [customerName, setCustomerName] = useState(() => {
    if (currentUser?.name && currentUser.role === 'user') return currentUser.name;
    try {
      const saved = JSON.parse(localStorage.getItem(CUSTOMER_INFO_STORAGE_KEY) || '{}');
      return saved.name || '';
    } catch {
      return '';
    }
  });

  const [customerPhone, setCustomerPhone] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CUSTOMER_INFO_STORAGE_KEY) || '{}');
      return saved.phone || '';
    } catch {
      return '';
    }
  });

  const [deliveryAddress, setDeliveryAddress] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CUSTOMER_INFO_STORAGE_KEY) || '{}');
      return saved.address || '';
    } catch {
      return '';
    }
  });

  // Shop Telegram handle (e.g. 'NarySkincare' or phone number)
  const [shopTelegramHandle, setShopTelegramHandle] = useState(() => {
    return localStorage.getItem(TELEGRAM_HANDLE_STORAGE_KEY) || 'NarySkincare';
  });

  const [showTelegramConfig, setShowTelegramConfig] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [isCopied, setIsCopied] = useState(false);

  // Save customer info to localStorage on change
  useEffect(() => {
    try {
      localStorage.setItem(
        CUSTOMER_INFO_STORAGE_KEY,
        JSON.stringify({
          name: customerName,
          phone: customerPhone,
          address: deliveryAddress,
        })
      );
    } catch {
      // Ignore
    }
  }, [customerName, customerPhone, deliveryAddress]);

  const totalAmount = useMemo(() => {
    return Number((subtotal + deliveryFee).toFixed(2));
  }, [subtotal, deliveryFee]);

  const totalAmountKhr = useMemo(() => {
    return formatKHR(totalAmount);
  }, [totalAmount]);

  const subtotalKhr = useMemo(() => {
    return formatKHR(subtotal);
  }, [subtotal]);

  // Construct readable prefilled Telegram message text
  const generateOrderMessage = (invoiceId) => {
    const now = new Date();
    const dateFormatted = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1)
      .toString()
      .padStart(2, '0')}/${now.getFullYear()}, ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

    let text = `🛒 *NEW CUSTOMER ORDER - NARY SKINCARE*\n`;
    text += `Ref: \`#${invoiceId}\`\n`;
    text += `Date: ${dateFormatted}\n`;
    text += `━━━━━━━━━━━━━━━━━━━━\n`;
    text += `👤 *Customer:* ${customerName.trim() || 'Valued Customer'}\n`;
    text += `📱 *Phone:* ${customerPhone.trim() || 'N/A'}\n`;
    text += `🛵 *Delivery:* ${
      deliveryType === 'delivery'
        ? `Home Delivery ($1.50) - ${deliveryAddress.trim() || 'Address to confirm'}`
        : 'Store Pickup ($0.00)'
    }\n`;
    text += `━━━━━━━━━━━━━━━━━━━━\n`;
    text += `📦 *ORDER ITEMS (${cartItems.length} products, ${totalItems} pcs):*\n`;

    cartItems.forEach((item, index) => {
      const name = item.name_kh || item.name_en || 'Product';
      text += `${index + 1}. *${name}*\n   $${item.unit_price.toFixed(2)} × ${item.quantity} = *$${item.subtotal.toFixed(2)}*\n`;
    });

    text += `━━━━━━━━━━━━━━━━━━━━\n`;
    text += `Items Subtotal: $${subtotal.toFixed(2)} (~${subtotalKhr})\n`;
    text += `Delivery Fee: $${deliveryFee.toFixed(2)}\n`;
    text += `💰 *TOTAL BILL: $${totalAmount.toFixed(2)} (~${totalAmountKhr})*\n`;
    text += `━━━━━━━━━━━━━━━━━━━━\n`;
    text += `💬 _Sent from Nary Skincare Catalog_`;

    return text;
  };

  const handleCopyOrderText = () => {
    telegramHaptic('light');
    const dummyId = generateInvoiceId();
    const orderText = generateOrderMessage(dummyId);
    navigator.clipboard.writeText(orderText);
    setIsCopied(true);
    if (showToast) showToast('Order details copied to clipboard!', 'success');
    setTimeout(() => setIsCopied(false), 2500);
  };

  const handleSubmitOrder = async () => {
    if (isEmpty) return;

    if (!customerPhone.trim()) {
      setFormError('Please enter your phone number so we can confirm your order.');
      telegramNotification('error');
      return;
    }

    if (deliveryType === 'delivery' && !deliveryAddress.trim()) {
      setFormError('Please enter a delivery address, or choose store pickup.');
      telegramNotification('error');
      return;
    }

    setFormError('');
    setIsSubmitting(true);
    telegramHaptic('medium');

    try {
      const newInvoiceId = generateInvoiceId();
      const orderMessage = generateOrderMessage(newInvoiceId);

      // Save order into database (Supabase / localStorage)
      const orderPayload = {
        invoice_number: newInvoiceId,
        customer_id: currentUser?.id || null,
        delivery_fee: deliveryFee,
        total_amount: totalAmount,
        status: 'pending',
      };

      const itemsPayload = cartItems.map((item) => ({
        product_id: item.product_id,
        supplier_id: null,
        supplier_price: 0,
        unit_price: item.unit_price,
        quantity: item.quantity,
        subtotal: item.subtotal,
        custom_name: item.name_kh || item.name_en,
      }));

      try {
        await db.createOrder(orderPayload, itemsPayload);
      } catch (dbErr) {
        console.warn('Database save warning (proceeding to Telegram dispatch):', dbErr);
      }

      // Fire celebratory confetti
      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.6 },
      });
      telegramNotification('success');

      // Dispatch to Telegram
      const tg = getTelegram();
      const cleanHandle = shopTelegramHandle.replace(/^@/, '').trim();
      const encodedMsg = encodeURIComponent(orderMessage);

      let telegramUrl = `https://t.me/share/url?url=&text=${encodedMsg}`;
      if (cleanHandle) {
        telegramUrl = `https://t.me/${cleanHandle}?text=${encodedMsg}`;
      }

      if (tg?.openTelegramLink) {
        try {
          tg.openTelegramLink(telegramUrl);
        } catch {
          window.open(telegramUrl, '_blank');
        }
      } else {
        window.open(telegramUrl, '_blank');
      }

      // Prepare order confirmation receipt object
      const submittedOrderData = {
        invoiceNumber: newInvoiceId,
        customerName: customerName.trim() || 'Customer',
        phone: customerPhone.trim(),
        deliveryType,
        totalAmount,
        totalAmountKhr,
        items: [...cartItems],
      };

      // Clear the customer cart
      clearCart();
      onClose();

      // Trigger success modal
      if (onOrderSuccess) {
        onOrderSuccess(submittedOrderData);
      }
    } catch (err) {
      console.error('Error submitting order:', err);
      setFormError('Failed to process order. Please try again.');
      telegramNotification('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-2xl border border-border bg-card">
        {/* Header Bar */}
        <div className="px-5 py-4 border-b border-border bg-muted/30 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#000080] text-white flex items-center justify-center shadow-xs">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-base text-foreground leading-tight">
                  Your Order Bag
                </h3>
                <Badge className="bg-[#000080]/10 text-[#000080] dark:text-blue-400 border border-[#000080]/20 text-xs px-2 py-0">
                  {totalItems} {totalItems === 1 ? 'item' : 'items'}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground font-medium">
                កន្ត្រកទំនិញ • Review items &amp; confirm checkout
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isEmpty && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  telegramHaptic('medium');
                  if (window.confirm('Are you sure you want to clear your order bag?')) {
                    clearCart();
                  }
                }}
                className="h-8 px-2 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                title="Clear all items from bag"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1" />
                Clear
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Scrollable Modal Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {isEmpty ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-muted/80 flex items-center justify-center mx-auto text-muted-foreground">
                <ShoppingBag className="w-8 h-8 opacity-40" />
              </div>
              <div>
                <h4 className="text-base font-bold text-foreground">Your Order Bag is Empty</h4>
                <p className="text-xs text-muted-foreground mt-1 max-w-xs mx-auto">
                  Looks like you haven&apos;t added any products yet. Browse our catalog and tap &quot;Add&quot; on any item!
                </p>
              </div>
              <Button
                onClick={onClose}
                className="h-9 px-5 rounded-xl bg-[#000080] text-white text-xs font-semibold"
              >
                Browse Catalog
              </Button>
            </div>
          ) : (
            <>
              {/* Order Items List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  <span>Selected Products ({cartItems.length})</span>
                  <span>Unit Price / Subtotal</span>
                </div>

                <div className="divide-y divide-border/60 rounded-xl border border-border bg-card overflow-hidden">
                  {cartItems.map((item) => (
                    <div
                      key={item.product_id}
                      className="p-3 sm:p-3.5 flex items-center justify-between gap-3 hover:bg-muted/20 transition-colors"
                    >
                      {/* Product Thumbnail & Names */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-12 h-12 rounded-lg bg-muted/60 border border-border overflow-hidden shrink-0 flex items-center justify-center">
                          {item.image_url ? (
                            <img
                              src={item.image_url}
                              alt={item.name_en || 'Product'}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ShoppingBag className="w-5 h-5 text-muted-foreground opacity-30" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs sm:text-sm font-bold text-foreground truncate leading-snug">
                            {item.name_kh || item.name_en}
                          </h4>
                          {item.name_kh && item.name_en && (
                            <p className="text-[11px] text-muted-foreground truncate">
                              {item.name_en}
                            </p>
                          )}
                          <span className="text-[10px] font-mono text-muted-foreground block mt-0.5">
                            ${item.unit_price.toFixed(2)} each
                          </span>
                        </div>
                      </div>

                      {/* Stepper & Line Total */}
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="flex items-center rounded-lg border border-border bg-muted/50 p-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              telegramHaptic('light');
                              decrementItem(item.product_id);
                            }}
                            className="w-6 h-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-card active:scale-95 transition-all"
                            title="Decrease quantity"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) => {
                              const val = Number.parseInt(e.target.value, 10);
                              setCartQuantity(item.product_id, isNaN(val) ? 1 : val);
                            }}
                            className="w-8 text-center text-xs font-mono font-bold bg-transparent border-none focus:outline-none text-foreground"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              telegramHaptic('light');
                              setCartQuantity(item.product_id, item.quantity + 1);
                            }}
                            className="w-6 h-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-card active:scale-95 transition-all"
                            title="Increase quantity"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="w-16 text-right">
                          <span className="text-xs sm:text-sm font-mono font-black text-[#000080] dark:text-blue-400 block">
                            ${item.subtotal.toFixed(2)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            telegramHaptic('light');
                            removeFromCart(item.product_id);
                          }}
                          className="text-muted-foreground hover:text-destructive p-1 rounded-md transition-colors"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Delivery Option Selector */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">
                  Delivery Method
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      telegramHaptic('light');
                      setDeliveryType('delivery');
                    }}
                    className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                      deliveryType === 'delivery'
                        ? 'border-[#000080] bg-[#000080]/5 ring-1 ring-[#000080] dark:border-blue-500 dark:bg-blue-500/10'
                        : 'border-border bg-card hover:bg-muted/30'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        deliveryType === 'delivery'
                          ? 'bg-[#000080] text-white'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      <Truck className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-foreground">Home Delivery</span>
                        <Badge variant="outline" className="text-[9px] px-1 py-0 font-bold border-blue-500/30 text-blue-600 dark:text-blue-400">
                          +$1.50
                        </Badge>
                      </div>
                      <span className="text-[10px] text-muted-foreground block mt-0.5">
                        Phnom Penh delivery (~6,150 ៛)
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      telegramHaptic('light');
                      setDeliveryType('pickup');
                    }}
                    className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                      deliveryType === 'pickup'
                        ? 'border-[#000080] bg-[#000080]/5 ring-1 ring-[#000080] dark:border-blue-500 dark:bg-blue-500/10'
                        : 'border-border bg-card hover:bg-muted/30'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        deliveryType === 'pickup'
                          ? 'bg-[#000080] text-white'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      <Store className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-foreground">Store Pickup</span>
                        <Badge variant="outline" className="text-[9px] px-1 py-0 font-bold border-emerald-500/30 text-emerald-600">
                          Free
                        </Badge>
                      </div>
                      <span className="text-[10px] text-muted-foreground block mt-0.5">
                        Pick up directly at our shop
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Customer Contact & Address Details */}
              <div className="space-y-3 p-3.5 rounded-xl border border-border bg-muted/20">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#000080] dark:text-blue-400" />
                    Contact &amp; Delivery Information
                  </span>
                  <span className="text-[10px] text-muted-foreground font-medium">
                    Auto-saved for next order
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                      Your Name
                    </label>
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                      <Input
                        type="text"
                        placeholder="e.g. Sreypov"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="pl-8 h-9 text-xs bg-card"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                      Phone Number <span className="text-destructive">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                      <Input
                        type="tel"
                        placeholder="e.g. 012 888 999"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className="pl-8 h-9 text-xs bg-card"
                      />
                    </div>
                  </div>
                </div>

                {deliveryType === 'delivery' && (
                  <div>
                    <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                      Delivery Address / Location
                    </label>
                    <div className="relative">
                      <MapPin className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
                      <Input
                        type="text"
                        placeholder="e.g. St 271, Sangkat Boeung Tumpun, Phnom Penh"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        className="pl-8 h-9 text-xs bg-card"
                      />
                    </div>
                  </div>
                )}

                {/* Optional Shop Telegram Contact Toggle */}
                <div className="pt-1 text-[11px] flex items-center justify-between text-muted-foreground">
                  <span>Store Telegram: <strong>@{shopTelegramHandle.replace(/^@/, '')}</strong></span>
                  <button
                    type="button"
                    onClick={() => setShowTelegramConfig(!showTelegramConfig)}
                    className="text-[#000080] dark:text-blue-400 hover:underline font-semibold"
                  >
                    {showTelegramConfig ? 'Hide' : 'Change Handle'}
                  </button>
                </div>

                {showTelegramConfig && (
                  <div className="p-2.5 rounded-lg bg-card border border-border space-y-1">
                    <label className="text-[10px] font-semibold text-muted-foreground block">
                      Shop Telegram Username (without @)
                    </label>
                    <div className="flex gap-2">
                      <Input
                        type="text"
                        value={shopTelegramHandle}
                        onChange={(e) => {
                          const val = e.target.value.trim();
                          setShopTelegramHandle(val);
                          localStorage.setItem(TELEGRAM_HANDLE_STORAGE_KEY, val);
                        }}
                        placeholder="e.g. NarySkincare or phone"
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>

                {/* Pricing Summary Card */}
              <div className="p-4 rounded-xl border border-border bg-card space-y-2">
                <div className="flex justify-between items-center text-xs text-muted-foreground">
                  <span>Items Subtotal:</span>
                  <div className="text-right">
                    <span className="font-mono font-bold text-foreground">${subtotal.toFixed(2)}</span>
                    <span className="text-[10px] text-muted-foreground ml-1.5">(≈ {subtotalKhr})</span>
                  </div>
                </div>

                <div className="flex justify-between items-center text-xs text-muted-foreground">
                  <span>Delivery Fee:</span>
                  <div className="text-right">
                    <span className="font-mono font-bold text-foreground">
                      {deliveryFee > 0 ? `$${deliveryFee.toFixed(2)}` : 'Free'}
                    </span>
                    {deliveryFee > 0 && (
                      <span className="text-[10px] text-muted-foreground ml-1.5">(≈ {formatKHR(deliveryFee)})</span>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-border flex justify-between items-baseline">
                  <div>
                    <span className="text-xs font-black text-foreground uppercase tracking-wider block">
                      Total Bill
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      Rate: $1 = {KHR_EXCHANGE_RATE.toLocaleString()} ៛
                    </span>
                  </div>
                  <div className="text-right">
                    <div className="text-xl sm:text-2xl font-black font-mono text-[#000080] dark:text-blue-400 leading-tight">
                      ${totalAmount.toFixed(2)}
                    </div>
                    <div className="text-xs font-bold text-muted-foreground">
                      ≈ {totalAmountKhr}
                    </div>
                  </div>
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold flex items-center gap-2 animate-fade-slide">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        {!isEmpty && (
          <div className="p-4 border-t border-border bg-muted/30 flex flex-col sm:flex-row items-center gap-2.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={handleCopyOrderText}
              className="w-full sm:w-auto h-11 px-4 text-xs font-bold gap-1.5 border-border"
              title="Copy formatted order to clipboard for WhatsApp, Messenger, or SMS"
            >
              {isCopied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              <span>{isCopied ? 'Copied' : 'Copy Text'}</span>
            </Button>

            <Button
              type="button"
              onClick={handleSubmitOrder}
              disabled={isSubmitting}
              className="w-full sm:flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm tracking-wide gap-2 shadow-md hover:shadow-lg transition-all"
            >
              <Send className="w-4 h-4" />
              <span>{isSubmitting ? 'Sending Order...' : 'Send Order via Telegram'}</span>
              <ArrowRight className="w-4 h-4 ml-auto sm:ml-0" />
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
