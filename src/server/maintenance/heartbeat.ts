import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Segredo curto demais é tratado como "não configurado" (a Vercel recomenda 16+ caracteres). */
export const MIN_SECRET_LENGTH = 16;
export const HEARTBEAT_TIMEOUT_MS = 8_000;

/** Extrai o token de "Authorization: Bearer <token>"; null se ausente ou fora do formato. */
export function extractBearer(header: string | null): string | null {
  if (!header) return null;
  const m = /^Bearer\s+(\S+)$/.exec(header.trim());
  return m ? m[1]! : null;
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  // Comprimentos diferentes: compara contra si mesmo para manter tempo parecido e nega.
  if (x.length !== y.length) {
    timingSafeEqual(x, x);
    return false;
  }
  return timingSafeEqual(x, y);
}

/**
 * Autoriza a chamada. Aceita SUPABASE_KEEPALIVE_SECRET (GitHub Actions, chamadas manuais) e CRON_SECRET (a Vercel
 * envia este valor sozinha no cron). Sem nenhum segredo válido configurado, NADA é autorizado (nunca fica aberto).
 */
export function isHeartbeatAuthorized(authorization: string | null, secrets: (string | undefined)[]): boolean {
  const token = extractBearer(authorization);
  const valid = secrets.filter((s): s is string => typeof s === "string" && s.trim().length >= MIN_SECRET_LENGTH).map((s) => s.trim());
  if (!token || valid.length === 0) return false;
  let ok = false;
  for (const s of valid) if (safeEqual(token, s)) ok = true; // não interrompe cedo
  return ok;
}

export type HeartbeatResult =
  | { ok: true; durationMs: number }
  | { ok: false; reason: "timeout" | "db_error"; durationMs: number; detail?: string };

interface QueryOutcome {
  error: { code?: string; message: string } | null;
}

/**
 * Executa UMA consulta de leitura (fornecida pela rota) com tempo limite. Nada é gravado.
 * `detail` é só para o log do servidor (curto, sem segredos); nunca vai para a resposta pública.
 */
export async function runHeartbeat(
  query: (signal: AbortSignal) => PromiseLike<QueryOutcome>,
  timeoutMs: number = HEARTBEAT_TIMEOUT_MS,
): Promise<HeartbeatResult> {
  const started = Date.now();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve("timeout");
    }, timeoutMs);
  });
  try {
    const outcome = await Promise.race([Promise.resolve(query(controller.signal)), timeout]);
    const durationMs = Date.now() - started;
    if (outcome === "timeout") return { ok: false, reason: "timeout", durationMs };
    if (outcome.error) {
      return { ok: false, reason: "db_error", durationMs, detail: `${outcome.error.code ?? "?"}: ${outcome.error.message}`.slice(0, 200) };
    }
    return { ok: true, durationMs };
  } catch (e) {
    return { ok: false, reason: "db_error", durationMs: Date.now() - started, detail: (e instanceof Error ? e.message : "erro").slice(0, 200) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
