"use client";

import { useParams } from "next/navigation";
import BookingExperience from "@/components/booking/BookingExperience";

export default function EventBookingPage() {
  const { slug } = useParams<{ slug: string }>();
  return <BookingExperience slug={slug} />;
}
