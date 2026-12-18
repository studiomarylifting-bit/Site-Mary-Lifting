import { createSupabaseServerClient } from "@/lib/supabase/server";
import { bookingStatusSchema } from "@/lib/validation/schemas";
import { assertSameOrigin, jsonError, jsonOk, parseJson } from "@/server/http";
import { requireAdmin } from "@/server/policies/authz";

const UUID = /^[0-9a-f-]{36}$/i;

/** Atualiza o status do pedido de agendamento (RLS: só admin atualiza). */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) return jsonError(403, "forbidden", "Origem inválida.");
  if (!(await requireAdmin())) return jsonError(403, "forbidden", "Acesso negado.");
  const { id } = await params;
  if (!UUID.test(id)) return jsonError(400, "bad_id", "Identificador inválido.");
  const parsed = await parseJson(request, bookingStatusSchema);
  if (!parsed.ok) return parsed.response;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return jsonError(503, "unavailable", "Serviço indisponível.");
  const { error } = await supabase.from("booking_requests").update({ status: parsed.data.status }).eq("id", id);
  if (error) return jsonError(500, "save_failed", "Não foi possível atualizar.");
  return jsonOk();
}
