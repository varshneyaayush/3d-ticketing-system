import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getEventBySlug, pricingCfg } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getEventBySlug(slug);
  if (!data) return Response.json({ error: "Event not found" }, { status: 404 });
  const clientId = new URL(req.url).searchParams.get("clientId") ?? "";
  const { event, venue } = data;

  const res = await db.execute(sql`
    select price,
      case
        when status = 'held' and hold_expires_at > now() then (case when hold_token = ${clientId} then 'M' else 'R' end)
        when status = 'held' then 'A'
        when status = 'sold' then 'S'
        when status = 'reserved' then 'R'
        when status = 'unavailable' then 'U'
        else 'A' end as st
    from event_seats where event_id = ${event.id} order by idx`);
  const rows = res.rows as { price: number; st: string }[];

  return Response.json({
    event: {
      id: event.id, slug: event.slug, name: event.name, artist: event.artist, genre: event.genre,
      description: event.description, image: event.image, startsAt: event.startsAt.toISOString(),
      maxSeats: event.maxSeats,
    },
    venue: { name: venue.name, city: venue.city, address: venue.address },
    pricing: pricingCfg(event),
    st: rows.map((r) => r.st).join(""),
    pr: rows.map((r) => r.price),
  });
}
