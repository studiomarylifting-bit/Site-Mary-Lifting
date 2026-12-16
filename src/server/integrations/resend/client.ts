import "server-only";
import { getResendEnv } from "@/lib/env";

/**
 * Cliente HTTP da Resend. Documentação: POST https://api.resend.com/emails
 *   Authorization: Bearer <RESEND_API_KEY>; corpo { from, to[], subject, html, text, reply_to };
 *   cabeçalho opcional `Idempotency-Key` (a Resend descarta repetições com a mesma chave).
 * Segurança: nunca loga destinatário, assunto, corpo nem a chave. Falha de e-mail NUNCA derruba o fluxo principal.
 */
export type EmailResult =
  | { ok: true; id?: string }
  | { ok: false; reason: "not_configured" | "no_recipient" | "timeout" | "network" | "http_error"; status?: number };

export interface EmailMessage {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  /** Evita envio em duplicidade em reenvios (ex.: `privacy-receipt:<id>`). Até 256 caracteres. */
  idempotencyKey?: string;
}

const ENDPOINT = "https://api.resend.com/emails";
const TIMEOUT_MS = 8000;
const MAX_ATTEMPTS = 2;
const BACKOFF_MS = 600;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function isRetryableEmail(r: EmailResult): boolean {
  if (r.ok) return false;
  if (r.reason === "timeout" || r.reason === "network") return true;
  return r.reason === "http_error" && (r.status === 429 || (r.status ?? 0) >= 500);
}

async function attempt(apiKey: string, payload: Record<string, unknown>, idempotencyKey?: string): Promise<EmailResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, reason: "http_error", status: res.status };
    const body = (await res.json().catch(() => null)) as { id?: string } | null;
    return { ok: true, id: body?.id };
  } catch (e) {
    return { ok: false, reason: e instanceof Error && e.name === "AbortError" ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendEmail(msg: EmailMessage): Promise<EmailResult> {
  const env = getResendEnv();
  if (!env) return { ok: false, reason: "not_configured" };
  const to = (Array.isArray(msg.to) ? msg.to : [msg.to]).filter(Boolean);
  if (to.length === 0) return { ok: false, reason: "no_recipient" };

  const payload = {
    from: env.from,
    to,
    subject: msg.subject,
    html: msg.html,
    text: msg.text,
    ...(env.replyTo ? { reply_to: env.replyTo } : {}),
  };
  let result: EmailResult = { ok: false, reason: "network" };
  for (let i = 1; i <= MAX_ATTEMPTS; i++) {
    result = await attempt(env.apiKey, payload, msg.idempotencyKey);
    if (!isRetryableEmail(result)) break;
    if (i < MAX_ATTEMPTS) await sleep(BACKOFF_MS * i);
  }
  return result;
}

/** Avisos internos ao Studio (EMAIL_STUDIO_TO). Sem destinatário configurado = não envia. */
export async function sendEmailToStudio(msg: Omit<EmailMessage, "to">): Promise<EmailResult> {
  const env = getResendEnv();
  if (!env) return { ok: false, reason: "not_configured" };
  if (env.studioTo.length === 0) return { ok: false, reason: "no_recipient" };
  return sendEmail({ ...msg, to: env.studioTo });
}
