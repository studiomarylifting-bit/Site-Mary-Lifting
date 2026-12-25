import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { BookingInput } from "@/lib/validation/schemas";
import { CONSENT_TEXT_VERSION } from "@/features/privacy/consents";
import { sendEmail } from "@/server/integrations/resend/client";
import { buildBookingReceiptEmail } from "@/server/integrations/resend/templates";
import { isWithinHorizon, periodOfTime, studioNow, trimTime } from "@/lib/booking/slots";
import { notifyStudio } from "./notifications";

export type CreateBookingResult =
  | { ok: true; protocol: string }
  | { ok: false; reason: "unavailable" | "db_error" | "bad_procedure" | "bad_slot" | "slot_taken" };

/**
 * Registra o pedido de agendamento (service_role, depois de validação + rate limit + anti-spam),
 * avisa o Studio por e-mail (sem WhatsApp) e manda à cliente um recibo só com o protocolo.
 * Falha de e-mail nunca derruba o pedido já salvo.
 */
export async function createBookingRequest(input: BookingInput, userId: string | null): Promise<CreateBookingResult> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { ok: false, reason: "unavailable" };

  // O procedimento precisa existir e estar ativo (evita gravar slug inventado).
  if (input.procedureSlug) {
    const { data: svc } = await admin.from("services").select("slug").eq("slug", input.procedureSlug).eq("active", true).maybeSingle();
    if (!svc) return { ok: false, reason: "bad_procedure" };
  }

  // Horário escolhido: precisa existir, estar na janela de 30 dias e no futuro. Data, hora e período vêm dele.
  let when: { slotId: string; date: string; time: string } | null = null;
  if (input.slotId) {
    const { data: slot } = await admin.from("booking_slots").select("id, slot_date, slot_time").eq("id", input.slotId).maybeSingle();
    const time = slot ? trimTime(slot.slot_time) : "";
    if (!slot || !isWithinHorizon(slot.slot_date, time, studioNow())) return { ok: false, reason: "bad_slot" };
    when = { slotId: slot.id, date: slot.slot_date, time };
  }

  const { data, error } = await admin
    .from("booking_requests")
    .insert({
      user_id: userId,
      name: input.name,
      email: input.email,
      phone: input.phone,
      procedure_slug: input.procedureSlug,
      slot_id: when?.slotId ?? null,
      preferred_date: when?.date ?? null,
      preferred_time: when?.time ?? null,
      period: when ? periodOfTime(when.time) : null,
      notes: input.notes,
      contact_consent: true,
      consent_text_version: CONSENT_TEXT_VERSION,
    })
    .select("id, protocol")
    .single();
  // Índice único parcial: outro pedido ativo já tem este horário (reserva simultânea).
  if (error?.code === "23505") return { ok: false, reason: "slot_taken" };
  if (error || !data) return { ok: false, reason: "db_error" };

  await notifyStudio({ kind: "booking_new", refTable: "booking_requests", refId: data.id, context: { protocol: data.protocol } });
  await sendEmail({ to: input.email, ...buildBookingReceiptEmail(data.protocol), idempotencyKey: `booking-receipt:${data.id}` }).catch(() => undefined);
  return { ok: true, protocol: data.protocol };
}
