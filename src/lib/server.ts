import { and, eq, sql } from "drizzle-orm";
import crypto from "node:crypto";
import { db } from "@/db";
import {
  bookingSeats,
  bookings,
  eventSeats,
  events,
  payments,
  users,
  venues,
} from "@/db/schema";
import { buildArena, SECTIONS } from "@/lib/arena";
import { computePricing, HOLD_MINUTES, type PricingConfig } from "@/lib/pricing";
import { ensureSeeded } from "@/lib/seed";

export type EventRow = typeof events.$inferSelect;

export async function getEventBySlug(slug: string) {
  await ensureSeeded();
  const [e] = await db.select().from(events).where(eq(events.slug, slug)).limit(1);
  if (!e) return null;
  const [v] = await db.select().from(venues).where(eq(venues.id, e.venueId)).limit(1);
  return { event: e, venue: v };
}

export const pricingCfg = (e: EventRow): PricingConfig => ({
  feeBps: e.feeBps,
  taxBps: e.taxBps,
  bulkMinQty: e.bulkMinQty,
  bulkDiscountBps: e.bulkDiscountBps,
});

export type CartSeat = {
  code: string;
  sectionCode: string;
  sectionName: string;
  category: string;
  row: string;
  number: number;
  price: number;
};

const sectionInfo = (code: string) => SECTIONS.find((s) => s.code === code)!;

export function describeSeat(code: string, price: number): CartSeat | null {
  const { seats, byCode } = buildArena();
  const i = byCode.get(code);
  if (i === undefined) return null;
  const g = seats[i];
  const s = sectionInfo(g.sec);
  return {
    code, sectionCode: g.sec, sectionName: s.name, category: s.category,
    row: g.row, number: g.num, price,
  };
}

/** Active (unexpired) holds owned by this client — DB is the source of truth. */
export async function getHeldSeats(eventId: number, clientId: string) {
  const res = await db.execute(sql`
    select seat_code, price, extract(epoch from (hold_expires_at - now()))::float as secs
    from event_seats
    where event_id = ${eventId} and hold_token = ${clientId}
      and status = 'held' and hold_expires_at > now()
    order by idx`);
  const rows = res.rows as { seat_code: string; price: number; secs: number }[];
  const list = rows
    .map((r) => describeSeat(r.seat_code, r.price))
    .filter((x): x is CartSeat => !!x);
  const secondsLeft = rows.length ? Math.max(0, Math.floor(Math.min(...rows.map((r) => r.secs)))) : 0;
  return { seats: list, secondsLeft };
}

export function paymentConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  const razorpay = !!(keyId && secret);
  return {
    razorpay,
    keyId: razorpay ? keyId! : null,
    // Test checkout is only enabled when no real gateway is configured,
    // unless explicitly allowed.
    testMode: !razorpay || process.env.ENABLE_TEST_CHECKOUT === "true",
  };
}

function newRef() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(10);
  let s = "";
  for (const b of bytes) s += alphabet[b % alphabet.length];
  return `CLD-${s.slice(0, 5)}-${s.slice(5)}`;
}

export class BookingError extends Error {
  status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}

export type Customer = { name: string; email: string; phone: string };

