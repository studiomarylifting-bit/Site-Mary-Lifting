"use client";

import { useT } from "@/i18n/client";

const known = ["received", "contacted", "confirmed", "cancelled"];

export function BookingStatusBadge({ status }: { status: string }) {
  const t = useT();
  const tone = status === "confirmed" ? "bg-cocoa text-ivory" : status === "cancelled" ? "bg-nude text-cocoa" : "bg-rose/20 text-espresso";
  return <span className={`inline-block rounded-full px-3 py-1 text-xs uppercase tracking-[0.15em] ${tone}`}>{known.includes(status) ? t(`admin.bookings.statuses.${status}`) : status}</span>;
}
