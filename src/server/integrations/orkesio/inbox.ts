import "server-only";
import { orkesioRequest, type OrkesioResult } from "./client";

/**
 * Operações da inbox. Rotas confirmadas na documentação oficial:
 *   GET  /inbox/status            -> objeto Inbox
 *   POST /inbox/connect           -> sem corpo = QR; { phone } = código de pareamento (history_days 0..365, 0 = máximo)
 *   POST /inbox/reset             -> 202 { status: started | in_progress | cooldown }, reconecta a sessão já pareada
 *   POST /inbox/disconnect        -> logout real (o aparelho sai de "Aparelhos conectados")
 */
export const INBOX_STATUSES = ["disconnected", "connecting", "connected", "hibernated"] as const;
export type InboxStatus = (typeof INBOX_STATUSES)[number] | "unknown";

export interface InboxSnapshot {
  status: InboxStatus;
  reason: string | null;
  phone: string | null;
  name: string | null;
  /** PNG em data URI (credencial temporária). Só presente enquanto `connecting`. */
  qrCode: string | null;
  /** Código de pareamento (credencial temporária). Só presente enquanto `connecting`. */
  pairCode: string | null;
  bannedUntil: string | null;
}

const QR_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
const QR_MAX = 300_000;
const PAIR_RE = /^[A-Za-z0-9-]{4,24}$/;

const str = (v: unknown, max = 200): string | null => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

/** Valida e normaliza qualquer objeto no formato Inbox (resposta HTTP ou `data` do evento inbox.status). */
export function normalizeInbox(raw: unknown, fallbackName?: string | null): InboxSnapshot {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const status: InboxStatus = (INBOX_STATUSES as readonly string[]).includes(o.status as string) ? (o.status as InboxStatus) : "unknown";
  const qr = typeof o.qr_code === "string" && o.qr_code.length <= QR_MAX && QR_RE.test(o.qr_code) ? o.qr_code : null;
  const pair = typeof o.pair_code === "string" && PAIR_RE.test(o.pair_code) ? o.pair_code : null;
  const phone = typeof o.phone === "string" && /^\d{8,15}$/.test(o.phone) ? o.phone : null;
  const banned = str(o.banned_until, 40);
  const connecting = status === "connecting";
  return {
    status,
    reason: str(o.reason, 40),
    phone,
    name: str(o.name, 120) ?? fallbackName ?? null,
    // Credenciais de pareamento só valem enquanto conectando; em qualquer outro estado são descartadas.
    qrCode: connecting ? qr : null,
    pairCode: connecting ? pair : null,
    bannedUntil: banned && !Number.isNaN(Date.parse(banned)) ? banned : null,
  };
}

/** Telefone para pareamento: só dígitos, com código do país (8 a 15). Aceita máscara; sem número fixo nem DDI obrigatório. */
export function cleanPhone(input: string): string | null {
  const digits = input.replace(/[\s().+-]/g, "");
  return /^\d{8,15}$/.test(digits) ? digits : null;
}

export type InboxCall = OrkesioResult<InboxSnapshot>;

async function snap(p: Promise<OrkesioResult>): Promise<InboxCall> {
  const r = await p;
  return r.ok ? { ok: true, status: r.status, data: normalizeInbox(r.data) } : r;
}

export const getInboxStatus = () => snap(orkesioRequest("GET", "/inbox/status"));
export const connectWithQr = () => snap(orkesioRequest("POST", "/inbox/connect", { history_days: 1 }));
export const connectWithPhone = (phone: string) => snap(orkesioRequest("POST", "/inbox/connect", { phone, history_days: 1 }));
export const disconnectInbox = () => snap(orkesioRequest("POST", "/inbox/disconnect"));

export type ResetOutcome = "started" | "in_progress" | "cooldown";
export async function resetInbox(): Promise<OrkesioResult<{ outcome: ResetOutcome; retryAfter?: number }>> {
  const r = await orkesioRequest<{ status?: string; retry_after_seconds?: number }>("POST", "/inbox/reset");
  if (!r.ok) return r;
  const s = r.data.status;
  const outcome: ResetOutcome = s === "in_progress" || s === "cooldown" ? s : "started";
  return { ok: true, status: r.status, data: { outcome, retryAfter: r.data.retry_after_seconds } };
}
