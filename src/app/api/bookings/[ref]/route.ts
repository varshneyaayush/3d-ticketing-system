import { getBookingByRef } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const booking = await getBookingByRef(ref.toUpperCase());
  if (!booking) return Response.json({ error: "Booking not found" }, { status: 404 });
  return Response.json({ booking });
}
