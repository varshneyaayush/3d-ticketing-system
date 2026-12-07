import { paymentConfig } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const c = paymentConfig();
  return Response.json({ razorpay: c.razorpay, keyId: c.keyId, testMode: c.testMode });
}
