import { and, eq, inArray, or, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { eventSeats } from "@/db/schema";
import { buildArena } from "@/lib/arena";
import { HOLD_MINUTES } from "@/lib/pricing";
import { getEventBySlug, getHeldSeats } from "@/lib/server";

export const dynamic = "force-dynamic";

class Conflict extends Error {}

// POST { slug, clientId, action: "add" | "release", codes?: string[] }
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const slug = String(body?.slug ?? "");
  const clientId = String(body?.clientId ?? "");
  const action = body?.action === "release" ? "release" : "add";
  const codes: string[] = Array.isArray(body?.codes)
    ? [...new Set<string>(body.codes.map(String))].slice(0, 20)
    : [];
  if (!slug || clientId.length < 8) return Response.json({ error: "Bad request" }, { status: 400 });
  const data = await getEventBySlug(slug);
  if (!data) return Response.json({ error: "Event not found" }, { status: 404 });
  const { event } = data;

  if (action === "release") {
    await db
      .update(eventSeats)
      .set({ status: "available", holdToken: null, holdExpiresAt: null })
      .where(
        and(
          eq(eventSeats.eventId, event.id),
          eq(eventSeats.holdToken, clientId),
          eq(eventSeats.status, "held"),
          codes.length ? inArray(eventSeats.seatCode, codes) : undefined,
        ),
      );
    return Response.json({ ok: true, ...(await getHeldSeats(event.id, clientId)) });
  }

  const { byCode } = buildArena();
  if (!codes.length || codes.some((c) => !byCode.has(c))) {
    return Response.json({ error: "Invalid seats" }, { status: 400 });
  }

  try {
    await db.transaction(async (tx) => {
      const mine = await tx.execute(sql`
        select seat_code from event_seats
        where event_id = ${event.id} and hold_token = ${clientId} and status = 'held' and hold_expires_at > now()`);
      const already = new Set((mine.rows as { seat_code: string }[]).map((r) => r.seat_code));
      const fresh = codes.filter((c) => !already.has(c));
      if (already.size + fresh.length > event.maxSeats) {
        throw new Error(`MAX:You can book up to ${event.maxSeats} seats per order.`);
      }
      if (fresh.length) {
        // Atomic compare-and-set: only available (or expired-hold) seats can be taken.
        const updated = await tx
          .update(eventSeats)
          .set({
            status: "held",
            holdToken: clientId,
            holdExpiresAt: sql`now() + (${HOLD_MINUTES} * interval '1 minute')`,
          })
          .where(
            and(
              eq(eventSeats.eventId, event.id),
              inArray(eventSeats.seatCode, fresh),
              or(
                eq(eventSeats.status, "available"),
                and(eq(eventSeats.status, "held"), lt(eventSeats.holdExpiresAt, sql`now()`)),
              ),
            ),
          )
          .returning({ code: eventSeats.seatCode });
        if (updated.length !== fresh.length) throw new Conflict("SEAT");
      }
      // refresh the clock on all of this client's holds
      await tx.execute(sql`
        update event_seats set hold_expires_at = now() + (${HOLD_MINUTES} * interval '1 minute')
        where event_id = ${event.id} and hold_token = ${clientId} and status = 'held'`);
    });
  } catch (e) {
    if (e instanceof Conflict) {
      return Response.json(
        { ok: false, error: "Sorry, that seat was just taken by someone else.", ...(await getHeldSeats(event.id, clientId)) },
        { status: 409 },
      );
    }
    if (e instanceof Error && e.message.startsWith("MAX:")) {
      return Response.json({ ok: false, error: e.message.slice(4) }, { status: 400 });
    }
    throw e;
  }
  return Response.json({ ok: true, ...(await getHeldSeats(event.id, clientId)) });
}
