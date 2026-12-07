import { sql } from "drizzle-orm";
import { db } from "@/db";
import { events, venues } from "@/db/schema";
import { SECTIONS } from "@/lib/arena";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const evs = await db.select().from(events).orderBy(events.startsAt);
  const vs = await db.select().from(venues);
  const stats = await db.execute(sql`
    select event_id, section_code,
      count(*) filter (where status = 'available' or (status = 'held' and hold_expires_at < now()))::int as avail,
      count(*)::int as total,
      min(price) filter (where status = 'available' or (status = 'held' and hold_expires_at < now()))::int as min_price,
      max(price)::int as max_price
    from event_seats group by event_id, section_code`);
  const rows = stats.rows as {
    event_id: number; section_code: string; avail: number; total: number; min_price: number | null; max_price: number;
  }[];

  const out = evs.map((e) => {
    const mine = rows.filter((r) => r.event_id === e.id);
    const cats = new Map<string, { name: string; from: number; avail: number }>();
    for (const r of mine) {
      const cat = SECTIONS.find((s) => s.code === r.section_code)!.category;
      const c = cats.get(cat) ?? { name: cat, from: Infinity, avail: 0 };
      c.from = Math.min(c.from, r.min_price ?? r.max_price);
      c.avail += r.avail;
      cats.set(cat, c);
    }
    const v = vs.find((x) => x.id === e.venueId)!;
    const categories = [...cats.values()].sort((a, b) => b.from - a.from);
    return {
      id: e.id, slug: e.slug, name: e.name, artist: e.artist, genre: e.genre,
      description: e.description, image: e.image, startsAt: e.startsAt.toISOString(),
      venue: { name: v.name, city: v.city },
      categories,
      startingPrice: Math.min(...categories.map((c) => c.from)),
      available: mine.reduce((a, r) => a + r.avail, 0),
      total: mine.reduce((a, r) => a + r.total, 0),
    };
  });
  return Response.json({ events: out });
}
