"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSiteUrl } from "@/lib/env";
import { RULES, allowRequest } from "@/lib/security/rate-limit";
import { sendTextToStudio } from "@/server/integrations/uazapi/client";
import { buildNotificationText, type NotificationKind } from "@/server/integrations/uazapi/messages";
import { sendEmailToStudio } from "@/server/integrations/resend/client";
import { buildTestEmail } from "@/server/integrations/resend/templates";
import { requireAdmin } from "@/server/policies/authz";

/** Estado devolvido à tela (códigos traduzidos lá). Nunca contém token, número ou texto de mensagem. */
export interface IntegrationState {
  ok?: boolean;
  code?: "forbidden" | "rateLimited" | "notConfigured" | "timeout" | "network" | "httpError" | "unavailable" | "emailNotConfigured" | "emailNoRecipient" | "emailFailed";
  status?: number;
  sent?: number;
  failed?: number;
}

type Sent = Awaited<ReturnType<typeof sendTextToStudio>>;
const fail = (r: Extract<Sent, { ok: false }>): IntegrationState =>
  r.reason === "not_configured" ? { code: "notConfigured" }
  : r.reason === "timeout" ? { code: "timeout" }
  : r.reason === "network" ? { code: "network" }
  : { code: "httpError", status: r.status };

async function guard(): Promise<{ id: string } | IntegrationState> {
  const admin = await requireAdmin();
  if (!admin) return { code: "forbidden" };
  if (!(await allowRequest(await headers(), RULES.adminIntegration, `admin:${admin.id}`))) return { code: "rateLimited" };
  return { id: admin.id };
}

/** Mensagem de teste fixa (sem dados de cliente) ao número do Studio. Só admin, com limite de uso. */
export async function sendUazapiTestAction(): Promise<IntegrationState> {
  const g = await guard();
  if (!("id" in g)) return g;
  const r = await sendTextToStudio("Mary Lifting · Teste de integração. Se você recebeu esta mensagem, a Uazapi está funcionando.");
  return r.ok ? { ok: true, status: r.status } : fail(r);
}

/** E-mail de teste fixo (sem dados de cliente) para EMAIL_STUDIO_TO. Só admin, com limite de uso. */
export async function sendEmailTestAction(): Promise<IntegrationState> {
  const g = await guard();
  if (!("id" in g)) return g;
  const r = await sendEmailToStudio(buildTestEmail());
  if (r.ok) return { ok: true };
  if (r.reason === "not_configured") return { code: "emailNotConfigured" };
  if (r.reason === "no_recipient") return { code: "emailNoRecipient" };
  return { code: "emailFailed", status: r.status };
}

/** Reenvia (no máximo 10) avisos que falharam, com a mensagem genérica (o contexto não é guardado). */
export async function retryFailedNotificationsAction(): Promise<IntegrationState> {
  const g = await guard();
  if (!("id" in g)) return g;
  const db = createSupabaseAdminClient();
  if (!db) return { code: "unavailable" };

  const { data, error } = await db
    .from("notification_events")
    .select("id, kind, attempts")
    .eq("status", "failed")
    .not("kind", "in", "(sac_new,booking_new)") // SAC e agendamento avisam só por e-mail: nunca reenviar pelo WhatsApp
    .lt("attempts", 5)
    .order("created_at", { ascending: true })
    .limit(10);
  if (error) return { code: "unavailable" };

  let sent = 0;
  let failed = 0;
  for (const ev of data ?? []) {
    const r = await sendTextToStudio(buildNotificationText(ev.kind as NotificationKind, { adminUrl: getSiteUrl() }));
    if (r.ok) {
      sent++;
      await db.from("notification_events").update({ status: "sent", attempts: ev.attempts + 1, sent_at: new Date().toISOString(), error_code: null }).eq("id", ev.id);
    } else {
      failed++;
      await db.from("notification_events").update({ attempts: ev.attempts + 1, error_code: r.reason === "http_error" ? `http_${r.status}` : r.reason }).eq("id", ev.id);
      if (r.reason === "not_configured") break;
    }
  }
  revalidatePath("/admin/integracoes");
  return { ok: true, sent, failed };
}
