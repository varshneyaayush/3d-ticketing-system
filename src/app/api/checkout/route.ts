import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { payments } from "@/db/schema";
import {
  BookingError,
  createBookingFromHolds,
  getEventBySlug,
  paymentConfig,
  validateCustomer,
} from "@/lib/server";

export const dynamic = "force-dynamic";

// POST { slug, clientId, customer, mode: "test" | "razorpay" }
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const slug = String(body?.slug ?? "");
    const clientId = String(body?.clientId ?? "");
    const mode = body?.mode === "razorpay" ? "razorpay" : "test";
    if (!slug || clientId.length < 8) throw new BookingError("Bad request", 400);
    const customer = validateCustomer(body?.customer ?? {});
    const data = await getEventBySlug(slug);
    if (!data) throw new BookingError("Event not found", 404);
    const cfg = paymentConfig();

    if (mode === "test") {
      if (!cfg.testMode) throw new BookingError("Test checkout is disabled on this deployment.", 403);
      const { booking } = await createBookingFromHolds({
        event: data.event, clientId, customer, provider: "test", confirmed: true,
      });
      return Response.json({ ok: true, ref: booking.ref });
    }

    if (!cfg.razorpay) throw new BookingError("Online payments are not configured.", 503);
    const { booking, pricing, payment } = await createBookingFromHolds({
      event: data.event, clientId, customer, provider: "razorpay", confirmed: false,
    });
    const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
    const r = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: pricing.total * 100,
        currency: "INR",
        receipt: booking.ref,
        notes: { ref: booking.ref, nonce: crypto.randomBytes(4).toString("hex") },
      }),
    });
    if (!r.ok) throw new BookingError("Payment gateway rejected the order.", 502);
    const order = (await r.json()) as { id: string };
    await db.update(payments).set({ providerOrderId: order.id }).where(eq(payments.id, payment.id));
    return Response.json({
      ok: true, ref: booking.ref, orderId: order.id, amount: pricing.total * 100, keyId: cfg.keyId,
    });
  } catch (e) {
    if (e instanceof BookingError) return Response.json({ ok: false, error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ ok: false, error: "Something went wrong." }, { status: 500 });
  }
}
