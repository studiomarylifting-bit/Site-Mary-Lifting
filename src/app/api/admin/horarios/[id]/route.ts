import { createSupabaseServerClient } from "@/lib/supabase/server";
import { assertSameOrigin, jsonError, jsonOk } from "@/server/http";
import { requireAdmin } from "@/server/policies/authz";

const UUID = /^[0-9a-f-]{36}$/i;

/** Remove um horário publicado. Horário com pedido ativo não pode ser removido: cancele o pedido antes. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) return jsonError(403, "forbidden", "Origem inválida.");
  if (!(await requireAdmin())) return jsonError(403, "forbidden", "Acesso negado.");
  const { id } = await params;
  if (!UUID.test(id)) return jsonError(400, "bad_id", "Identificador inválido.");

  const supabase = await createSupabaseServerClient();
  if (!supabase) return jsonError(503, "unavailable", "Serviço indisponível.");
  const { data: active } = await supabase.from("booking_requests").select("id").eq("slot_id", id).neq("status", "cancelled").limit(1);
  if (active?.length) return jsonError(409, "slot_booked", "Este horário já foi reservado. Cancele o pedido para liberá-lo.");
  const { error } = await supabase.from("booking_slots").delete().eq("id", id);
  if (error) return jsonError(500, "delete_failed", "Não foi possível remover o horário.");
  return jsonOk();
}
