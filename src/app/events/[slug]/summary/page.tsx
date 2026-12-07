"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Navbar, NeonBackground, Spinner } from "@/components/ui/Shared";
import { PriceBreakdown, useCart } from "@/components/booking/CartParts";
import { fmtClock, fmtDate, fmtTime } from "@/lib/client";
import { inr } from "@/lib/pricing";

export default function SummaryPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { cart, error, secondsLeft, expired, release } = useCart(slug);

  if (error) return <div className="grid min-h-screen place-items-center"><NeonBackground /><p>{error}</p></div>;
  if (!cart) return <div className="grid min-h-screen place-items-center"><NeonBackground /><Spinner label="Loading your cart" /></div>;

  const empty = cart.seats.length === 0;
  return (
    <main className="relative min-h-screen">
      <NeonBackground intense={false} />
      <Navbar minimal />
      <section className="mx-auto max-w-6xl px-4 pb-24 pt-10">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.3em] text-[#ff7a59]">Step 3 · Booking summary</p>
        <h1 className="display text-6xl font-semibold uppercase leading-none sm:text-7xl">Your booking</h1>

        <div className="mt-10 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-6">
            <div className="glass flex gap-5 overflow-hidden rounded-3xl p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cart.event.image} alt="" className="h-28 w-28 shrink-0 rounded-2xl object-cover sm:h-36 sm:w-36" />
              <div className="min-w-0">
                <h2 className="display text-3xl font-semibold uppercase leading-none sm:text-4xl">{cart.event.name}</h2>
                <p className="mt-1 text-sm font-semibold text-[#ff9fb4]">{cart.event.artist}</p>
                <p className="mt-3 text-sm text-white/65">{cart.venue.name} · {cart.venue.city}</p>
                <p className="text-sm text-white/65">{fmtDate(cart.event.startsAt)} · {fmtTime(cart.event.startsAt)}</p>
              </div>
            </div>

            <div className="glass rounded-3xl p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-[0.25em] text-white/60">Selected seats ({cart.seats.length})</h3>
                {!empty && !expired && (
                  <span className="rounded-full bg-orange-500/15 px-3 py-1 text-xs font-bold text-orange-300">
                    Held for {fmtClock(secondsLeft)}
                  </span>
                )}
              </div>
              {empty || expired ? (
                <div className="py-10 text-center">
                  <p className="text-white/70">{expired ? "Your seat hold expired." : "No seats selected yet."}</p>
                  <Link href={`/events/${slug}`} className="btn btn-primary mt-5">Choose seats</Link>
                </div>
              ) : (
                <ul className="divide-y divide-white/10">
                  <AnimatePresence initial={false}>
                    {cart.seats.map((s) => (
                      <motion.li
                        key={s.code}
                        layout
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="flex items-center justify-between gap-3 overflow-hidden py-3"
                      >
                        <div>
                          <p className="font-semibold">{s.sectionName}</p>
                          <p className="text-xs text-white/55">Row {s.row} · Seat {s.number} · {s.category}</p>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className="font-bold">{inr(s.price)}</span>
                          <button onClick={() => release(s.code)} aria-label={`Remove ${s.code}`} className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-sm transition hover:bg-red-500/70">✕</button>
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </div>
          </div>

          <aside className="glass h-fit rounded-3xl p-6 lg:sticky lg:top-24">
            <h3 className="mb-4 text-xs font-bold uppercase tracking-[0.25em] text-white/60">Price details</h3>
            <PriceBreakdown cart={cart} />
            <div className="mt-6 grid gap-3">
              <button disabled={empty || expired} onClick={() => router.push(`/events/${slug}/checkout`)} className="btn btn-primary">Proceed to checkout →</button>
              <Link href={`/events/${slug}`} className="btn btn-ghost">Edit seats</Link>
            </div>
            <p className="mt-4 text-center text-[11px] text-white/40">Prices are re-verified on our servers at checkout.</p>
          </aside>
        </div>
      </section>
    </main>
  );
}
