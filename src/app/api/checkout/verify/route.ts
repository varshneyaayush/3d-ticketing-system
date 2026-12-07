import crypto from "node:crypto";
import { BookingError, confirmPendingBooking, paymentConfig } from "@/lib/server";

export const dynamic = "force-dynamic";

// Verifies the Razorpay signature server-side before confirming anything.
export async function POST(req: Request) {
  try {
    const b = await req.json().catch(() => null);
    const cfg = paymentConfig();
    if (!cfg.razorpay) throw new BookingError("Online payments are not configured.", 503);
    const { ref, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig } = b ?? {};
    if (!ref || !orderId || !paymentId || !sig) throw new BookingError("Bad request", 400);
    const expected = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");
    const ok =
      expected.length === String(sig).length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(sig)));
    if (!ok) throw new BookingError("Payment signature could not be verified.", 400);
    await confirmPendingBooking(String(ref), String(paymentId), String(orderId));
    return Response.json({ ok: true, ref });
  } catch (e) {
    if (e instanceof BookingError) return Response.json({ ok: false, error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ ok: false, error: "Something went wrong." }, { status: 500 });
  }
}
