"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useMemo } from "react";
import ArenaView from "@/components/arena/ArenaView";
import { Navbar, NeonBackground, TicketIcon } from "@/components/ui/Shared";
import { buildArena } from "@/lib/arena";

const ease = [0.22, 1, 0.36, 1] as const;

function previewStatus() {
  const { seats } = buildArena();
  let s = 7;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  return seats
    .map((_, i) => {
      const r = rnd();
      if (i % 1150 === 40) return "M";
      if (r < 0.5) return "S";
      if (r < 0.86) return "A";
      if (r < 0.94) return "R";
      return "U";
    })
    .join("");
}

function Headline() {
  const words = ["THE", "FUTURE", "OF", "TICKETING"];
  return (
    <h1 className="display mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-[0.28em] text-[clamp(3rem,11vw,8.5rem)] font-semibold uppercase leading-[0.92]">
      {words.map((w, i) => (
        <span key={w} className="overflow-hidden pb-[0.06em]">
          <motion.span
            className={`inline-block ${w === "FUTURE" ? "bg-gradient-to-b from-white to-[#ffb3c6] bg-clip-text text-transparent" : ""}`}
            initial={{ y: "110%", rotate: 4 }}
            animate={{ y: 0, rotate: 0 }}
            transition={{ duration: 0.9, ease, delay: 0.15 + i * 0.12 }}
          >
            {w}
          </motion.span>
        </span>
      ))}
      <motion.span
        initial={{ opacity: 0, scale: 0.4, rotate: -25 }}
        animate={{ opacity: 1, scale: 1, rotate: -4 }}
        transition={{ delay: 0.8, duration: 0.7, type: "spring", stiffness: 140, damping: 12 }}
        className="ml-1 inline-block"
      >
        <TicketIcon className="h-[0.42em] w-auto drop-shadow-[0_0_18px_rgba(255,60,80,.7)]" />
      </motion.span>
    </h1>
  );
}

function Hero() {
  const status = useMemo(previewStatus, []);
  return (
    <section className="relative px-4 pb-16 pt-10 text-center sm:pt-16">
      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.05 }}
        className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.28em] text-white/80"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#ff2bd6] shadow-[0_0_10px_#ff2bd6]" style={{ animation: "pulseGlow 2s infinite" }} />
        Immersive 3D ticketing platform
      </motion.p>
      <Headline />
      <motion.p
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 0.9, ease }}
        className="mx-auto mt-7 max-w-2xl text-base leading-relaxed text-white/75 sm:text-lg"
      >
        Experience events like never before. Explore immersive 3D venues, discover your perfect seat, preview your
        view, and book your tickets with complete confidence.
      </motion.p>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 1.05, ease }}
        className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row"
      >
        <Link href="/events" className="btn btn-primary w-full sm:w-auto">
          Book your ticket
          <span aria-hidden>→</span>
        </Link>
        <a href="#how" className="btn btn-ghost w-full sm:w-auto">
          Explore the experience
        </a>
      </motion.div>

      {/* cinematic arena monitor */}
      <motion.div
        initial={{ opacity: 0, y: 90, rotateX: 22, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
        transition={{ duration: 1.4, ease, delay: 0.7 }}
        style={{ perspective: 1800, transformStyle: "preserve-3d" }}
        className="relative mx-auto mt-14 max-w-6xl"
      >
        <div className="relative overflow-hidden rounded-[26px] border-[10px] border-[#0b0207] bg-black shadow-[0_40px_120px_-20px_rgba(255,30,90,.45),0_0_0_1px_rgba(255,255,255,.08)] sm:rounded-[34px]">
          <div className="relative aspect-[4/3] w-full sm:aspect-[16/8]">
            <ArenaView
              preview
              status={status}
              prices={[]}
              focusSec={null}
              mode="overview"
              activeSeat={null}
              viewFromSeat={null}
              artist="ELARA"
              tour="Afterglow World Tour"
              fallback={
                <div className="grid h-full place-items-center bg-gradient-to-b from-[#2a1470] to-[#a21caf] p-6 text-center">
                  <p className="display text-4xl font-bold">ELARA · AFTERGLOW</p>
                </div>
              }
            />
            <div className="pointer-events-none absolute left-4 top-3 text-[10px] font-bold uppercase tracking-[0.25em] text-white/80 sm:left-6 sm:top-4">
              Caldera Arena
            </div>
            <div className="pointer-events-none absolute right-4 top-3 text-[10px] font-bold uppercase tracking-[0.2em] text-white/80 sm:right-6 sm:top-4">
              Elara · Afterglow World Tour
            </div>
            <Link
              href="/events"
              className="glass-dark absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-2 text-[11px] font-bold uppercase tracking-widest transition hover:scale-105"
            >
              <span className="hidden text-white/70 sm:inline">Floor · Row A · Seat 12</span>
              <span className="rounded-full bg-white px-3 py-1 text-[#2a0012]">Pick your seat →</span>
            </Link>
          </div>
        </div>
        {/* underglow */}
        <div className="pointer-events-none absolute inset-x-6 -bottom-6 h-10 rounded-full bg-[#ff2bd6]/60 blur-2xl" />
        <div className="mt-4 flex justify-center gap-3 sm:gap-5">
          {Array.from({ length: 14 }).map((_, i) => (
            <span
              key={i}
              className="h-2.5 w-2.5 rounded-full bg-[#ff7ae8] shadow-[0_0_14px_5px_rgba(255,43,214,.7)]"
              style={{ animation: `ledRun 2.4s ${i * 0.17}s infinite ease-in-out` }}
            />
          ))}
        </div>
      </motion.div>
    </section>
  );
}

