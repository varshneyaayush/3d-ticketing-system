import { computePricing } from "@/lib/pricing";
import { getEventBySlug, getHeldSeats, pricingCfg } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const clientId = new URL(req.url).searchParams.get("clientId") ?? "";
  const data = await getEventBySlug(slug);
  if (!data) return Response.json({ error: "Event not found" }, { status: 404 });
  const { event, venue } = data;
  const held = clientId ? await getHeldSeats(event.id, clientId) : { seats: [], secondsLeft: 0 };
  return Response.json({
    event: {
      name: event.name, artist: event.artist, slug: event.slug, image: event.image,
      startsAt: event.startsAt.toISOString(), maxSeats: event.maxSeats,
    },
    venue: { name: venue.name, city: venue.city, address: venue.address },
    seats: held.seats,
    secondsLeft: held.secondsLeft,
    config: pricingCfg(event),
    pricing: computePricing(held.seats.map((s) => s.price), pricingCfg(event)),
  });
}
