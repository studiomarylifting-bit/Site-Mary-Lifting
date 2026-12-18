import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isHeartbeatAuthorized, runHeartbeat } from "@/server/maintenance/heartbeat";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const NO_STORE = { "Cache-Control": "no-store" } as const;

/**
 * Keep-alive do Supabase (plano gratuito pausa projetos sem atividade por ~7 dias).
 * Chamado 1x/dia pelo Vercel Cron (vercel.json) com "Authorization: Bearer <segredo>".
 *  - sem segredo válido: 401, sem tocar no banco e sem dizer por quê;
 *  - com segredo: UMA leitura mínima (1 linha de service_categories), nada é criado nem alterado.
 * A resposta pública não traz nada interno do banco; o detalhe do erro vai só para o log do servidor.
 */
export async function GET(request: Request) {
  const at = new Date().toISOString();

  const authorized = isHeartbeatAuthorized(request.headers.get("authorization"), [
    process.env.SUPABASE_KEEPALIVE_SECRET,
    process.env.CRON_SECRET,
  ]);
  if (!authorized) {
    console.warn(JSON.stringify({ event: "supabase_heartbeat", at, ok: false, reason: "unauthorized" }));
    return NextResponse.json({ ok: false, code: "unauthorized" }, { status: 401, headers: { ...NO_STORE, "WWW-Authenticate": "Bearer" } });
  }

  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    console.error(JSON.stringify({ event: "supabase_heartbeat", at, ok: false, reason: "not_configured" }));
    return NextResponse.json({ ok: false, code: "not_configured" }, { status: 503, headers: NO_STORE });
  }

  const result = await runHeartbeat((signal) => supabase.from("service_categories").select("slug").limit(1).abortSignal(signal));

  console[result.ok ? "info" : "error"](
    JSON.stringify({
      event: "supabase_heartbeat",
      at,
      ok: result.ok,
      durationMs: result.durationMs,
      ...(result.ok ? {} : { reason: result.reason, detail: result.detail }),
    }),
  );

  if (result.ok) return NextResponse.json({ ok: true, at, durationMs: result.durationMs }, { headers: NO_STORE });
  return NextResponse.json(
    { ok: false, code: result.reason === "timeout" ? "timeout" : "db_unavailable" },
    { status: result.reason === "timeout" ? 504 : 503, headers: NO_STORE },
  );
}
