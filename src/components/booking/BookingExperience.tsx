"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ArenaView from "@/components/arena/ArenaView";
import type { ArenaApi, ArenaMode } from "@/components/arena/ArenaScene";
import SeatMap2D, { type Map2DApi } from "@/components/arena/SeatMap2D";
import { Logo, NeonBackground, Spinner } from "@/components/ui/Shared";
import { buildArena, STATUS_COLORS, STATUS_LABEL, type SectionInfo } from "@/lib/arena";
import { fmtClock, fmtDate, fmtTime, getClientId, postJson } from "@/lib/client";
import { computePricing, inr, type PricingConfig } from "@/lib/pricing";

type EventData = {
  event: { id: number; slug: string; name: string; artist: string; genre: string; description: string; image: string; startsAt: string; maxSeats: number };
  venue: { name: string; city: string; address: string };
  pricing: PricingConfig;
  st: string;
  pr: number[];
};
type HoldResp = { ok?: boolean; error?: string; seats?: { code: string }[]; secondsLeft?: number };

const ease = [0.22, 1, 0.36, 1] as const;

function useDesktop() {
  const [d, setD] = useState(true);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)");
    const f = () => setD(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return d;
}

const TIER_VIEW: Record<string, string> = {
  floor: "Floor-level seating right in the energy of the show, with the stage at eye height.",
  lower: "Raised lower-bowl seating with clean, unobstructed sightlines to the stage and LED walls.",
  premium: "Club-level elevated view with the whole production in frame and quicker lounge access.",
  upper: "Panoramic upper-bowl vantage — take in the full light show and the crowd below.",
};

