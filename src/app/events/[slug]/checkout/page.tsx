"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Navbar, NeonBackground, Spinner } from "@/components/ui/Shared";
import { PriceBreakdown, useCart } from "@/components/booking/CartParts";
import { fmtClock, fmtDate, fmtTime, postJson } from "@/lib/client";
import { inr } from "@/lib/pricing";

type PayCfg = { razorpay: boolean; keyId: string | null; testMode: boolean };
type RzpWindow = Window & { Razorpay?: new (o: Record<string, unknown>) => { open: () => void; on: (e: string, f: (r: { error?: { description?: string } }) => void) => void } };

function loadRazorpay() {
  return new Promise<boolean>((res) => {
    if ((window as RzpWindow).Razorpay) return res(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => res(true);
    s.onerror = () => res(false);
    document.body.appendChild(s);
  });
}

export default function CheckoutPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { cart, clientId, error, secondsLeft, expired } = useCart(slug);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [cfg, setCfg] = useState<PayCfg | null>(null);
  const [busy, setBusy] = useState<"test" | "razorpay" | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then(setCfg).catch(() => setCfg({ razorpay: false, keyId: null, testMode: true }));
  }, []);

  if (error) return <div className="grid min-h-screen place-items-center"><NeonBackground /><p>{error}</p></div>;
  if (!cart || !cfg) return <div className="grid min-h-screen place-items-center"><NeonBackground /><Spinner label="Preparing checkout" /></div>;

  const empty = cart.seats.length === 0 || expired;
  const valid =
    form.name.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim()) &&
    /^\+?\d{8,15}$/.test(form.phone.replace(/[\s-]/g, ""));

  const pay = async (mode: "test" | "razorpay") => {
    setMsg("");
    if (!valid) return setMsg("Please enter a valid name, email and phone number.");
    setBusy(mode);
    const r = await postJson<{ ok?: boolean; error?: string; ref?: string; orderId?: string; amount?: number; keyId?: string }>("/api/checkout", {
      slug, clientId, customer: form, mode,
    });
    if (!r.ok || !r.data.ok) {
      setBusy(null);
      return setMsg(r.data.error ?? "Checkout failed.");
    }
    if (mode === "test") return router.push(`/booking/${r.data.ref}`);

    const loaded = await loadRazorpay();
    if (!loaded) {
      setBusy(null);
      return setMsg("Could not load the payment gateway.");
    }
    const Rzp = (window as RzpWindow).Razorpay!;
    const rz = new Rzp({
      key: r.data.keyId,
      amount: r.data.amount,
      currency: "INR",
      order_id: r.data.orderId,
      name: "VANTAGE",
      description: cart.event.name,
      prefill: { name: form.name, email: form.email, contact: form.phone },
      theme: { color: "#c026d3" },
      handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        const v = await postJson<{ ok?: boolean; error?: string }>("/api/checkout/verify", { ref: r.data.ref, ...resp });
        if (v.ok && v.data.ok) router.push(`/booking/${r.data.ref}`);
        else {
          setBusy(null);
          setMsg(v.data.error ?? "Payment verification failed.");
        }
      },
      modal: { ondismiss: () => setBusy(null) },
    });
    rz.on("payment.failed", (e) => {
      setBusy(null);
      setMsg(e.error?.description ?? "Payment failed.");
    });
    rz.open();
  };

  return (
    <main className="relative min-h-screen">
      <NeonBackground intense={false} />
      <Navbar minimal />
      <section className="mx-auto max-w-6xl px-4 pb-24 pt-10">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.3em] text-[#ff7a59]">Step 4 · Checkout</p>
        <h1 className="display text-6xl font-semibold uppercase leading-none sm:text-7xl">Almost there</h1>

        {empty ? (
          <div className="glass mt-10 rounded-3xl p-10 text-center">
            <p className="text-white/70">{expired ? "Your seat hold expired." : "Your cart is empty."}</p>
            <Link href={`/events/${slug}`} className="btn btn-primary mt-5">Choose seats</Link>
          </div>
        ) : (
          <div className="mt-10 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <div className="space-y-6">
              <div className="glass rounded-3xl p-6">
                <h2 className="mb-5 text-xs font-bold uppercase tracking-[0.25em] text-white/60">Your details</h2>
                <div className="grid gap-4">
                  <label className="grid gap-1.5 text-xs font-semibold uppercase tracking-widest text-white/50">
                    Full name
                    <input className="field text-base normal-case tracking-normal" autoComplete="name" placeholder="Aarav Sharma" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-1.5 text-xs font-semibold uppercase tracking-widest text-white/50">
                      Email address
                      <input type="email" inputMode="email" className="field text-base normal-case tracking-normal" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold uppercase tracking-widest text-white/50">
                      Phone number
                      <input type="tel" inputMode="tel" className="field text-base normal-case tracking-normal" autoComplete="tel" placeholder="+91 98765 43210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                    </label>
                  </div>
                </div>
              </div>

              <div className="glass rounded-3xl p-6">
                <h2 className="mb-5 text-xs font-bold uppercase tracking-[0.25em] text-white/60">Payment</h2>
                {cfg.razorpay && (
                  <button onClick={() => pay("razorpay")} disabled={!!busy} className="btn btn-primary w-full">
                    {busy === "razorpay" ? "Opening gateway…" : `Pay ${inr(cart.pricing.total)} securely`}
                  </button>
                )}
                {!cfg.razorpay && (
                  <p className="mb-4 rounded-2xl border border-amber-300/30 bg-amber-400/10 p-4 text-xs leading-relaxed text-amber-100">
                    No payment gateway is configured on this deployment (set <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> to enable
                    real payments). Use the clearly-labelled test checkout below — <b>no money is charged</b>.
                  </p>
                )}
                {cfg.testMode && (
                  <div className={cfg.razorpay ? "mt-4 border-t border-white/10 pt-4" : ""}>
                    <div className="mb-3 flex items-center gap-2">
                      <span className="rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-black">Test mode</span>
                      <span className="text-xs text-white/50">Creates a real booking record without charging a card.</span>
                    </div>
                    <button onClick={() => pay("test")} disabled={!!busy} className={`btn w-full ${cfg.razorpay ? "btn-ghost" : "btn-primary"}`}>
                      {busy === "test" ? "Confirming…" : `Test checkout · ${inr(cart.pricing.total)}`}
                    </button>
                  </div>
                )}
                {msg && <p className="mt-4 rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-200">{msg}</p>}
              </div>
            </div>

            <aside className="glass h-fit rounded-3xl p-6 lg:sticky lg:top-24">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-[0.25em] text-white/60">Order</h2>
                <span className="rounded-full bg-orange-500/15 px-3 py-1 text-xs font-bold text-orange-300">Held {fmtClock(secondsLeft)}</span>
              </div>
              <p className="display text-3xl font-semibold uppercase leading-none">{cart.event.name}</p>
              <p className="mt-2 text-xs text-white/55">{cart.venue.name} · {fmtDate(cart.event.startsAt)} · {fmtTime(cart.event.startsAt)}</p>
              <ul className="my-4 divide-y divide-white/10 text-sm">
                {cart.seats.map((s) => (
                  <li key={s.code} className="flex justify-between gap-3 py-2">
                    <span>{s.sectionName} · {s.row}{s.number}</span>
                    <span className="font-semibold">{inr(s.price)}</span>
                  </li>
                ))}
              </ul>
              <PriceBreakdown cart={cart} />
              <Link href={`/events/${slug}/summary`} className="btn btn-ghost btn-sm mt-5 w-full">← Back to summary</Link>
            </aside>
          </div>
        )}
      </section>
    </main>
  );
}
