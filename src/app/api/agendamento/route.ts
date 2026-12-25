import { rateLimitStatus, RULES } from "@/lib/security/rate-limit";
import { looksLikeSpam } from "@/lib/security/anti-spam";
import { bookingSchema } from "@/lib/validation/schemas";
import { assertSameOrigin, jsonError, jsonOk, parseJson } from "@/server/http";
import { getSessionUser } from "@/server/policies/authz";
import { createBookingRequest } from "@/server/services/booking";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return jsonError(403, "forbidden", "Origem inválida.");

  const parsed = await parseJson(request, bookingSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;

  // Bots recebem sucesso silencioso: não revela a regra.
  if (looksLikeSpam({ honeypot: input.website, renderedAt: input.renderedAt, text: input.notes ?? "" })) {
    return jsonOk({ protocol: "AGD-PENDENTE" });
  }
  const limit = await rateLimitStatus(request.headers, RULES.booking);
  if (limit === "limited") return jsonError(429, "rate_limited", "Muitas solicitações. Tente novamente mais tarde.");
  if (limit === "unavailable") return jsonError(503, "unavailable", "Serviço indisponível no momento. Tente novamente em instantes.");

  const user = await getSessionUser(); // opcional: associa à cliente logada
  const result = await createBookingRequest(input, user?.id ?? null);
  if (!result.ok) {
    if (result.reason === "slot_taken") return jsonError(409, "slot_taken", "Esse horário acabou de ser reservado. Escolha outro.", { slotId: "Escolha outro horário" });
    if (result.reason === "bad_slot") return jsonError(400, "bad_slot", "Horário indisponível. Escolha outro.", { slotId: "Escolha outro horário" });
    if (result.reason === "bad_procedure") return jsonError(400, "bad_procedure", "Procedimento inválido.", { procedureSlug: "Escolha um procedimento da lista" });
    return jsonError(
      result.reason === "unavailable" ? 503 : 500,
      result.reason,
      "Não foi possível registrar agora. Tente novamente em instantes.",
    );
  }
  return jsonOk({ protocol: result.protocol }, 201);
}
