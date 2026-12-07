"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Navbar, NeonBackground, Spinner } from "@/components/ui/Shared";
import { fmtDate, fmtTime } from "@/lib/client";
import { inr } from "@/lib/pricing";

type Booking = {
  ref: string;
  createdAt: string;
  customer: { name: string; email: string; phone: string };
  event: { name: string; artist: string; startsAt: string };
  venue: { name: string; city: string; address: string };
  seats: { code: string; sectionName: string; category: string; row: string; number: number; price: number }[];
  pricing: { subtotal: number; discount: number; fee: number; tax: number; total: number };
  payment: { provider: string; status: string; paymentId: string | null } | null;
};

export default function BookingPage() {
  const { ref } = useParams<{ ref: string }>();
  const [b, setB] = useState<Booking | null>(null);
  const [err, setErr] = useState(false);
  const [qr, setQr] = useState("");

  useEffect(() => {
    fetch(`/api/bookings/${ref}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setB(d.booking))
      .catch(() => setErr(true));
  }, [ref]);

  useEffect(() => {
    if (!b) return;
    QRCode.toDataURL(`${location.origin}/booking/${b.ref}`, { margin: 1, width: 360, color: { dark: "#1a0010", light: "#ffffff" } }).then(setQr);
  }, [b]);

  const downloadTicket = async () => {
    if (!b || !qr) return;
    const c = document.createElement("canvas");
    c.width = 1400;
    c.height = 620;
    const g = c.getContext("2d")!;
    const bg = g.createLinearGradient(0, 0, 1400, 620);
    bg.addColorStop(0, "#3a0018");
    bg.addColorStop(1, "#4b1175");
    g.fillStyle = bg;
    g.fillRect(0, 0, 1400, 620);
    g.fillStyle = "#ff4d1f";
    g.fillRect(0, 0, 14, 620);
    g.fillStyle = "#fff";
    g.font = "700 26px Arial";
    g.fillText("VANTAGE · E-TICKET", 60, 70);
    g.font = "800 58px Arial";
    wrap(g, b.event.name, 60, 150, 800, 64);
    g.font = "500 28px Arial";
    g.fillStyle = "#ffc2d1";
    g.fillText(`${b.venue.name}, ${b.venue.city}`, 60, 300);
    g.fillText(`${fmtDate(b.event.startsAt)} · ${fmtTime(b.event.startsAt)}`, 60, 340);
    g.fillStyle = "#fff";
    g.font = "700 28px Arial";
    b.seats.slice(0, 6).forEach((s, i) => g.fillText(`${s.sectionName} · Row ${s.row} · Seat ${s.number}`, 60, 405 + i * 38));
    g.font = "500 24px Arial";
    g.fillStyle = "#ddd";
    g.fillText(`Booked by ${b.customer.name}`, 60, 580);
    const img = new Image();
    await new Promise<void>((res) => { img.onload = () => res(); img.src = qr; });
    g.fillStyle = "#fff";
    g.fillRect(960, 90, 380, 380);
    g.drawImage(img, 970, 100, 360, 360);
    g.fillStyle = "#fff";
    g.font = "800 34px Arial";
    g.textAlign = "center";
    g.fillText(b.ref, 1150, 530);
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `ticket-${b.ref}.png`;
    a.click();
  };

  if (err)
    return (
      <div className="grid min-h-screen place-items-center px-4 text-center">
        <NeonBackground />
        <div>
          <p className="display text-5xl">Booking not found</p>
          <Link href="/events" className="btn btn-primary mt-6">Browse events</Link>
        </div>
      </div>
    );
  if (!b) return <div className="grid min-h-screen place-items-center"><NeonBackground /><Spinner label="Loading your tickets" /></div>;

  const test = b.payment?.provider === "test";
  return (
    <main className="relative min-h-screen">
      <NeonBackground intense={false} />
      <div className="no-print"><Navbar minimal /></div>
      <section className="mx-auto max-w-4xl px-4 pb-24 pt-10">
        <div className="flex flex-col items-center text-center">
          <motion.svg viewBox="0 0 80 80" className="h-20 w-20" initial="h" animate="s">
            <motion.circle cx="40" cy="40" r="36" fill="none" stroke="#34d399" strokeWidth="4" variants={{ h: { pathLength: 0 }, s: { pathLength: 1 } }} transition={{ duration: 0.8 }} />
            <motion.path d="M24 41l11 11 21-23" fill="none" stroke="#34d399" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" variants={{ h: { pathLength: 0 }, s: { pathLength: 1 } }} transition={{ duration: 0.6, delay: 0.7 }} />
          </motion.svg>
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="display mt-4 text-6xl font-semibold uppercase leading-none sm:text-7xl">
            Booking confirmed
          </motion.h1>
          <p className="mt-3 text-white/65">A confirmation for <b>{b.customer.email}</b> is tied to this reference.</p>
          {test && <p className="mt-3 rounded-full bg-amber-400 px-4 py-1 text-[11px] font-extrabold uppercase tracking-widest text-black">Test booking · no real payment was taken</p>}
        </div>

        <motion.article
          initial={{ opacity: 0, y: 50, rotateX: 15 }}
          animate={{ opacity: 1, y: 0, rotateX: 0 }}
          transition={{ duration: 0.9, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="relative mt-10 overflow-hidden rounded-[2rem] border border-white/20 bg-gradient-to-br from-[#4a0a22] via-[#2a0014] to-[#3d0f66] shadow-[0_40px_100px_-30px_rgba(255,43,214,.5)]"
        >
          <div className="grid md:grid-cols-[1fr_auto]">
            <div className="p-7 sm:p-9">
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#ff9fb4]">Admit {b.seats.length > 1 ? `${b.seats.length}` : "one"} · E-ticket</p>
              <h2 className="display mt-2 text-5xl font-semibold uppercase leading-[0.95]">{b.event.name}</h2>
              <p className="mt-2 text-sm font-semibold text-[#ff9fb4]">{b.event.artist}</p>
              <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
                <div><dt className="text-[10px] uppercase tracking-widest text-white/45">Venue</dt><dd className="font-semibold">{b.venue.name}</dd><dd className="text-xs text-white/55">{b.venue.address}</dd></div>
                <div><dt className="text-[10px] uppercase tracking-widest text-white/45">Date &amp; time</dt><dd className="font-semibold">{fmtDate(b.event.startsAt)}</dd><dd className="text-xs text-white/55">{fmtTime(b.event.startsAt)}</dd></div>
                <div><dt className="text-[10px] uppercase tracking-widest text-white/45">Booked by</dt><dd className="font-semibold">{b.customer.name}</dd><dd className="text-xs text-white/55">{b.customer.phone}</dd></div>
                <div><dt className="text-[10px] uppercase tracking-widest text-white/45">Booking reference</dt><dd className="display text-3xl font-semibold tracking-wider">{b.ref}</dd></div>
              </dl>
              <div className="mt-6 flex flex-wrap gap-2">
                {b.seats.map((s) => (
                  <span key={s.code} className="rounded-xl border border-white/20 bg-white/8 px-3 py-2 text-xs">
                    <b>{s.sectionName}</b> · Row {s.row} · Seat {s.number}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-col items-center justify-center gap-3 border-t border-dashed border-white/25 p-7 md:border-l md:border-t-0">
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="Ticket QR code" className="h-44 w-44 rounded-2xl bg-white p-2" />
              ) : <div className="h-44 w-44 animate-pulse rounded-2xl bg-white/20" />}
              <p className="text-[10px] uppercase tracking-[0.25em] text-white/50">Scan at entry</p>
            </div>
          </div>
        </motion.article>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="glass rounded-3xl p-6">
            <h3 className="mb-4 text-xs font-bold uppercase tracking-[0.25em] text-white/60">Payment summary</h3>
            <div className="space-y-2 text-sm">
              {b.seats.map((s) => (
                <div key={s.code} className="flex justify-between"><span className="text-white/60">{s.sectionName} · {s.row}{s.number}</span><span>{inr(s.price)}</span></div>
              ))}
              {b.pricing.discount > 0 && <div className="flex justify-between text-emerald-300"><span>Discount</span><span>− {inr(b.pricing.discount)}</span></div>}
              <div className="flex justify-between"><span className="text-white/60">Booking fee</span><span>{inr(b.pricing.fee)}</span></div>
              <div className="flex justify-between"><span className="text-white/60">Taxes</span><span>{inr(b.pricing.tax)}</span></div>
              <div className="flex justify-between border-t border-white/15 pt-3 text-lg font-bold"><span>Total paid</span><span>{inr(b.pricing.total)}</span></div>
              <p className="pt-1 text-[11px] text-white/40">
                Payment: {b.payment?.provider === "test" ? "Test checkout (no charge)" : "Razorpay"} · {b.payment?.status} {b.payment?.paymentId ? `· ${b.payment.paymentId}` : ""}
              </p>
            </div>
          </div>
          <div className="no-print glass flex flex-col justify-center gap-3 rounded-3xl p-6">
            <button onClick={downloadTicket} className="btn btn-primary">↓ Download ticket (PNG)</button>
            <button onClick={() => window.print()} className="btn btn-ghost">Print ticket</button>
            <Link href="/events" className="btn btn-ghost">Book another event</Link>
            <p className="text-center text-[11px] text-white/40">Bookmark this page — your reference <b>{b.ref}</b> opens your ticket anytime.</p>
          </div>
        </div>
      </section>
    </main>
  );
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(" ");
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (g.measureText(t).width > maxW && line) {
      g.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = t;
  }
  g.fillText(line, x, y);
}
