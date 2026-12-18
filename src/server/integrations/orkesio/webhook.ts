import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { normalizeInbox, type InboxSnapshot } from "./inbox";

/**
 * Webhook da Orkesio (padrão Standard Webhooks), conforme https://docs.orkesio.com/docs/eventos :
 *  - cabeçalhos Webhook-Id, Webhook-Timestamp (segundos Unix) e Webhook-Signature ("v1,<base64>");
 *  - chave = segredo sem o prefixo "whsec_", decodificado de base64;
 *  - conteúdo assinado = `<Webhook-Id>.<Webhook-Timestamp>.<corpo bruto>`; HMAC-SHA256 em base64;
 *  - rejeitar entregas com mais de ~5 minutos.
 * Escolhas NOSSAS (a documentação não define): janela de 5 min também para o futuro, comparação em tempo
 * constante e aceitação de várias assinaturas v1 separadas por espaço (basta uma válida).
 */
export const MAX_AGE_SECONDS = 300;
export const MAX_FUTURE_SECONDS = 300;

export type SignatureCheck = "ok" | "bad_headers" | "stale" | "bad_signature";

export function verifyWebhookSignature(input: {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
  body: string;
  secret: string;
  nowSeconds?: number;
}): SignatureCheck {
  const { id, timestamp, signature, body, secret } = input;
  if (!id || !timestamp || !signature || id.length > 200 || signature.length > 1000) return "bad_headers";
  if (!/^\d{1,12}$/.test(timestamp)) return "bad_headers";

  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ts = Number(timestamp);
  if (now - ts > MAX_AGE_SECONDS || ts - now > MAX_FUTURE_SECONDS) return "stale";

  const keyB64 = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const key = Buffer.from(keyB64, "base64");
  if (key.length === 0) return "bad_signature";
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();

  for (const part of signature.split(" ")) {
    const [version, value] = part.split(",", 2);
    if (version !== "v1" || !value) continue;
    const got = Buffer.from(value, "base64");
    if (got.length === expected.length && timingSafeEqual(got, expected)) return "ok";
  }
  return "bad_signature";
}

const envelope = z.object({
  id: z.string().regex(/^evt_[A-Za-z0-9]{10,64}$/),
  type: z.string().max(80),
  created_at: z.string().max(40).refine((v) => !Number.isNaN(Date.parse(v)), "data inválida"),
  inbox: z.object({ id: z.string().max(64), name: z.string().max(120).nullish(), phone: z.string().max(32).nullish() }),
  data: z.record(z.string(), z.unknown()).default({}),
});

export interface InboxStatusEvent {
  /** Também enviado em Webhook-Id; usado para deduplicar. */
  eventId: string;
  createdAt: string;
  inboxId: string;
  snapshot: InboxSnapshot;
}

export type ParsedEvent =
  | { kind: "inbox_status"; event: InboxStatusEvent }
  | { kind: "ignored" }
  /** inbox.status com status fora da lista conhecida. `rawStatus` é só o texto (sanitizado) para diagnóstico; nada é gravado. */
  | { kind: "unknown_status"; rawStatus: string | null }
  | { kind: "invalid" };

export function parseWebhookBody(body: string): ParsedEvent {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return { kind: "invalid" };
  }
  const r = envelope.safeParse(json);
  if (!r.success) return { kind: "invalid" };
  if (r.data.type !== "inbox.status") return { kind: "ignored" };

  // Telefone e nome vêm no envelope (`inbox`); o `data` traz status, QR/código e motivo.
  const snapshot = normalizeInbox({ ...r.data.data, phone: r.data.inbox.phone ?? r.data.data.phone, name: r.data.inbox.name }, r.data.inbox.name ?? null);
  if (snapshot.status === "unknown") {
    const raw = r.data.data.status;
    return { kind: "unknown_status", rawStatus: typeof raw === "string" && /^[\w.-]{1,40}$/.test(raw) ? raw : null };
  }
  return { kind: "inbox_status", event: { eventId: r.data.id, createdAt: new Date(r.data.created_at).toISOString(), inboxId: r.data.inbox.id, snapshot } };
}
