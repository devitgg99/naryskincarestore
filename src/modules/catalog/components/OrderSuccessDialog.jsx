import { CheckCircle2, ShoppingBag, Sparkles, Send, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent } from '@/components/ui/dialog';

/**
 * OrderSuccessDialog — Celebratory modal displayed after a customer submits an order.
 * Displays invoice reference, summary total, and confirmation message.
 */
export default function OrderSuccessDialog({
  isOpen,
  onClose,
  orderData,
}) {
  const [copied, setCopied] = useState(false);

  if (!orderData) return null;

  const { invoiceNumber, customerName, phone, totalAmount, totalAmountKhr, items = [], deliveryType } = orderData;

  const handleCopyRef = () => {
    if (invoiceNumber) {
      navigator.clipboard.writeText(invoiceNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden rounded-2xl border border-border bg-card">
        {/* Top Banner with Celebration Graphic */}
        <div className="bg-gradient-to-br from-emerald-600 via-teal-700 to-emerald-800 text-white p-6 text-center relative overflow-hidden">
          <div className="absolute top-2 right-2 opacity-20">
            <Sparkles className="w-20 h-20" />
          </div>
          <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center mx-auto mb-3 shadow-lg">
            <CheckCircle2 className="w-8 h-8 text-white" />
          </div>
          <h3 className="text-xl font-black tracking-tight">Order Submitted!</h3>
          <p className="text-xs text-white/80 mt-1 font-medium">
            ការកុម្ម៉ង់ត្រូវបានផ្ញើជោគជ័យ! យើងនឹងទាក់ទងមកអ្នកឆាប់ៗនេះ។
          </p>
        </div>

        {/* Order Details Body */}
        <div className="p-5 space-y-4">
          {/* Reference Pill */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-muted/60 border border-border">
            <div>
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                Order Reference
              </span>
              <span className="text-sm font-mono font-black text-foreground">
                {invoiceNumber || '#ORDER-PENDING'}
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyRef}
              className="h-8 text-xs gap-1 border-border"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Ref'}</span>
            </Button>
          </div>

          {/* Quick Summary Card */}
          <div className="p-3.5 rounded-xl border border-border bg-card space-y-2 text-xs">
            <div className="flex justify-between items-center text-muted-foreground">
              <span>Customer:</span>
              <strong className="text-foreground">{customerName} {phone ? `(${phone})` : ''}</strong>
            </div>
            <div className="flex justify-between items-center text-muted-foreground">
              <span>Delivery Method:</span>
              <Badge variant="outline" className="text-[10px] font-semibold">
                {deliveryType === 'delivery' ? '🛵 Home Delivery' : '🏪 Store Pickup'}
              </Badge>
            </div>
            <div className="flex justify-between items-center text-muted-foreground">
              <span>Total Items:</span>
              <span className="font-semibold text-foreground">
                {items.reduce((sum, it) => sum + (it.quantity || 1), 0)} pcs ({items.length} products)
              </span>
            </div>
            <div className="pt-2 border-t border-border/80 flex justify-between items-baseline">
              <span className="font-bold text-muted-foreground uppercase text-[10px] tracking-wider">Total Bill:</span>
              <div className="text-right">
                <span className="text-base font-black font-mono text-[#000080] dark:text-blue-400">
                  ${Number(totalAmount).toFixed(2)}
                </span>
                <span className="text-[11px] text-muted-foreground block font-medium">
                  ≈ {totalAmountKhr}
                </span>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs flex items-start gap-2 leading-relaxed">
            <Send className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              A message draft was opened in Telegram to confirm with the store owner. Please tap &quot;Send&quot; in Telegram to complete the confirmation.
            </span>
          </div>

          <div className="pt-1">
            <Button
              onClick={onClose}
              className="w-full h-10 rounded-xl bg-[#000080] hover:bg-[#000080]/90 text-white font-bold text-xs gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Continue Shopping</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
