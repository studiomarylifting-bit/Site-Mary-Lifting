import type { Metadata } from "next";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getGoogleEnv, getOrkesioEnv, getOrkesioWebhookSecret, getResendEnv, getSupabaseAdminEnv, getSupabasePublicEnv, getUazapiEnv } from "@/lib/env";
import { requireAdmin } from "@/server/policies/authz";
import { EmailTestButton, RetryButton, UazapiTestButton } from "@/features/integrations/IntegrationButtons";
import { WhatsappPanel } from "@/features/whatsapp/WhatsappPanel";
import { getWhatsappState } from "@/features/whatsapp/queries";
import { ReviewsSourceForm } from "@/features/site-settings/ReviewsSourceForm";
import { getReviewsSource } from "@/features/site-settings/queries";
import { formatDate } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { notFound } from "next/navigation";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Quais variáveis de ambiente de um grupo estão vazias (só os NOMES; valores nunca são lidos para a tela). */
const missing = (keys: string[]) => keys.filter((k) => !process.env[k]?.trim());

export default async function IntegrationsPage() {
  if (!(await requireAdmin())) notFound();
  const t = await getT();
  const groups = [
    { key: "supabase", ok: !!getSupabasePublicEnv(), vars: missing(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]) },
    { key: "serviceRole", ok: !!getSupabaseAdminEnv(), vars: missing(["SUPABASE_SERVICE_ROLE_KEY"]) },
    { key: "uazapi", ok: !!getUazapiEnv(), vars: missing(["UAZAPI_BASE_URL", "UAZAPI_TOKEN", "UAZAPI_STUDIO_PHONE"]) },
    { key: "resend", ok: !!getResendEnv(), vars: missing(["RESEND_API_KEY", "EMAIL_FROM", "EMAIL_STUDIO_TO"]) },
    { key: "google", ok: !!getGoogleEnv(), vars: missing(["GOOGLE_MAPS_API_KEY", "GOOGLE_PLACE_ID"]) },
    { key: "security", ok: (process.env.RATE_LIMIT_SALT?.length ?? 0) >= 32, vars: (process.env.RATE_LIMIT_SALT?.length ?? 0) >= 32 ? [] : ["RATE_LIMIT_SALT"] },
    { key: "legal", ok: missing(["NEXT_PUBLIC_LEGAL_CONTROLLER_NAME", "NEXT_PUBLIC_LEGAL_CONTROLLER_DOCUMENT", "NEXT_PUBLIC_LEGAL_PRIVACY_EMAIL"]).length === 0, vars: missing(["NEXT_PUBLIC_LEGAL_CONTROLLER_NAME", "NEXT_PUBLIC_LEGAL_CONTROLLER_DOCUMENT", "NEXT_PUBLIC_LEGAL_PRIVACY_EMAIL", "NEXT_PUBLIC_LEGAL_DPO_NAME", "NEXT_PUBLIC_LEGAL_RETENTION_INTAKE"]) },
  ];
  const reviewsSource = await getReviewsSource();
  const uazapiOk = groups.find((g) => g.key === "uazapi")!.ok;
  const whatsappConfigured = !!getOrkesioEnv() && !!getOrkesioWebhookSecret();
  const whatsappState = whatsappConfigured ? await getWhatsappState() : null;
  const emailOk = (getResendEnv()?.studioTo.length ?? 0) > 0;

  const supabase = await createSupabaseServerClient();
  const { data: events } = supabase
    ? await supabase.from("notification_events").select("id, kind, status, attempts, error_code, created_at").order("created_at", { ascending: false }).limit(15)
    : { data: null };
  const failedCount = (events ?? []).filter((e) => e.status === "failed").length;

  return (
    <div className="space-y-12">
      <header>
        <h1 className="text-4xl sm:text-5xl">{t("admin.integrations.title")}</h1>
        <p className="mt-3 max-w-2xl text-cocoa">{t("admin.integrations.lead")}</p>
      </header>

      <section aria-labelledby="status" className="space-y-4">
        <h2 id="status" className="text-3xl">{t("admin.integrations.statusTitle")}</h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {groups.map((g) => (
            <li key={g.key} className="rounded-card bg-ivory p-5 shadow-soft">
              <div className="flex items-start justify-between gap-3">
                <p className="font-display text-2xl text-espresso">{t(`admin.integrations.groups.${g.key}`)}</p>
                <span className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs ${g.ok ? "bg-nude text-espresso" : "bg-blush text-rose-deep"}`}>
                  {g.ok ? t("admin.integrations.configured") : t("admin.integrations.pending")}
                </span>
              </div>
              {g.vars.length > 0 && <p className="mt-2 break-words text-sm text-cocoa">{t("admin.integrations.missing")} <code className="text-xs">{g.vars.join(", ")}</code></p>}
            </li>
          ))}
        </ul>
        <p className="text-sm text-taupe">{t("admin.integrations.envNote")}</p>
      </section>

      <section aria-labelledby="reviews-src" className="space-y-4">
        <h2 id="reviews-src" className="text-3xl">{t("reviews.srcTitle")}</h2>
        <ReviewsSourceForm current={reviewsSource} />
      </section>

      <section aria-labelledby="uazapi" className="space-y-4">
        <h2 id="uazapi" className="text-3xl">{t("admin.integrations.uazapiTitle")}</h2>
        <p className="max-w-2xl text-sm text-cocoa">{uazapiOk ? t("admin.integrations.testText") : t("admin.integrations.testDisabled")}</p>
        <div className="flex flex-col items-start gap-6 sm:flex-row">
          <UazapiTestButton disabled={!uazapiOk} />
          <RetryButton disabled={!(uazapiOk && failedCount > 0)} />
        </div>
      </section>

      <section aria-labelledby="whatsapp" className="space-y-4">
        <h2 id="whatsapp" className="text-3xl">{t("admin.whatsapp.title")}</h2>
        <p className="max-w-2xl text-sm text-cocoa">{t("admin.whatsapp.intro")}</p>
        <WhatsappPanel configured={whatsappConfigured} initial={whatsappState ?? { status: "unknown", reason: null, phone: null, inboxName: null, qrCode: null, pairCode: null, bannedUntil: null, updatedAt: null }} />
      </section>

      <section aria-labelledby="email" className="space-y-4">
        <h2 id="email" className="text-3xl">{t("admin.integrations.emailTitle")}</h2>
        <p className="max-w-2xl text-sm text-cocoa">{emailOk ? t("admin.integrations.emailText") : t("admin.integrations.emailDisabled")}</p>
        <EmailTestButton disabled={!emailOk} />
      </section>

      <section aria-labelledby="events" className="space-y-4">
        <h2 id="events" className="text-3xl">{t("admin.integrations.eventsTitle")}</h2>
        {!events?.length ? <p className="text-cocoa">{t("admin.integrations.noEvents")}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-xs uppercase tracking-[0.15em] text-rose-deep">
                <tr><th className="py-2 pr-4">{t("admin.integrations.col.kind")}</th><th className="py-2 pr-4">{t("admin.integrations.col.status")}</th><th className="py-2 pr-4">{t("admin.integrations.col.attempts")}</th><th className="py-2">{t("admin.integrations.col.when")}</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {events.map((e) => (
                  <tr key={e.id}>
                    <td className="py-3 pr-4 text-espresso">{t(`admin.integrations.kinds.${e.kind}`)}</td>
                    <td className="py-3 pr-4">{t(`admin.integrations.statuses.${e.status}`)}{e.error_code ? <span className="ml-1 text-xs text-taupe">({e.error_code})</span> : null}</td>
                    <td className="py-3 pr-4">{e.attempts}</td>
                    <td className="py-3 text-cocoa">{formatDate(e.created_at, t.locale, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