export function validateCustomer(c: Partial<Customer>): Customer {
  const name = (c.name ?? "").trim();
  const email = (c.email ?? "").trim().toLowerCase();
  const phone = (c.phone ?? "").replace(/[\s-]/g, "");
  if (name.length < 2 || name.length > 100) throw new BookingError("Please enter your full name.", 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new BookingError("Please enter a valid email address.", 400);
  if (!/^\+?\d{8,15}$/.test(phone)) throw new BookingError("Please enter a valid phone number.", 400);
  return { name, email, phone };
}

/**
 * Creates a booking from the client's active holds. Prices are re-read from
 * the database — nothing price related is accepted from the client.
 * confirmed=true marks the seats sold atomically (test mode).
 */
export async function createBookingFromHolds(opts: {
  event: EventRow;
  clientId: string;
  customer: Customer;
  provider: "test" | "razorpay";
  confirmed: boolean;
}) {
  const { event, clientId, customer, provider, confirmed } = opts;
  return db.transaction(async (tx) => {
    const res = await tx.execute(sql`
      select seat_code, price from event_seats
      where event_id = ${event.id} and hold_token = ${clientId}
        and status = 'held' and hold_expires_at > now()
      order by idx for update`);
    const held = res.rows as { seat_code: string; price: number }[];
    if (!held.length) throw new BookingError("Your seat hold has expired. Please select your seats again.");
    if (held.length > event.maxSeats) throw new BookingError("Too many seats selected.", 400);

    const pricing = computePricing(held.map((h) => h.price), pricingCfg(event));
    const [user] = await tx
      .insert(users)
      .values(customer)
      .onConflictDoUpdate({ target: users.email, set: { name: customer.name, phone: customer.phone } })
      .returning();

    const ref = newRef();
    const [booking] = await tx
      .insert(bookings)
      .values({
        ref, eventId: event.id, userId: user.id,
        customerName: customer.name, customerEmail: customer.email, customerPhone: customer.phone,
        subtotal: pricing.subtotal, fee: pricing.fee, tax: pricing.tax, discount: pricing.discount,
        total: pricing.total, status: confirmed ? "confirmed" : "pending", clientId,
      })
      .returning();

    const described = held.map((h) => describeSeat(h.seat_code, h.price)!);
    await tx.insert(bookingSeats).values(
      described.map((d) => ({
        bookingId: booking.id, seatCode: d.code, sectionCode: d.sectionCode,
        row: d.row, number: d.number, price: d.price,
      })),
    );

    if (confirmed) {
      await markSold(tx, event.id, booking.id, clientId, held.map((h) => h.seat_code), true);
    } else {
      // keep seats locked a bit longer while the customer pays
      await tx.execute(sql`
        update event_seats set hold_expires_at = now() + interval '15 minutes'
        where event_id = ${event.id} and hold_token = ${clientId} and status = 'held'`);
    }

    const [payment] = await tx
      .insert(payments)
      .values({
        bookingId: booking.id, provider, amount: pricing.total,
        status: confirmed ? "succeeded" : "pending",
        providerPaymentId: confirmed ? `test_${crypto.randomBytes(6).toString("hex")}` : null,
      })
      .returning();

    return { booking, pricing, payment };
  });
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function markSold(
  tx: Tx,
  eventId: number,
  bookingId: number,
  clientId: string,
  codes: string[],
  requireUnexpired: boolean,
) {
  const res = await tx.execute(sql`
    update event_seats
    set status = 'sold', booking_id = ${bookingId}, hold_token = null, hold_expires_at = null
    where event_id = ${eventId} and hold_token = ${clientId} and status = 'held'
      and seat_code = any(${sql.raw("ARRAY[" + codes.map((c) => `'${c.replace(/'/g, "''")}'`).join(",") + "]::text[]")})
      ${requireUnexpired ? sql`and hold_expires_at > now()` : sql``}
    returning seat_code`);
  if (res.rows.length !== codes.length) {
    throw new BookingError("One or more seats are no longer available. Please reselect your seats.");
  }
}

export async function confirmPendingBooking(ref: string, paymentId: string, orderId: string) {
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.ref, ref)).for("update").limit(1);
    if (!b) throw new BookingError("Booking not found.", 404);
    if (b.status === "confirmed") return b;
    const bs = await tx.select().from(bookingSeats).where(eq(bookingSeats.bookingId, b.id));
    await markSold(tx, b.eventId, b.id, b.clientId, bs.map((s) => s.seatCode), false);
    await tx.update(bookings).set({ status: "confirmed" }).where(eq(bookings.id, b.id));
    await tx
      .update(payments)
      .set({ status: "succeeded", providerPaymentId: paymentId })
      .where(and(eq(payments.bookingId, b.id), eq(payments.providerOrderId, orderId)));
    return { ...b, status: "confirmed" };
  });
}

export async function getBookingByRef(ref: string) {
  const [b] = await db.select().from(bookings).where(eq(bookings.ref, ref)).limit(1);
  if (!b || b.status !== "confirmed") return null;
  const [e] = await db.select().from(events).where(eq(events.id, b.eventId)).limit(1);
  const [v] = await db.select().from(venues).where(eq(venues.id, e.venueId)).limit(1);
  const bs = await db.select().from(bookingSeats).where(eq(bookingSeats.bookingId, b.id));
  const [p] = await db.select().from(payments).where(eq(payments.bookingId, b.id)).limit(1);
  return {
    ref: b.ref,
    createdAt: b.createdAt.toISOString(),
    customer: { name: b.customerName, email: b.customerEmail, phone: b.customerPhone },
    event: { name: e.name, artist: e.artist, image: e.image, startsAt: e.startsAt.toISOString() },
    venue: { name: v.name, city: v.city, address: v.address },
    seats: bs.map((s) => {
      const d = describeSeat(s.seatCode, s.price)!;
      return { ...d, sectionName: d.sectionName };
    }),
    pricing: { subtotal: b.subtotal, discount: b.discount, fee: b.fee, tax: b.tax, total: b.total },
    payment: p ? { provider: p.provider, status: p.status, paymentId: p.providerPaymentId } : null,
  };
}
