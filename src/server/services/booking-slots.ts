import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isWithinHorizon, studioNow, trimTime } from "@/lib/booking/slots";

export interface FreeSlot { id: string; date: string; time: string }

/**
 * Horários livres para a cliente: dentro da janela de 30 dias, ainda no futuro e sem pedido ativo.
 * Lê com service_role (a tabela é só da admin) e devolve apenas id/data/hora: nunca quem reservou.
 */
export async function listFreeSlots(): Promise<FreeSlot[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const now = studioNow();
  const { data: slots } = await admin
    .from("booking_slots")
    .select("id, slot_date, slot_time")
    .gte("slot_date", now.date)
    .order("slot_date")
    .order("slot_time")
    .limit(1000);
  const open = (slots ?? []).filter((s) => isWithinHorizon(s.slot_date, trimTime(s.slot_time), now));
  if (!open.length) return [];

  const { data: taken } = await admin
    .from("booking_requests")
    .select("slot_id")
    .in("slot_id", open.map((s) => s.id))
    .neq("status", "cancelled");
  const takenIds = new Set((taken ?? []).map((r) => r.slot_id as string));
  return open.filter((s) => !takenIds.has(s.id)).map((s) => ({ id: s.id, date: s.slot_date, time: trimTime(s.slot_time) }));
}
