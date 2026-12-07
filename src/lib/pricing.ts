// Shared pricing logic. The client uses it for live totals, the server uses
// it with DB prices as the single source of truth when creating bookings.
export type PricingConfig = {
  feeBps: number; // booking fee, basis points of subtotal
  taxBps: number; // tax (GST) on (subtotal - discount + fee)
  bulkMinQty: number;
  bulkDiscountBps: number;
};

export type PricingResult = {
  qty: number;
  subtotal: number;
  discount: number;
  discountLabel: string | null;
  fee: number;
  tax: number;
  total: number;
};

export function computePricing(prices: number[], cfg: PricingConfig): PricingResult {
  const qty = prices.length;
  const subtotal = prices.reduce((a, b) => a + b, 0);
  const hasDiscount = qty >= cfg.bulkMinQty && cfg.bulkDiscountBps > 0;
  const discount = hasDiscount ? Math.round((subtotal * cfg.bulkDiscountBps) / 10000) : 0;
  const fee = Math.round(((subtotal - discount) * cfg.feeBps) / 10000);
  const tax = Math.round(((subtotal - discount + fee) * cfg.taxBps) / 10000);
  return {
    qty,
    subtotal,
    discount,
    discountLabel: hasDiscount
      ? `Group offer · ${cfg.bulkDiscountBps / 100}% off ${cfg.bulkMinQty}+ tickets`
      : null,
    fee,
    tax,
    total: subtotal - discount + fee + tax,
  };
}

export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

export const HOLD_MINUTES = 10;
