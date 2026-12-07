"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";

export function NeonBackground({ intense = true }: { intense?: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#12000a]">
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,#4a0019_0%,#2a0012_38%,#12000a_80%)]" />
      <div
        className="absolute -left-[10%] top-[8%] h-[55vh] w-[55vw] rounded-full bg-[#b3123a]/30 blur-[120px]"
        style={{ animation: "drift 14s ease-in-out infinite" }}
      />
      <div
        className="absolute -right-[12%] top-[35%] h-[50vh] w-[50vw] rounded-full bg-[#8b2cf5]/25 blur-[130px]"
        style={{ animation: "drift 18s ease-in-out infinite reverse" }}
      />
      <div
        className="absolute bottom-[-20%] left-[20%] h-[45vh] w-[60vw] rounded-full bg-[#ff2bd6]/20 blur-[140px]"
        style={{ animation: "drift 16s ease-in-out infinite" }}
      />
      {intense && (
        <>
          <div className="neon-strip" style={{ left: "9%", top: "-6vh", height: "52vh", transform: "rotate(27deg)" }}>
            <span className="sheen" />
          </div>
          <div className="neon-strip" style={{ left: "26%", top: "-14vh", height: "78vh", transform: "rotate(27deg)" }}>
            <span className="sheen" />
          </div>
        </>
      )}
      <div className="absolute inset-0 bg-[radial-gradient(90%_60%_at_50%_100%,transparent,rgba(0,0,0,.45))]" />
    </div>
  );
}

export function TicketIcon({ className = "h-10 w-auto" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 56" className={className} aria-label="Admit one ticket">
      <defs>
        <linearGradient id="tk" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff6b6b" />
          <stop offset="1" stopColor="#d6204a" />
        </linearGradient>
      </defs>
      <path
        d="M8 4h80a4 4 0 0 1 4 4v10a8 8 0 0 0 0 16v14a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V34a8 8 0 0 0 0-16V8a4 4 0 0 1 4-4Z"
        fill="url(#tk)"
        stroke="#ffd1d1"
        strokeOpacity=".7"
        strokeWidth="1.5"
      />
      <path d="M26 8v40" stroke="#fff" strokeOpacity=".55" strokeDasharray="3 3" />
      <rect x="32" y="14" width="52" height="28" rx="3" fill="none" stroke="#7a0c24" strokeWidth="1.4" />
      <text x="58" y="28" textAnchor="middle" fontSize="10" fontWeight="800" fill="#5c0818" fontFamily="Arial Black, Arial">
        ADMIT
      </text>
      <text x="58" y="39" textAnchor="middle" fontSize="10" fontWeight="800" fill="#5c0818" fontFamily="Arial Black, Arial">
        ONE
      </text>
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="group flex items-center gap-3">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#ff4d1f] via-[#e11d48] to-[#c026d3] shadow-[0_0_24px_rgba(255,60,60,.6)] transition-transform duration-300 group-hover:rotate-[-8deg] group-hover:scale-110">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round">
          <path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4Z" />
          <path d="M14 6v12" strokeDasharray="2 2" />
        </svg>
      </span>
      <span className="display text-2xl font-bold leading-none tracking-[0.18em]">VANTAGE</span>
    </Link>
  );
}

export function Navbar({ minimal = false }: { minimal?: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/#how", label: "Experience" },
    { href: "/#features", label: "Features" },
    { href: "/events", label: "Events" },
  ];
  return (
    <header className="sticky top-0 z-40">
      <div className="mx-auto mt-3 flex max-w-7xl items-center justify-between gap-4 rounded-full glass-dark px-4 py-2.5 sm:px-6" style={{ width: "calc(100% - 1.5rem)" }}>
        <Logo />
        {!minimal && (
          <nav className="hidden items-center gap-8 md:flex">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`text-xs font-semibold uppercase tracking-[0.18em] transition-colors hover:text-white ${
                  path === l.href ? "text-white" : "text-white/60"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-2">
          <Link href="/events" className="btn btn-primary btn-sm">
            Book Your Ticket
          </Link>
          {!minimal && (
            <button
              aria-label="Menu"
              onClick={() => setOpen((o) => !o)}
              className="grid h-10 w-10 place-items-center rounded-full border border-white/20 md:hidden"
            >
              <span className="block h-0.5 w-4 bg-white shadow-[0_5px_0_#fff,0_-5px_0_#fff]" />
            </button>
          )}
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mx-3 mt-2 rounded-3xl glass-dark p-4 md:hidden"
          >
            {links.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="block rounded-xl px-4 py-3 text-sm font-semibold uppercase tracking-widest text-white/80 hover:bg-white/10">
                {l.label}
              </Link>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <div
        className="h-12 w-12 rounded-full border-2 border-white/15 border-t-[#ff2bd6]"
        style={{ animation: "spin360 .9s linear infinite" }}
      />
      {label && <p className="text-xs uppercase tracking-[0.25em] text-white/60">{label}</p>}
    </div>
  );
}
