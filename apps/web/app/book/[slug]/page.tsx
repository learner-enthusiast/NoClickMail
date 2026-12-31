import type { Metadata } from "next";
import { BookingPage } from "~/components/ui/orion/booking/BookingPage";

export const metadata: Metadata = {
  title: "Book a time — Orion",
  // Only for people who were given the link.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <BookingPage slug={(await params).slug} />;
}
