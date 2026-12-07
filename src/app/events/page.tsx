"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Navbar, NeonBackground, Spinner } from "@/components/ui/Shared";
import { fmtDate, fmtTime } from "@/lib/client";
import { inr } from "@/lib/pricing";

type EventCard = {
  slug: string; name: string; artist: string; genre: string; description: string; image: string;
  startsAt: string; venue: { name: string; city: string };
  categories: { name: string; from: number; avail: number }[];
  startingPrice: number; available: number; total: number;
};

export default function EventsPage() {
  const [events, setEvents] = useState<EventCard[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/events")
      .then((r) => r.json())
      .then((d) => setEvents(d.events))
      .catch(() => setErr("Could not load events."));
  }, []);

  return (
    <main className="relative min-h-screen">
      <NeonBackground />
      <Navbar />
      <section className="mx-auto max-w-7xl px-4 pb-24 pt-12">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-12">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.3em] text-[#ff7a59]">Step 1 · Choose your event</p>
          <h1 className="display text-6xl font-semibold uppercase leading-none sm:text-8xl">Book your ticket</h1>
          <p className="mt-4 max-w-xl text-white/65">Pick an event, then walk the arena in 3D and choose the exact seat you want.</p>
        </motion.div>

        {!events && !err && (
          <div className="grid place-items-center py-32"><Spinner label="Loading events" /></div>
        )}
        {err && <p className="text-red-300">{err}</p>}

        <div className="grid gap-8 lg:grid-cols-3">
          {events?.map((e, i) => (
            <motion.article
              key={e.slug}
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: i * 0.12, ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ y: -8 }}
              className="glass group flex flex-col overflow-hidden rounded-[2rem]"
            >
              <div className="relative h-56 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={e.image} alt={e.name} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#12000a] via-[#12000a]/20 to-transparent" />
                <span className="absolute left-4 top-4 rounded-full glass-dark px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em]">{e.genre}</span>
                <span className="absolute right-4 top-4 rounded-full bg-[#ff2bd6]/80 px-3 py-1 text-[10px] font-bold uppercase tracking-widest">
                  {Math.round((e.available / e.total) * 100)}% left
                </span>
              </div>
              <div className="flex flex-1 flex-col p-6">
                <h2 className="display text-4xl font-semibold uppercase leading-[0.95]">{e.name}</h2>
                <p className="mt-2 text-sm font-semibold text-[#ff9fb4]">{e.artist}</p>
                <dl className="mt-4 space-y-1 text-sm text-white/70">
                  <div className="flex gap-2"><dt className="text-white/40">Venue</dt><dd>{e.venue.name}, {e.venue.city}</dd></div>
                  <div className="flex gap-2"><dt className="text-white/40">When</dt><dd>{fmtDate(e.startsAt)} · {fmtTime(e.startsAt)}</dd></div>
                </dl>
                <p className="mt-4 text-sm leading-relaxed text-white/60">{e.description}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {e.categories.map((c) => (
                    <span key={c.name} className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] text-white/75">
                      {c.name} <span className="text-white/45">from {inr(c.from)}</span>
                    </span>
                  ))}
                </div>
                <div className="mt-auto flex items-end justify-between gap-3 pt-6">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-white/45">Starting from</p>
                    <p className="display text-4xl font-semibold">{inr(e.startingPrice)}</p>
                  </div>
                  <Link href={`/events/${e.slug}`} className="btn btn-primary btn-sm">View seats</Link>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      </section>
    </main>
  );
}