const steps = [
  { n: "01", t: "Enter the arena", d: "Choose an event and the full venue renders in real-time 3D. Drag to rotate, scroll or pinch to zoom, right-drag or two fingers to pan." },
  { n: "02", t: "Pick a section", d: "Tap any section — the camera glides to it while its availability and price range appear. VIP floor to upper bowl, every zone is live." },
  { n: "03", t: "Choose your exact seat", d: "Hover any seat to see its row, number and price. Click to select. Every seat is its own object with its own price and status." },
  { n: "04", t: "Preview & book", d: "Jump into the seat's point of view, then lock it in. Seats are held for 10 minutes while you check out — no double bookings, ever." },
];

function How() {
  return (
    <section id="how" className="relative mx-auto max-w-7xl scroll-mt-24 px-4 py-24">
      <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.8, ease }} className="mb-14 max-w-3xl">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.3em] text-[#ff7a59]">How 3D seat selection works</p>
        <h2 className="display text-5xl font-semibold uppercase leading-none sm:text-7xl">See your seat <span className="text-[#ff2bd6]">before</span> you buy it</h2>
      </motion.div>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <motion.div
            key={s.n}
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.7, ease, delay: i * 0.1 }}
            whileHover={{ y: -8 }}
            className="glass group relative overflow-hidden rounded-3xl p-7"
          >
            <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#ff2bd6]/20 blur-3xl transition-opacity group-hover:opacity-100" />
            <span className="display text-6xl font-bold text-white/15">{s.n}</span>
            <h3 className="display mt-3 text-3xl font-semibold uppercase">{s.t}</h3>
            <p className="mt-3 text-sm leading-relaxed text-white/65">{s.d}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

const features = [
  { g: "◎", t: "Immersive 3D Venue Exploration", d: "A full oval arena — floor, lower bowl, premium and upper tiers, stage, LED walls and rigging — rendered live in your browser." },
  { g: "✦", t: "Interactive Seat Selection", d: "Thousands of individually selectable seats with hover glow, selection animation and a first-person view from your seat." },
  { g: "◉", t: "Real-Time Seat Availability", d: "Availability is read from the server and refreshed continuously. Seats someone else is holding show up instantly." },
  { g: "₹", t: "Transparent Seat Pricing", d: "Every section and row is priced individually. Fees, taxes and discounts are itemised and your total updates as you pick." },
  { g: "⛨", t: "Secure Ticket Booking", d: "Server-side validation of seats and prices, timed holds and atomic booking prevent double sales. Digital QR tickets on confirmation." },
];

function Features() {
  return (
    <section id="features" className="relative mx-auto max-w-7xl scroll-mt-24 px-4 py-20">
      <motion.h2 initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8, ease }} className="display mb-12 text-5xl font-semibold uppercase leading-none sm:text-7xl">
        Built like a <span className="bg-gradient-to-r from-[#ff6a2c] to-[#ff2bd6] bg-clip-text text-transparent">premium tech brand</span>
      </motion.h2>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
        {features.map((f, i) => (
          <motion.div
            key={f.t}
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, ease, delay: i * 0.08 }}
            whileHover={{ scale: 1.02 }}
            className={`glass relative overflow-hidden rounded-3xl p-7 ${i < 2 ? "lg:col-span-3" : "lg:col-span-2"}`}
          >
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#ff4d1f] to-[#c026d3] text-2xl font-bold shadow-[0_0_28px_rgba(255,60,120,.5)]">{f.g}</span>
            <h3 className="display mt-5 text-3xl font-semibold uppercase leading-tight">{f.t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/65">{f.d}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function Cta() {
  return (
    <section className="mx-auto max-w-7xl px-4 pb-24 pt-10">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, ease }}
        className="relative overflow-hidden rounded-[2.5rem] border border-white/15 bg-gradient-to-br from-[#5a0a28] via-[#2a0014] to-[#3b0a5c] p-10 text-center sm:p-20"
      >
        <div className="absolute -left-20 top-0 h-72 w-72 rounded-full bg-[#ff4d1f]/30 blur-[100px]" />
        <div className="absolute -right-20 bottom-0 h-72 w-72 rounded-full bg-[#ff2bd6]/30 blur-[100px]" />
        <h2 className="display relative text-5xl font-semibold uppercase leading-none sm:text-8xl">Your seat is waiting</h2>
        <p className="relative mx-auto mt-5 max-w-xl text-white/70">Three live events. One arena. Pick the exact seat you want and see the stage from there.</p>
        <Link href="/events" className="btn btn-primary relative mt-9">Book your ticket →</Link>
      </motion.div>
    </section>
  );
}

export default function Landing() {
  return (
    <main className="relative">
      <NeonBackground />
      <Navbar />
      <Hero />
      <How />
      <Features />
      <Cta />
      <footer className="border-t border-white/10 px-4 py-10 text-center text-xs uppercase tracking-[0.25em] text-white/40">
        © {new Date().getFullYear()} VANTAGE · The future of ticketing · Demo venue &amp; events
      </footer>
    </main>
  );
}
