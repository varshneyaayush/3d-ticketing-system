import { sql } from "drizzle-orm";
import { db } from "@/db";
import {
  eventSeats,
  eventSectionPrices,
  events,
  seatSections,
  seats,
  venues,
} from "@/db/schema";
import { buildArena, seatPrice, SECTIONS } from "@/lib/arena";

// Base ticket price (₹) per section for the flagship event. Other events scale it.
const BASE: Record<string, number> = {
  VIP: 14999, FRT: 8999, GA: 3499,
  LBW: 5999, LBE: 5999, LBS: 5499,
  PRW: 7999, PRE: 7999, PRS: 7499,
  UBW: 2499, UBE: 2499, UBS: 2199,
};

const SOLD_P: Record<string, number> = { floor: 0.38, lower: 0.3, premium: 0.34, upper: 0.2 };

function mulberry32(a: number) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EVENTS = [
  {
    slug: "elara-afterglow-world-tour",
    name: "ELARA — Afterglow World Tour",
    artist: "ELARA",
    genre: "Pop · Live Spectacle",
    description:
      "The sold-out Afterglow World Tour lands at Caldera Arena. Two hours of synth-soaked anthems, a 360° light rig and a stage that rises out of a glowing sunset sphere.",
    image: "/images/elara.jpg",
    days: 21, factor: 1, soldBoost: 1.35, feeBps: 500,
  },
  {
    slug: "vanta-midnight-circuit",
    name: "VANTA — Midnight Circuit",
    artist: "VANTA & Special Guests",
    genre: "Electronic · Laser Show",
    description:
      "An all-night electronic journey: crimson lasers, wall-to-wall LED and a sound system tuned for the whole bowl. Dance on the floor or watch the grid light up from above.",
    image: "/images/vanta.jpg",
    days: 38, factor: 0.7, soldBoost: 0.8, feeBps: 450,
  },
  {
    slug: "meridian-symphonic-rock-night",
    name: "The Meridian Orchestra — Symphonic Rock Night",
    artist: "The Meridian Orchestra feat. Kael Voss",
    genre: "Symphonic Rock",
    description:
      "A 60-piece orchestra meets stadium-size guitars. Iconic rock anthems reimagined under towering violet spotlights — an evening built for the best seat in the house.",
    image: "/images/meridian.jpg",
    days: 56, factor: 0.82, soldBoost: 0.55, feeBps: 500,
  },
];

let seeding: Promise<void> | null = null;

export function ensureSeeded() {
  if (!seeding) {
    seeding = seed().catch((e) => {
      seeding = null;
      throw e;
    });
  }
  return seeding;
}

async function seed() {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(424242)`);
    const existing = await tx.select({ id: venues.id }).from(venues).limit(1);
    if (existing.length) return;

    const { seats: geo, sections } = buildArena();
    const [venue] = await tx
      .insert(venues)
      .values({
        slug: "caldera-arena",
        name: "Caldera Arena",
        city: "Mumbai",
        address: "Bandra Kurla Complex, Mumbai, India",
        capacity: geo.length,
      })
      .returning();

    await tx.insert(seatSections).values(
      sections.map((s, i) => ({
        venueId: venue.id, code: s.code, name: s.name, category: s.category,
        tier: s.tier, rowsCount: s.rows, seatCount: s.count, sortOrder: i,
      })),
    );

    for (let i = 0; i < geo.length; i += 1500) {
      await tx.insert(seats).values(
        geo.slice(i, i + 1500).map((g) => ({
          venueId: venue.id, sectionCode: g.sec, code: g.code, row: g.row,
          rowIndex: g.rowIndex, number: g.num, idx: g.i,
        })),
      );
    }

    for (const [ei, ev] of EVENTS.entries()) {
      const starts = new Date(Date.now() + ev.days * 86400000);
      starts.setHours(19, 30, 0, 0);
      const [event] = await tx
        .insert(events)
        .values({
          slug: ev.slug, venueId: venue.id, name: ev.name, artist: ev.artist,
          genre: ev.genre, description: ev.description, image: ev.image,
          startsAt: starts, feeBps: ev.feeBps,
        })
        .returning();

      const prices: Record<string, number> = {};
      for (const s of SECTIONS) prices[s.code] = Math.round((BASE[s.code] * ev.factor) / 10) * 10 - 1;
      await tx.insert(eventSectionPrices).values(
        SECTIONS.map((s) => ({ eventId: event.id, sectionCode: s.code, basePrice: prices[s.code] })),
      );

      const rnd = mulberry32(1000 + ei * 77);
      const rows = geo.map((g) => {
        const sec = SECTIONS[g.secIdx];
        let status = "available";
        const r = rnd();
        // front rows of each section sell first
        const frontBias = 1 + 0.5 * (1 - g.rowIndex / Math.max(1, sec.rows - 1));
        if (r < SOLD_P[sec.tier] * ev.soldBoost * frontBias * 0.75) status = "sold";
        else if (r > 0.975 && r <= 0.99) status = "reserved";
        else if (r > 0.99) status = "unavailable";
        return {
          eventId: event.id, seatCode: g.code, sectionCode: g.sec, idx: g.i, status,
          price: seatPrice(prices[g.sec], g.rowIndex, sec.rows) - (prices[g.sec] % 10 === 9 ? 1 : 0),
        };
      });
      for (let i = 0; i < rows.length; i += 1500) {
        await tx.insert(eventSeats).values(rows.slice(i, i + 1500));
      }
    }
  });
}
