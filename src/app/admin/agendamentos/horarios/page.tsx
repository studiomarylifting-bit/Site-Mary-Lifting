import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { BOOKING_HORIZON_DAYS, horizonDates, studioNow, trimTime } from "@/lib/booking/slots";
import { SlotsManager, type AdminSlot } from "@/features/booking/SlotsManager";
import { getT } from "@/i18n/server";

export default async function AdminBookingSlots() {
  const tr = await getT();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const today = studioNow().date;
  const dates = horizonDates(today, BOOKING_HORIZON_DAYS);

  const [{ data: slots }, { data: active }] = await Promise.all([
    supabase.from("booking_slots").select("id, slot_date, slot_time").gte("slot_date", today).lte("slot_date", dates[dates.length - 1]!).order("slot_date").order("slot_time").limit(2000),
    supabase.from("booking_requests").select("slot_id").not("slot_id", "is", null).neq("status", "cancelled"),
  ]);
  const booked = new Set((active ?? []).map((r) => r.slot_id as string));
  const list: AdminSlot[] = (slots ?? []).map((s) => ({ id: s.id, date: s.slot_date, time: trimTime(s.slot_time), booked: booked.has(s.id) }));

  return (
    <div className="space-y-8">
      <Link href="/admin/agendamentos" className="text-sm underline underline-offset-4">{tr("admin.bookings.back")}</Link>
      <header className="space-y-2">
        <h1 className="text-4xl sm:text-5xl">{tr("admin.bookings.slots.title")}</h1>
        <p className="max-w-2xl text-cocoa">{tr("admin.bookings.slots.intro")}</p>
      </header>
      <SlotsManager today={today} dates={dates} slots={list} />
    </div>
  );
}
