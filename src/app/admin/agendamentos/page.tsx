import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { bookingStatuses } from "@/lib/validation/schemas";
import { BookingStatusBadge } from "@/features/booking/BookingStatusBadge";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";

export default async function AdminBookings({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const [sp, tr] = await Promise.all([searchParams, getT()]);
  const status = (bookingStatuses as readonly string[]).includes(sp.status ?? "") ? sp.status : undefined;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  let q = supabase.from("booking_requests").select("id, protocol, name, status, preferred_date, period, created_at, services(name)")
    .order("created_at", { ascending: false }).limit(100);
  if (status) q = q.eq("status", status);
  const { data } = await q;

  return (
    <div className="space-y-8">
      <h1 className="text-4xl sm:text-5xl">{tr("admin.bookings.title")}</h1>
      <nav aria-label={tr("admin.bookings.filter")} className="flex flex-wrap gap-2 text-sm">
        <Link href="/admin/agendamentos" className={`px-3 py-1 ${!status ? "bg-espresso text-ivory" : "border border-line"}`}>{tr("admin.bookings.all")}</Link>
        {bookingStatuses.map((s) => (
          <Link key={s} href={`/admin/agendamentos?status=${s}`} className={`px-3 py-1 ${status === s ? "bg-espresso text-ivory" : "border border-line"}`}>{tr(`admin.bookings.statuses.${s}`)}</Link>
        ))}
      </nav>
      {!data?.length ? <p className="text-cocoa">{tr("admin.bookings.none")}</p> : (
        <ul className="divide-y divide-line border-y border-line">
          {data.map((b) => {
            const svc = (b.services as { name?: string } | null)?.name;
            return (
              <li key={b.id}>
                <Link href={`/admin/agendamentos/${b.id}`} className="flex flex-wrap items-center justify-between gap-3 py-4 hover:bg-ivory">
                  <span>
                    <span className="text-xs uppercase tracking-[0.15em] text-rose-deep">{b.protocol} · {formatDate(b.created_at, tr.locale)}</span>
                    <span className="block text-espresso">{svc ?? tr("admin.bookings.noProcedure")}</span>
                    <span className="block text-sm text-cocoa/80">
                      {b.name} · {b.preferred_date ? formatDate(b.preferred_date, tr.locale) : tr("admin.bookings.noDate")}
                      {b.period ? ` · ${tr(`admin.bookings.periods.${b.period}`)}` : ""}
                    </span>
                  </span>
                  <BookingStatusBadge status={b.status} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
