import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MAX_TIMES_PER_REQUEST, isWithinHorizon, isYmd, normalizeTimes, studioNow, addDays, BOOKING_HORIZON_DAYS } from "@/lib/booking/slots";
import { assertSameOrigin, jsonError, jsonOk, parseJson } from "@/server/http";
import { requireAdmin } from "@/server/policies/authz";

const schema = z.object({
  date: z.string().refine(isYmd, "Data inválida"),
  times: z.array(z.string()).min(1, "Informe ao menos um horário").max(MAX_TIMES_PER_REQUEST),
});

/** Publica horários de um dia (hoje até hoje + 30 dias, fuso do Studio). Repetidos são ignorados. */
export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return jsonError(403, "forbidden", "Origem inválida.");
  if (!(await requireAdmin())) return jsonError(403, "forbidden", "Acesso negado.");
  const parsed = await parseJson(request, schema);
  if (!parsed.ok) return parsed.response;

  const times = normalizeTimes(parsed.data.times);
  if (!times.length) return jsonError(400, "bad_times", "Horários inválidos.", { times: "Use o formato HH:MM" });
  const now = studioNow();
  if (parsed.data.date < now.date || parsed.data.date > addDays(now.date, BOOKING_HORIZON_DAYS)) {
    return jsonError(400, "out_of_range", "Escolha uma data de hoje até os próximos 30 dias.", { date: "Fora da janela de 30 dias" });
  }
  // Hoje: só horários que ainda não passaram.
  const future = times.filter((t) => isWithinHorizon(parsed.data.date, t, now));
  if (!future.length) return jsonError(400, "past_times", "Esses horários já passaram.", { times: "Horário já passou" });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return jsonError(503, "unavailable", "Serviço indisponível.");
  const { error } = await supabase
    .from("booking_slots")
    .upsert(future.map((t) => ({ slot_date: parsed.data.date, slot_time: t })), { onConflict: "slot_date,slot_time", ignoreDuplicates: true });
  if (error) return jsonError(500, "save_failed", "Não foi possível salvar os horários.");
  return jsonOk({ added: future.length }, 201);
}
