"use client";

import { useCallback, useEffect, useState } from "react";
import { getClientId } from "@/lib/client";
import { inr, type PricingConfig, type PricingResult } from "@/lib/pricing";

export type CartData = {
  event: { name: string; artist: string; slug: string; image: string; startsAt: string; maxSeats: number };
  venue: { name: string; city: string; address: string };
  seats: { code: string; sectionName: string; category: string; row: string; number: number; price: number }[];
  secondsLeft: number;
  config: PricingConfig;
  pricing: PricingResult;
};

export function useCart(slug: string) {
  const [cart, setCart] = useState<CartData | null>(null);
  const [clientId, setClientId] = useState("");
  const [error, setError] = useState("");
  const [holdEnds, setHoldEnds] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  const reload = useCallback(
    async (cid = clientId) => {
      if (!cid) return;
      const r = await fetch(`/api/events/${slug}/cart?clientId=${encodeURIComponent(cid)}`, { cache: "no-store" });
      if (!r.ok) return setError("Event not found");
      const d = (await r.json()) as CartData;
      setCart(d);
      setHoldEnds(d.seats.length ? Date.now() + d.secondsLeft * 1000 : null);
    },
    [slug, clientId],
  );

  useEffect(() => {
    const cid = getClientId();
    setClientId(cid);
    reload(cid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const secondsLeft = holdEnds && now ? Math.max(0, Math.round((holdEnds - now) / 1000)) : cart?.secondsLeft ?? 0;
  const expired = !!cart && cart.seats.length > 0 && holdEnds !== null && now > holdEnds;

  const release = async (code: string) => {
    await fetch("/api/holds", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, clientId, action: "release", codes: [code] }),
    });
    await reload();
  };

  return { cart, clientId, error, secondsLeft, expired, reload, release };
}

export function PriceBreakdown({ cart }: { cart: CartData }) {
  const p = cart.pricing;
  const rows: [string, string, string?][] = [
    [`Base ticket price × ${p.qty}`, inr(p.subtotal)],
  ];
  if (p.discount > 0) rows.push([p.discountLabel ?? "Discount", "− " + inr(p.discount), "text-emerald-300"]);
  rows.push([`Booking fee (${cart.config.feeBps / 100}%)`, inr(p.fee)]);
  rows.push([`Taxes / GST (${cart.config.taxBps / 100}%)`, inr(p.tax)]);
  return (
    <div className="space-y-2 text-sm">
      {rows.map(([k, v, c]) => (
        <div key={k} className="flex justify-between gap-4">
          <span className="text-white/60">{k}</span>
          <span className={`font-semibold ${c ?? ""}`}>{v}</span>
        </div>
      ))}
      <div className="flex items-end justify-between border-t border-white/15 pt-3">
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-white/60">Total payable</span>
        <span className="display text-5xl font-semibold leading-none">{inr(p.total)}</span>
      </div>
    </div>
  );
}