export default function BookingExperience({ slug }: { slug: string }) {
  const router = useRouter();
  const arena = useMemo(() => buildArena(), []);
  const desktop = useDesktop();
  const [data, setData] = useState<EventData | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [clientId, setClientId] = useState("");
  const [view, setView] = useState<"3d" | "2d">("3d");
  const [focusSec, setFocusSec] = useState<string | null>(null);
  const [mode, setMode] = useState<ArenaMode>("overview");
  const [activeSeat, setActiveSeat] = useState<number | null>(null);
  const [viewFromSeat, setViewFromSeat] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [holdEnds, setHoldEnds] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [tip, setTip] = useState(true);
  const [busy, setBusy] = useState(false);
  const pending = useRef(0);
  const arenaApi = useRef<ArenaApi | null>(null);
  const mapApi = useRef<Map2DApi | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((m: string) => {
    setToast(m);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  /* ---- data ---- */
  const load = useCallback(
    async (cid: string, initial = false) => {
      try {
        const [e, c] = await Promise.all([
          fetch(`/api/events/${slug}?clientId=${encodeURIComponent(cid)}`, { cache: "no-store" }),
          fetch(`/api/events/${slug}/cart?clientId=${encodeURIComponent(cid)}`, { cache: "no-store" }),
        ]);
        if (!e.ok) throw new Error("Event not found");
        const d = (await e.json()) as EventData;
        const cart = (await c.json()) as { secondsLeft: number; seats: unknown[] };
        if (initial) setData(d);
        if (pending.current === 0) {
          setStatus(d.st);
          setHoldEnds(cart.seats.length ? Date.now() + cart.secondsLeft * 1000 : null);
          if (!initial) setData((old) => (old ? { ...old, pr: d.pr } : old));
        }
      } catch (err) {
        if (initial) setError(err instanceof Error ? err.message : "Failed to load");
      }
    },
    [slug],
  );

  useEffect(() => {
    const cid = getClientId();
    setClientId(cid);
    load(cid, true);
  }, [load]);

  // real-time availability polling
  useEffect(() => {
    if (!clientId) return;
    const t = setInterval(() => {
      if (!document.hidden) load(clientId);
    }, 7000);
    return () => clearInterval(t);
  }, [clientId, load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setTip(false), 9000);
    return () => clearTimeout(t);
  }, []);

  const secondsLeft = holdEnds ? Math.max(0, Math.round((holdEnds - now) / 1000)) : 0;
  useEffect(() => {
    if (holdEnds && now && now > holdEnds + 500 && clientId) {
      setHoldEnds(null);
      say("Your seat hold expired — seats were released.");
      load(clientId);
    }
  }, [now, holdEnds, clientId, load, say]);

  /* ---- derived ---- */
  const selected = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < status.length; i++) if (status[i] === "M") out.push(i);
    return out;
  }, [status]);

  const pricing = useMemo(
    () => (data ? computePricing(selected.map((i) => data.pr[i]), data.pricing) : null),
    [selected, data],
  );

  const secStats = useMemo(() => {
    if (!data) return {} as Record<string, { avail: number; total: number; min: number; max: number }>;
    const out: Record<string, { avail: number; total: number; min: number; max: number }> = {};
    for (const s of arena.sections) {
      let avail = 0, min = Infinity, max = 0;
      for (let i = s.first; i < s.first + s.count; i++) {
        max = Math.max(max, data.pr[i]);
        if (status[i] === "A" || status[i] === "M") {
          avail++;
          min = Math.min(min, data.pr[i]);
        }
      }
      out[s.code] = { avail, total: s.count, min: min === Infinity ? Math.min(...data.pr.slice(s.first, s.first + s.count)) : min, max };
    }
    return out;
  }, [status, data, arena]);

  /* ---- seat actions ---- */
  const applyHeld = useCallback((codes: string[]) => {
    const set = new Set(codes);
    setStatus((s) => {
      const chars = s.split("");
      for (let i = 0; i < chars.length; i++) {
        const inSet = set.has(arena.seats[i].code);
        if (inSet) chars[i] = "M";
        else if (chars[i] === "M") chars[i] = "A";
      }
      return chars.join("");
    });
  }, [arena]);

  const setChar = (i: number, ch: string) =>
    setStatus((s) => s.slice(0, i) + ch + s.slice(i + 1));

  const addSeat = useCallback(
    async (i: number) => {
      if (!data) return;
      if (selected.length >= data.event.maxSeats) return say(`You can book up to ${data.event.maxSeats} seats per order.`);
      pending.current++;
      setChar(i, "M");
      const r = await postJson<HoldResp>("/api/holds", { slug, clientId, action: "add", codes: [arena.seats[i].code] });
      pending.current--;
      if (r.ok) {
        applyHeld((r.data.seats ?? []).map((s) => s.code));
        setHoldEnds(Date.now() + (r.data.secondsLeft ?? 600) * 1000);
      } else {
        setChar(i, r.status === 409 ? "R" : "A");
        say(r.data.error ?? "Could not hold that seat.");
        load(clientId);
      }
    },
    [data, selected.length, slug, clientId, arena, applyHeld, say, load],
  );

  const removeSeat = useCallback(
    async (i: number) => {
      pending.current++;
      setChar(i, "A");
      const r = await postJson<HoldResp>("/api/holds", { slug, clientId, action: "release", codes: [arena.seats[i].code] });
      pending.current--;
      if (r.ok) {
        const left = r.data.seats ?? [];
        applyHeld(left.map((s) => s.code));
        setHoldEnds(left.length ? Date.now() + (r.data.secondsLeft ?? 600) * 1000 : null);
      } else load(clientId);
    },
    [slug, clientId, arena, applyHeld, load],
  );

  const onSeatClick = useCallback(
    (i: number) => {
      setActiveSeat(i);
      setViewFromSeat(null);
      const sec = arena.seats[i].sec;
      if (focusSec !== sec) setFocusSec(sec);
      if (mode === "overview") setMode("section");
      const ch = status[i];
      if (ch === "A") addSeat(i);
      else if (ch === "S" || ch === "R" || ch === "U") say(ch === "S" ? "That seat is already sold." : ch === "R" ? "That seat is reserved." : "That seat is unavailable.");
    },
    [arena, focusSec, mode, status, addSeat, say],
  );

  const onSectionClick = useCallback((code: string) => {
    setFocusSec(code);
    setMode((m) => (m === "seats" && view === "3d" ? "seats" : "section"));
    setActiveSeat(null);
    setViewFromSeat(null);
  }, [view]);

  const toOverview = useCallback(() => {
    setFocusSec(null);
    setMode("overview");
    setActiveSeat(null);
    setViewFromSeat(null);
    arenaApi.current?.reset();
    mapApi.current?.reset();
  }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (viewFromSeat !== null) setViewFromSeat(null);
      else if (activeSeat !== null) setActiveSeat(null);
      else if (focusSec) toOverview();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [viewFromSeat, activeSeat, focusSec, toOverview]);

  const goSummary = async () => {
    setBusy(true);
    router.push(`/events/${slug}/summary`);
  };

  const continueBooking = async () => {
    if (activeSeat !== null && status[activeSeat] === "A") await addSeat(activeSeat);
    goSummary();
  };

  if (error) {
    return (
      <div className="grid min-h-screen place-items-center px-4 text-center">
        <NeonBackground />
        <div>
          <p className="display text-5xl">Event not found</p>
          <Link href="/events" className="btn btn-primary mt-6">Back to events</Link>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="grid min-h-screen place-items-center">
        <NeonBackground />
        <Spinner label="Loading event" />
      </div>
    );
  }

  const sec: SectionInfo | undefined = arena.sections.find((s) => s.code === focusSec);
  const seat = activeSeat !== null ? arena.seats[activeSeat] : null;
  const seatSec = seat ? arena.sections[seat.secIdx] : null;
  const tour = data.event.name.includes("—") ? data.event.name.split("—")[1].trim() : data.event.genre;
  const artistShort = data.event.artist.split(/ feat\.| &/)[0];

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#08020a]">
      {/* ---- main view ---- */}
      <div className="absolute inset-0">
        {view === "3d" ? (
          <ArenaView
            status={status}
            prices={data.pr}
            focusSec={focusSec}
            mode={mode}
            activeSeat={activeSeat}
            viewFromSeat={viewFromSeat}
            artist={artistShort}
            tour={tour}
            apiRef={arenaApi}
            onSectionClick={onSectionClick}
            onSeatClick={onSeatClick}
            onUnsupported={() => {
              setView("2d");
              say("3D isn't supported on this device — showing the 2D seating map.");
            }}
          />
        ) : (
          <SeatMap2D
            status={status}
            prices={data.pr}
            focusSec={focusSec}
            activeSeat={activeSeat}
            onSeatClick={onSeatClick}
            onSectionClick={(c) => {
              setFocusSec(c);
              setMode("seats");
              setActiveSeat(null);
            }}
            apiRef={mapApi}
          />
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/70 to-transparent" />

      {/* ---- top bar ---- */}
      {viewFromSeat === null && (
        <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-3 pt-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3 rounded-full glass-dark py-2 pl-2 pr-4">
            <Link href="/events" aria-label="Back to events" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 transition hover:bg-white/25">←</Link>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-bold">{data.event.name}</p>
              <p className="truncate text-[11px] text-white/55">
                {data.venue.name} · {fmtDate(data.event.startsAt)} · {fmtTime(data.event.startsAt)}
              </p>
            </div>
          </div>
          <div className="relative flex rounded-full glass-dark p-1 text-[11px] font-bold uppercase tracking-widest">
            {(["3d", "2d"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`relative z-10 rounded-full px-4 py-2 transition-colors ${view === v ? "text-white" : "text-white/55 hover:text-white"}`}
              >
                {view === v && (
                  <motion.span layoutId="viewpill" className="absolute inset-0 -z-10 rounded-full bg-gradient-to-r from-[#e11d48] to-[#c026d3]" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
                )}
                {v === "3d" ? "3D Arena" : "2D Map"}
              </button>
            ))}
          </div>
          <div className="hidden lg:block"><Logo /></div>
        </header>
      )}

      {/* ---- sections list (desktop) ---- */}
      {viewFromSeat === null && desktop && (
        <motion.aside
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, ease, delay: 0.3 }}
          className="scroll-thin absolute bottom-24 left-5 top-24 z-10 w-72 overflow-y-auto rounded-3xl glass-dark p-3"
        >
          <p className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.25em] text-white/45">Sections</p>
          {arena.sections.map((s) => {
            const st = secStats[s.code];
            const on = focusSec === s.code;
            const pct = st ? st.avail / st.total : 0;
            return (
              <button
                key={s.code}
                onClick={() => onSectionClick(s.code)}
                className={`group mb-1 w-full rounded-2xl px-3 py-2.5 text-left transition ${on ? "bg-white/15 ring-1 ring-fuchsia-400/70" : "hover:bg-white/8"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color, boxShadow: `0 0 10px ${s.color}` }} />
                    {s.name}
                  </span>
                  <span className="text-xs font-semibold text-white/70">{st ? inr(st.min) : ""}+</span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-emerald-400/80 transition-all duration-700" style={{ width: `${pct * 100}%` }} />
                </div>
                <p className="mt-1 text-[10px] text-white/45">{st?.avail.toLocaleString("en-IN")} of {st?.total.toLocaleString("en-IN")} available</p>
              </button>
            );
          })}
        </motion.aside>
      )}

      {/* ---- sections chips (mobile) ---- */}
      {viewFromSeat === null && !desktop && (
        <div className="scroll-thin absolute inset-x-0 top-[68px] z-10 flex gap-2 overflow-x-auto px-3 pb-2">
          {arena.sections.map((s) => (
            <button
              key={s.code}
              onClick={() => onSectionClick(s.code)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur transition ${
                focusSec === s.code ? "border-fuchsia-400 bg-fuchsia-600/70" : "border-white/15 bg-black/55 text-white/80"
              }`}
            >
              {s.name.replace("Seating ", "").replace(" Bowl", "")}
            </button>
          ))}
        </div>
      )}

      {/* ---- camera controls ---- */}
      {viewFromSeat === null && (
        <div className="absolute right-3 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-2 sm:right-5" style={{ marginTop: !desktop && activeSeat !== null ? "-14vh" : 0 }}>
          {[
            { l: "+", f: 0.72, t: "Zoom in" },
            { l: "−", f: 1.4, t: "Zoom out" },
          ].map((b) => (
            <button
              key={b.l}
              title={b.t}
              aria-label={b.t}
              onClick={() => (view === "3d" ? arenaApi.current?.zoom(b.f) : mapApi.current?.zoom(1 / b.f))}
              className="glass-dark grid h-11 w-11 place-items-center rounded-full text-xl font-bold transition hover:scale-110 hover:bg-white/20 active:scale-90"
            >
              {b.l}
            </button>
          ))}
          <button
            title="Return to overview"
            aria-label="Return to overview"
            onClick={toOverview}
            className="glass-dark grid h-11 w-11 place-items-center rounded-full text-sm transition hover:scale-110 hover:bg-white/20 active:scale-90"
          >
            ⌂
          </button>
        </div>
      )}

      {/* ---- legend ---- */}
      {viewFromSeat === null && desktop && (
        <div className="glass-dark absolute bottom-5 left-5 z-10 flex items-center gap-4 rounded-full px-5 py-2.5 text-[11px] font-semibold">
          {(["A", "M", "R", "S", "U"] as const).map((k) => (
            <span key={k} className="flex items-center gap-1.5 text-white/75">
              <span className="h-3 w-3 rounded-[4px]" style={{ background: STATUS_COLORS[k], boxShadow: k === "M" ? "0 0 10px #ff2bd6" : undefined }} />
              {STATUS_LABEL[k]}
            </span>
          ))}
        </div>
      )}

      {/* ---- hint ---- */}
      <AnimatePresence>
        {tip && view === "3d" && !focusSec && viewFromSeat === null && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ delay: 1.2 }}
            className="pointer-events-none absolute bottom-28 left-1/2 z-10 -translate-x-1/2 rounded-full glass-dark px-5 py-2 text-center text-[11px] font-semibold uppercase tracking-widest text-white/80"
          >
            Drag to rotate · Scroll / pinch to zoom · Tap a section
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---- section panel ---- */}
      <AnimatePresence>
        {sec && activeSeat === null && viewFromSeat === null && (
          <motion.section
            key={sec.code}
            initial={desktop ? { opacity: 0, x: 40 } : { opacity: 0, y: 60 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={desktop ? { opacity: 0, x: 40 } : { opacity: 0, y: 60 }}
            transition={{ duration: 0.5, ease }}
            className="absolute bottom-0 left-0 right-0 z-20 rounded-t-[2rem] glass-dark p-5 lg:bottom-auto lg:left-auto lg:right-5 lg:top-24 lg:w-[22rem] lg:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.25em]" style={{ color: sec.color }}>{sec.category}</p>
                <h2 className="display text-4xl font-semibold uppercase leading-none">{sec.name}</h2>
              </div>
              <button onClick={toOverview} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-white/10 hover:bg-white/25">✕</button>
            </div>
            {secStats[sec.code] && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/6 p-3">
                  <p className="text-[10px] uppercase tracking-widest text-white/45">Availability</p>
                  <p className="mt-1 text-lg font-bold">
                    {secStats[sec.code].avail.toLocaleString("en-IN")}
                    <span className="text-xs font-medium text-white/50"> / {secStats[sec.code].total.toLocaleString("en-IN")}</span>
                  </p>
                </div>
                <div className="rounded-2xl bg-white/6 p-3">
                  <p className="text-[10px] uppercase tracking-widest text-white/45">Price range</p>
                  <p className="mt-1 text-lg font-bold">
                    {inr(secStats[sec.code].min)}
                    {secStats[sec.code].max !== secStats[sec.code].min && <span className="text-xs font-medium text-white/50"> – {inr(secStats[sec.code].max)}</span>}
                  </p>
                </div>
              </div>
            )}
            <p className="mt-3 text-xs leading-relaxed text-white/60">{TIER_VIEW[sec.tier]}</p>
            <div className="mt-4 flex gap-2">
              {mode !== "seats" ? (
                <button onClick={() => setMode("seats")} className="btn btn-primary flex-1">Explore seats</button>
              ) : (
                <p className="flex-1 self-center rounded-2xl bg-white/6 px-4 py-3 text-center text-xs text-white/70">
                  {view === "3d" ? "Hover or tap any seat to select it" : "Tap any seat to select it"}
                </p>
              )}
              <button onClick={toOverview} className="btn btn-ghost">All sections</button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* ---- seat panel ---- */}
      <AnimatePresence>
        {seat && seatSec && activeSeat !== null && viewFromSeat === null && data && (
          <motion.section
            key="seat-panel"
            initial={desktop ? { opacity: 0, x: 60 } : { opacity: 0, y: 80 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={desktop ? { opacity: 0, x: 60 } : { opacity: 0, y: 80 }}
            transition={{ duration: 0.5, ease }}
            className="scroll-thin absolute bottom-0 left-0 right-0 z-20 max-h-[62vh] overflow-y-auto rounded-t-[2rem] glass-dark p-5 lg:bottom-auto lg:left-auto lg:right-5 lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:w-[24rem] lg:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-fuchsia-300">Seat information</p>
                <h2 className="display text-4xl font-semibold uppercase leading-none">Row {seat.row} · Seat {seat.num}</h2>
              </div>
              <button onClick={() => setActiveSeat(null)} aria-label="Close seat panel" className="grid h-9 w-9 place-items-center rounded-full bg-white/10 hover:bg-white/25">✕</button>
            </div>
            <motion.div
              initial="h"
              animate="s"
              variants={{ s: { transition: { staggerChildren: 0.05, delayChildren: 0.15 } } }}
              className="mt-4 space-y-2 text-sm"
            >
              {[
                ["Event", data.event.name],
                ["Venue", data.venue.name],
                ["Section", seatSec.name],
                ["Row", seat.row],
                ["Seat", String(seat.num)],
                ["Category", seatSec.category],
              ].map(([k, v]) => (
                <motion.div key={k} variants={{ h: { opacity: 0, y: 6 }, s: { opacity: 1, y: 0 } }} className="flex justify-between gap-4 border-b border-white/8 pb-2">
                  <span className="text-white/45">{k}</span>
                  <span className="text-right font-semibold">{v}</span>
                </motion.div>
              ))}
              <motion.div variants={{ h: { opacity: 0, y: 6 }, s: { opacity: 1, y: 0 } }} className="flex items-center justify-between pt-1">
                <span className="text-white/45">Ticket price</span>
                <span className="display text-4xl font-semibold">{inr(data.pr[activeSeat])}</span>
              </motion.div>
              <motion.div variants={{ h: { opacity: 0 }, s: { opacity: 1 } }} className="flex items-center justify-between">
                <span className="text-white/45">Status</span>
                <span className="inline-flex items-center gap-2 rounded-full bg-white/8 px-3 py-1 text-xs font-bold">
                  <span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLORS[status[activeSeat] as keyof typeof STATUS_COLORS] }} />
                  {STATUS_LABEL[status[activeSeat]]}
                </span>
              </motion.div>
            </motion.div>
            <div className="mt-4 rounded-2xl bg-white/6 p-3 text-xs leading-relaxed text-white/70">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-white/45">View from this seat</p>
              {Math.abs(seat.x) < 8 ? "Centre" : seat.x < 0 ? "Left" : "Right"} of the stage, about{" "}
              {Math.round(Math.hypot(seat.x, seat.z + 37.5))} m away. {TIER_VIEW[seatSec.tier]}
            </div>
            <div className="mt-4 grid gap-2">
              {view === "3d" && (
                <button onClick={() => setViewFromSeat(activeSeat)} className="btn btn-ghost">◉ View from seat</button>
              )}
              {status[activeSeat] === "M" ? (
                <button onClick={() => removeSeat(activeSeat)} className="btn btn-ghost">Remove from cart</button>
              ) : (
                <button onClick={() => addSeat(activeSeat)} disabled={status[activeSeat] !== "A"} className="btn btn-magenta">
                  {status[activeSeat] === "A" ? "Add to cart" : "Not available"}
                </button>
              )}
              <button onClick={continueBooking} disabled={busy || (selected.length === 0 && status[activeSeat] !== "A")} className="btn btn-primary">
                Continue booking →
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* ---- view-from-seat overlay ---- */}
      <AnimatePresence>
        {viewFromSeat !== null && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute inset-x-0 top-4 z-30 mx-auto flex w-fit items-center gap-3 rounded-full glass-dark px-4 py-2"
          >
            <span className="text-xs font-bold uppercase tracking-widest">
              View from {arena.sections[arena.seats[viewFromSeat].secIdx].name} · Row {arena.seats[viewFromSeat].row} · Seat {arena.seats[viewFromSeat].num}
            </span>
            <button onClick={() => setViewFromSeat(null)} className="btn btn-primary btn-sm">Exit view</button>
          </motion.div>
        )}
      </AnimatePresence>
      {viewFromSeat !== null && (
        <p className="pointer-events-none absolute bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-full glass-dark px-4 py-1.5 text-[11px] uppercase tracking-widest text-white/70">
          Drag to look around
        </p>
      )}

      {/* ---- cart bar ---- */}
      <AnimatePresence>
        {selected.length > 0 && pricing && viewFromSeat === null && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.45, ease }}
            className={`absolute bottom-4 left-1/2 z-30 w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 items-center gap-3 rounded-full glass-dark py-2 pl-5 pr-2 shadow-[0_10px_50px_-10px_rgba(255,43,214,.5)] ${
              !desktop && activeSeat !== null ? "hidden" : "flex"
            }`}
          >
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-sm font-bold">
                {selected.length} seat{selected.length > 1 ? "s" : ""} · <span className="text-fuchsia-300">{inr(pricing.total)}</span>
              </p>
              <p className="truncate text-[11px] text-white/50">
                incl. fees &amp; taxes{secondsLeft > 0 && <> · held for <span className="font-semibold text-orange-300">{fmtClock(secondsLeft)}</span></>}
              </p>
            </div>
            <button
              onClick={() => setActiveSeat(selected[selected.length - 1])}
              className="btn btn-ghost btn-sm hidden sm:inline-flex"
            >
              Details
            </button>
            <button onClick={goSummary} disabled={busy} className="btn btn-primary btn-sm">
              View cart →
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---- toast ---- */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute left-1/2 top-20 z-40 max-w-[90vw] -translate-x-1/2 rounded-2xl border border-orange-300/40 bg-[#2a0a0f]/95 px-5 py-3 text-center text-sm font-semibold shadow-xl backdrop-blur"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
