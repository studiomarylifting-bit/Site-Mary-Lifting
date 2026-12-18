import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * IP do cliente a partir de UM cabeçalho escolhido por ambiente (RATE_LIMIT_IP_HEADER).
 * Cabeçalhos de IP só são confiáveis se o seu provedor/proxy os sobrescreve:
 *  - Vercel:      x-forwarded-for (a plataforma o sobrescreve; o 1º valor é o cliente)
 *  - Cloudflare:  cf-connecting-ip
 *  - sem proxy:   NÃO confie em nenhum (qualquer cliente forja); o limite vira "unknown" compartilhado.
 * Padrão: x-forwarded-for.
 */
export function pickClientIp(headers: Headers, headerName = "x-forwarded-for"): string {
  const raw = headers.get(headerName.toLowerCase())?.trim();
  const first = raw?.split(",")[0]?.trim();
  // Aceita só algo com cara de IP (v4/v6): evita lixo/injeção virar chave.
  return first && /^[0-9a-fA-F:.]{3,45}$/.test(first) ? first : "unknown";
}

export function getClientIp(headers: Headers): string {
  return pickClientIp(headers, process.env.RATE_LIMIT_IP_HEADER?.trim() || "x-forwarded-for");
}

/** IP nunca é armazenado em claro: apenas hash salgado. */
export function hashIdentifier(value: string): string {
  const salt = process.env.RATE_LIMIT_SALT ?? "";
  return createHash("sha256").update(`${salt}:${value}`).digest("hex").slice(0, 32);
}

export interface RateLimitRule {
  /** Nome do escopo, ex.: "sac" */
  scope: string;
  windowSeconds: number;
  max: number;
}

export const RULES = {
  sac: { scope: "sac", windowSeconds: 3600, max: 5 },
  booking: { scope: "booking", windowSeconds: 3600, max: 5 },
  feedback: { scope: "feedback", windowSeconds: 3600, max: 3 },
  privacy: { scope: "privacy", windowSeconds: 3600, max: 3 },
  intake: { scope: "intake", windowSeconds: 600, max: 10 },
  // Botões de teste/reenvio do painel (por admin): evitam disparar o WhatsApp do Studio em loop.
  adminIntegration: { scope: "admin-integration", windowSeconds: 600, max: 6 },
  // WhatsApp (Orkesio): conectar/reconectar/desconectar e a verificação manual. A Orkesio tem limites próprios
  // (reset: 1 a cada 15 s) e conexões repetidas aumentam o risco de bloqueio do número.
  whatsappConnect: { scope: "whatsapp-connect", windowSeconds: 600, max: 8 },
  whatsappStatus: { scope: "whatsapp-status", windowSeconds: 300, max: 10 },
} satisfies Record<string, RateLimitRule>;

export type RateLimitStatus = "ok" | "limited" | "unavailable";

/**
 * FAIL-CLOSED: se o backend de limites falhar, bloqueia (preferimos negar um formulário a abrir a porta
 * para abuso). Mas distingue os dois casos, para a tela não dizer "muitas tentativas" quando na verdade
 * falta SUPABASE_SERVICE_ROLE_KEY ou a função rate_limit_hit (migrations) no banco:
 *  - "limited":     o visitante passou do limite;
 *  - "unavailable": o mecanismo de limite não respondeu (configuração/banco), registrado no log do servidor.
 */
export async function rateLimitStatus(
  headers: Headers,
  rule: RateLimitRule,
  extraKey?: string,
): Promise<RateLimitStatus> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    console.error("[rate-limit] indisponível: SUPABASE_SERVICE_ROLE_KEY/URL ausentes no ambiente");
    return "unavailable";
  }
  const id = hashIdentifier(extraKey ?? getClientIp(headers));
  const { data, error } = await admin.rpc("rate_limit_hit", {
    p_key: `${rule.scope}:${id}`,
    p_window_seconds: rule.windowSeconds,
    p_max: rule.max,
  });
  if (error) {
    console.error(`[rate-limit] rpc rate_limit_hit falhou: code=${error.code ?? "?"} msg=${error.message} (migrations aplicadas?)`);
    return "unavailable";
  }
  // Poda ocasional (~1%) das janelas antigas, sem esperar nem falhar a requisição.
  if (Math.random() < 0.01) void admin.rpc("purge_rate_limits").then(() => undefined, () => undefined);
  return data === true ? "ok" : "limited";
}

/** true = permitido (fail-closed). */
export async function allowRequest(headers: Headers, rule: RateLimitRule, extraKey?: string): Promise<boolean> {
  return (await rateLimitStatus(headers, rule, extraKey)) === "ok";
}
