import { NextResponse } from "next/server";
import { getOrkesioEnv, getOrkesioWebhookSecret } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { parseWebhookBody, verifyWebhookSignature } from "@/server/integrations/orkesio/webhook";
import { applyConnectionEvent } from "@/server/integrations/orkesio/state";

/**
 * Endpoint público chamado pela Orkesio (evento `inbox.status`). A origem é validada SÓ pela assinatura HMAC
 * (a documentação não informa IPs). Sem cookie/sessão: o middleware deixa passar. Responde rápido (a Orkesio espera
 * até 30 s e não reenvia após timeout/500/504) e sempre 2xx para evento válido, inclusive duplicado ou antigo.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

const MAX_BODY = 256 * 1024;
const noStore = { "Cache-Control": "no-store" };
const reject = () => NextResponse.json({ ok: false }, { status: 401, headers: noStore });

export async function POST(req: Request) {
  const secret = getOrkesioWebhookSecret();
  const env = getOrkesioEnv();
  if (!secret || !env) return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503, headers: noStore });

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY) return NextResponse.json({ ok: false }, { status: 413, headers: noStore });
  const body = await req.text();
  if (body.length > MAX_BODY) return NextResponse.json({ ok: false }, { status: 413, headers: noStore });

  const check = verifyWebhookSignature({
    id: req.headers.get("webhook-id"),
    timestamp: req.headers.get("webhook-timestamp"),
    signature: req.headers.get("webhook-signature"),
    body,
    secret,
  });
  if (check !== "ok") return reject();

  const parsed = parseWebhookBody(body);
  if (parsed.kind === "invalid") return NextResponse.json({ ok: false }, { status: 400, headers: noStore });
  if (parsed.kind === "ignored") return NextResponse.json({ ok: true, ignored: true }, { headers: noStore });
  if (parsed.kind === "unknown_status") {
    // Status novo/não documentado: preserva o último estado válido. Loga só o texto do status (sem QR, código ou telefone).
    console.warn("[whatsapp] inbox.status com status não reconhecido ignorado", { status: parsed.rawStatus });
    return NextResponse.json({ ok: true, ignored: true }, { headers: noStore });
  }
  // Evento de outra inbox (ex.: webhook global do servidor): reconhecido e descartado.
  if (parsed.event.inboxId !== env.inboxId) return NextResponse.json({ ok: true, ignored: true }, { headers: noStore });

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503, headers: noStore });
  const result = await applyConnectionEvent(admin, parsed.event.eventId, parsed.event.createdAt, env.inboxId, parsed.event.snapshot, "webhook");
  // Falha de banco: 503 faz a Orkesio tentar de novo (retries do cadastro), pois nada foi aplicado.
  if (result === "error") return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503, headers: noStore });
  return NextResponse.json({ ok: true, result }, { headers: noStore });
}
