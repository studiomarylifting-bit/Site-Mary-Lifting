/** Estado que a tela recebe. Contém credenciais temporárias de pareamento (QR/código): só para administradores. */
export interface WhatsappState {
  status: "unknown" | "disconnected" | "connecting" | "connected" | "hibernated";
  reason: string | null;
  phone: string | null;
  inboxName: string | null;
  qrCode: string | null;
  pairCode: string | null;
  bannedUntil: string | null;
  /** Quando o estado foi gravado pela última vez (webhook, ação ou verificação manual). */
  updatedAt: string | null;
}

export const EMPTY_STATE: WhatsappState = {
  status: "unknown",
  reason: null,
  phone: null,
  inboxName: null,
  qrCode: null,
  pairCode: null,
  bannedUntil: null,
  updatedAt: null,
};

export type WhatsappErrorCode =
  | "forbidden" | "rateLimited" | "notConfigured" | "invalidPhone" | "alreadyActive" | "notPaired" | "planLimit"
  | "cooldown" | "upstreamAuth" | "upstreamForbidden" | "conflict" | "upstreamRate" | "timeout" | "network"
  | "upstream" | "unsupported" | "unavailable" | "confirmRequired" | "hibernated";

export interface WhatsappActionResult {
  ok?: boolean;
  code?: WhatsappErrorCode;
  /** Segundos sugeridos de espera (cooldown / Retry-After). */
  retryAfter?: number;
  state?: WhatsappState;
}

/** Linha da tabela (colunas em snake_case) -> estado da tela. */
export function rowToState(row: Record<string, unknown> | null | undefined): WhatsappState {
  if (!row) return EMPTY_STATE;
  const s = row.status;
  return {
    status: s === "disconnected" || s === "connecting" || s === "connected" || s === "hibernated" ? s : "unknown",
    reason: (row.reason as string | null) ?? null,
    phone: (row.phone as string | null) ?? null,
    inboxName: (row.inbox_name as string | null) ?? null,
    qrCode: (row.qr_code as string | null) ?? null,
    pairCode: (row.pair_code as string | null) ?? null,
    bannedUntil: (row.banned_until as string | null) ?? null,
    updatedAt: (row.updated_at as string | null) ?? null,
  };
}

export const STATE_COLUMNS = "status,reason,phone,inbox_name,qr_code,pair_code,banned_until,updated_at";

/** Conexão em andamento considerada "viva" (QR 60 s + rotações até ~2 min 40 s, com folga). */
export const CONNECTING_FRESH_MS = 180_000;

/**
 * O que a tela oferece em cada estado.
 *  - hibernated: a sessão JÁ foi pareada; o caminho é "Reconectar" (manual), nunca um pareamento inicial.
 *  - demais (disconnected, unknown): pareamento por número ou QR.
 */
export type PanelMode = "connected" | "connecting" | "reconnect" | "pair";
export function panelMode(status: WhatsappState["status"]): PanelMode {
  if (status === "connected") return "connected";
  if (status === "connecting") return "connecting";
  if (status === "hibernated") return "reconnect";
  return "pair";
}

/**
 * Bloqueia iniciar um novo pareamento (QR/código) quando não faz sentido. null = pode seguir.
 * Não consulta a rede e não dispara reset: só decide pelo estado guardado.
 */
export function connectGuard(state: WhatsappState, nowMs: number): "alreadyActive" | "hibernated" | null {
  if (state.status === "connected") return "alreadyActive";
  if (state.status === "hibernated") return "hibernated";
  if (state.status === "connecting") {
    const fresh = state.updatedAt ? nowMs - Date.parse(state.updatedAt) < CONNECTING_FRESH_MS : false;
    return fresh ? "alreadyActive" : null;
  }
  return null;
}
