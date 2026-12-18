import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { InboxSnapshot } from "./inbox";

export type ApplyResult = "applied" | "duplicate" | "stale" | "ignored" | "error";
/** webhook = evento da Orkesio (relógio dela); local = ação do painel (relógio do site). Ver ordenação na migração. */
export type ApplySource = "webhook" | "local";

/**
 * Aplica um estado na tabela whatsapp_connection pela função atômica whatsapp_apply_event
 * (deduplica pelo id do evento e descarta evento atrasado; ver "ORDENAÇÃO" na migração).
 * Status não reconhecido (`unknown`) NUNCA é gravado: o último estado válido é preservado.
 * Não loga o snapshot (contém QR e código de pareamento).
 */
export async function applyConnectionEvent(
  admin: SupabaseClient,
  eventId: string,
  createdAt: string,
  inboxId: string,
  s: InboxSnapshot,
  source: ApplySource,
): Promise<ApplyResult> {
  if (s.status === "unknown") return "ignored";
  const { data, error } = await admin.rpc("whatsapp_apply_event", {
    p_event_id: eventId,
    p_created_at: createdAt,
    p_inbox_id: inboxId,
    p_inbox_name: s.name,
    p_status: s.status,
    p_reason: s.reason,
    p_phone: s.phone,
    p_qr: s.qrCode,
    p_pair: s.pairCode,
    p_banned: s.bannedUntil,
    p_source: source,
  });
  if (error) {
    console.warn("[whatsapp] apply_event falhou", { code: error.code });
    return "error";
  }
  return data === "duplicate" || data === "stale" || data === "ignored" ? data : "applied";
}
