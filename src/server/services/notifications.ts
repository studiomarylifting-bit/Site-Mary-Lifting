import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSiteUrl } from "@/lib/env";
import { sendTextToStudio } from "@/server/integrations/uazapi/client";
import { usesEmail, usesWhatsapp } from "./notification-channels";
import { sendEmailToStudio, type EmailResult } from "@/server/integrations/resend/client";
import { buildStudioEmail, type StudioNoticeKind } from "@/server/integrations/resend/templates";
import {
  buildNotificationText,
  type NotificationContext,
  type NotificationKind,
} from "@/server/integrations/uazapi/messages";

export interface NotifyParams {
  kind: NotificationKind;
  refTable: string;
  refId: string;
  context?: Omit<NotificationContext, "adminUrl">;
}

async function emailChannel(kind: NotificationKind, idempotencyKey: string, context: NotifyParams["context"]): Promise<EmailResult | null> {
  if (!usesEmail(kind)) return null;
  const mail = buildStudioEmail(kind as StudioNoticeKind, getSiteUrl(), { protocol: context?.protocol, typeLabel: context?.typeLabel });
  return sendEmailToStudio({ ...mail, idempotencyKey: `studio:${idempotencyKey}` });
}

/**
 * Registra e envia a notificação ao Studio. Garantias:
 *  - Idempotência: chave `${kind}:${refId}` única no banco; um segundo disparo
 *    para o mesmo registro não duplica a mensagem.
 *  - Falha de notificação NUNCA derruba o fluxo principal (registro já salvo).
 *  - Logs sem conteúdo: apenas kind, status e códigos de erro.
 */
export async function notifyStudio(params: NotifyParams): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) return;

  const idempotencyKey = `${params.kind}:${params.refId}`;
  const { data: created, error: insertError } = await admin
    .from("notification_events")
    .insert({
      kind: params.kind,
      ref_table: params.refTable,
      ref_id: params.refId,
      idempotency_key: idempotencyKey,
    })
    .select("id")
    .single();

  // 23505 = unique_violation: já existe evento para este registro.
  if (insertError || !created) return;

  const text = buildNotificationText(params.kind, {
    ...params.context,
    adminUrl: getSiteUrl(),
  });
  // Os dois canais saem em paralelo e um não depende do outro; o evento conta como enviado se QUALQUER um entregou.
  const whatsappOff = !usesWhatsapp(params.kind);
  const [wa, mail] = await Promise.all([
    whatsappOff ? Promise.resolve({ ok: false as const, reason: "not_configured" as const }) : sendTextToStudio(text),
    emailChannel(params.kind, idempotencyKey, params.context),
  ]);

  if (wa.ok || mail?.ok) {
    await admin
      .from("notification_events")
      .update({ status: "sent", attempts: 1, sent_at: new Date().toISOString() })
      .eq("id", created.id);
    return;
  }

  // Nenhum canal entregou. "skipped" só quando nenhum estava configurado (nada a reenviar).
  const mailOff = !mail || mail.reason === "not_configured" || mail.reason === "no_recipient";
  const waOff = wa.reason === "not_configured";
  const skipped = waOff && mailOff;
  const why = !waOff ? wa : mail && !mailOff ? mail : wa;
  const code = why.reason === "http_error" ? `http_${why.status}` : why.reason;
  await admin
    .from("notification_events")
    .update({ status: skipped ? "skipped" : "failed", attempts: skipped ? 0 : 1, error_code: code })
    .eq("id", created.id);
  console.warn("[notify]", { kind: params.kind, status: skipped ? "skipped" : "failed", reason: code });
}
