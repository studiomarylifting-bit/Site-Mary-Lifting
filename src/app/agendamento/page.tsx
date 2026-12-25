import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageHero } from "@/components/shared/PageHero";
import { BookingForm } from "@/features/booking/BookingForm";
import { getSessionUser } from "@/server/policies/authz";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatBrazilPhone } from "@/lib/format";
import { getT } from "@/i18n/server";
import { studioNow } from "@/lib/booking/slots";
import { listFreeSlots } from "@/server/services/booking-slots";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("booking.meta.title"), description: t("booking.meta.description"), alternates: { canonical: "/agendamento" } };
}

export default async function BookingPage({ searchParams }: { searchParams: Promise<{ procedimento?: string }> }) {
  const [sp, t, slots] = await Promise.all([searchParams, getT(), listFreeSlots()]);
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();

  const { data: services } = supabase
    ? await supabase.from("services").select("slug, name, category_slug, position").eq("active", true).order("category_slug").order("position")
    : { data: null };
  const allProcedures = (services ?? []).map((s) => ({ slug: s.slug, name: s.name }));
  // Veio da página de um procedimento: o campo mostra só ele (com link para escolher outro).
  const chosen = allProcedures.find((p) => p.slug === sp.procedimento);
  const procedures = chosen ? [chosen] : allProcedures;

  let defaults: { name?: string; email?: string; phone?: string; procedureSlug?: string } = {};
  if (user && supabase) {
    const { data } = await supabase.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle();
    defaults = { name: data?.full_name, phone: data?.phone ? formatBrazilPhone(data.phone) : undefined, email: user.email };
  }
  if (chosen) defaults.procedureSlug = chosen.slug;

  return (
    <>
      <PageHero eyebrow={t("booking.eyebrow")} title={t("booking.title")} lead={t("booking.lead")} />
      <Container className="grid gap-12 py-16 md:py-24 lg:grid-cols-12">
        <div className="lg:col-span-7"><BookingForm defaults={defaults} procedures={procedures} locked={!!chosen} slots={slots} today={studioNow().date} /></div>
        <aside className="space-y-4 text-sm text-cocoa lg:col-span-4 lg:col-start-9">
          <h2 className="text-3xl">{t("booking.how")}</h2>
          <p>{t("booking.howText")}</p>
          <p>{t("booking.healthNote")}</p>
          <p>{t("booking.privacyPre")}<Link className="underline underline-offset-4" href="/privacidade">{t("booking.privacyLink")}</Link>.</p>
        </aside>
      </Container>
    </>
  );
}
