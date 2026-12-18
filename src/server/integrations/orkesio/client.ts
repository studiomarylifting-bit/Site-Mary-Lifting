import "server-only";
import { getOrkesioEnv } from "@/lib/env";

/**
 * Cliente HTTP da Orkesio (https://docs.orkesio.com), só para a inbox configurada por ambiente.
 * Confirmado na documentação: cabeçalhos `token` (nunca Authorization: Bearer) e `inboxid` em toda chamada de inbox;
 * erros no formato { error, message } com `error` estável. NUNCA há criação de inbox neste cliente.
 *
 * Segurança: não loga corpo, QR, código de pareamento, telefone nem token. Só o `error` estável do erro HTTP.
 * Sem retry automático: `connect` não deve ser repetido durante a conexão (documentação) e reset tem intervalo mínimo.
 */
export type OrkesioResult<T = unknown> =
  | { ok: true; status: number; data: T }
  | { ok: false; reason: "not_configured" | "timeout" | "network" | "http_error"; status?: number; code?: string; retryAfter?: number };

const TIMEOUT_MS = 12000;

export async function orkesioRequest<T = unknown>(
  method: "GET" | "POST",
  path: string,
  body?: Record<string, unknown>,
): Promise<OrkesioResult<T>> {
  const env = getOrkesioEnv();
  if (!env) return { ok: false, reason: "not_configured" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${env.baseUrl}${path}`, {
      method,
      headers: {
        token: env.token,
        inboxid: env.inboxId,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      const retry = Number(res.headers.get("retry-after"));
      return {
        ok: false,
        reason: "http_error",
        status: res.status,
        code: typeof json?.error === "string" ? json.error : undefined,
        retryAfter: Number.isFinite(retry) && retry > 0 ? Math.min(retry, 3600) : undefined,
      };
    }
    return { ok: true, status: res.status, data: (json ?? {}) as T };
  } catch (e) {
    return { ok: false, reason: e instanceof Error && e.name === "AbortError" ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}
