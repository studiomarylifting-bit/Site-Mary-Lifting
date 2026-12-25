import Link from "next/link";
import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatBrazilPhone } from "@/lib/format";
import { BookingAdminPanel } from "@/features/booking/BookingAdminPanel";
import { BookingStatusBadge } from "@/features/booking/BookingStatusBadge";
import { getT } from "@/i18n/server";
import { formatDate, formatYmd } from "@/i18n/format";

export default async function AdminBooking({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, tr] = await Promise.all([params, getT()]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createSupabaseServerClient();
  if (!supabase) notFound();

  const { data: b } = await supabase.from("booking_requests").select("*, services(name)").eq("id", id).maybeSingle();
  if (!b) notFound();
  const svc = (b.services as { name?: string } | null)?.name;
  const label = "text-xs uppercase tracking-[0.15em] text-rose-deep";

  return (
    <div className="space-y-8">
      <Link href="/admin/agendamentos" className="text-sm underline underline-offset-4">{tr("admin.bookings.back")}</Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-rose-deep">{b.protocol}</p>
          <h1 className="mt-2 text-4xl md:text-5xl">{svc ?? tr("admin.bookings.noProcedure")}</h1>
        </div>
        <BookingStatusBadge status={b.status} />
      </header>
      <dl className="grid gap-4 text-sm sm:grid-cols-3">
        <div><dt className={label}>{tr("admin.bookings.name")}</dt><dd>{b.name}</dd></div>
        <div><dt className={label}>{tr("admin.bookings.email")}</dt><dd className="break-all">{b.email}</dd></div>
        <div><dt className={label}>{tr("admin.bookings.phone")}</dt><dd>{formatBrazilPhone(b.phone)}</dd></div>
        <div><dt className={label}>{tr("admin.bookings.date")}</dt><dd>{b.preferred_date ? `${formatYmd(b.preferred_date, tr.locale)}${b.preferred_time ? ` · ${String(b.preferred_time).slice(0, 5)}` : ""}` : tr("admin.bookings.noDate")}</dd></div>
        <div><dt className={label}>{tr("admin.bookings.period")}</dt><dd>{b.period ? tr(`admin.bookings.periods.${b.period}`) : tr("admin.bookings.noPeriod")}</dd></div>
        <div><dt className={label}>{tr("admin.bookings.received")}</dt><dd>{formatDate(b.created_at, tr.locale, true)}</dd></div>
      </dl>
      <section className="rounded-card bg-ivory p-6 shadow-soft">
        <p className={label}>{tr("admin.bookings.notes")}</p>
        <p className="mt-3 whitespace-pre-wrap text-cocoa">{b.notes ?? tr("admin.bookings.noNotes")}</p>
      </section>
      <p className="text-sm text-cocoa/85">{tr("admin.bookings.preference")}</p>
      <BookingAdminPanel id={b.id} status={b.status} />
    </div>
  );
}
