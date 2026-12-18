import { z } from "zod";

/**
 * Validação de ambiente com degradação segura: cada integração é validada
 * isoladamente e retorna `null` quando não configurada. Assim, páginas que não
 * dependem dela continuam funcionando.
 */

const publicSupabase = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
});

const adminSupabase = publicSupabase.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
});

const isProd = () => process.env.NODE_ENV === "production";

const uazapi = z.object({
  // Em produção o token só trafega por HTTPS (nunca http://).
  UAZAPI_BASE_URL: z
    .string()
    .url()
    .refine((u) => !isProd() || u.startsWith("https://"), "UAZAPI_BASE_URL deve usar https em produção"),
  UAZAPI_TOKEN: z.string().min(8),
  UAZAPI_STUDIO_PHONE: z.string().regex(/^55\d{10,11}$/, "formato 55DDDNUMERO"),
});

// E-mail transacional pela Resend (https://resend.com). Tudo opcional: sem chave, nenhum e-mail sai e o site segue normal.
const emailAddress = z.string().email();
const resend = z.object({
  RESEND_API_KEY: z.string().regex(/^re_[A-Za-z0-9_-]{8,}$/, "chave da Resend começa com re_"),
  // "Studio Mary Lifting <contato@seudominio.com.br>" ou só o endereço. O domínio precisa estar verificado na Resend.
  EMAIL_FROM: z.string().min(5).max(200).refine((v) => emailAddress.safeParse(v.includes("<") ? v.slice(v.indexOf("<") + 1, v.indexOf(">")).trim() : v.trim()).success, "EMAIL_FROM inválido"),
});

// WhatsApp pela Orkesio. Credenciais da INBOX escolhida (nunca o admintoken). Tudo opcional: sem elas o painel mostra "não configurado".
const orkesio = z.object({
  ORKESIO_BASE_URL: z
    .string()
    .url()
    .refine((u) => !isProd() || u.startsWith("https://"), "ORKESIO_BASE_URL deve usar https em produção"),
  ORKESIO_INBOX_ID: z.string().regex(/^[A-Za-z0-9_-]{6,64}$/, "inboxid inválido"),
  ORKESIO_INBOX_TOKEN: z.string().min(8).max(200),
});
const orkesioWebhookSecret = z.string().regex(/^whsec_[A-Za-z0-9+/=_-]{16,}$/, "o segredo começa com whsec_");

export interface SupabasePublicEnv {
  url: string;
  anonKey: string;
}
export interface SupabaseAdminEnv extends SupabasePublicEnv {
  serviceRoleKey: string;
}
export interface UazapiEnv {
  baseUrl: string;
  token: string;
  studioPhone: string;
}
export interface ResendEnv {
  apiKey: string;
  from: string;
  /** Destinatários dos avisos internos (EMAIL_STUDIO_TO, separados por vírgula). Vazio = sem aviso por e-mail ao Studio. */
  studioTo: string[];
  replyTo?: string;
}
export interface OrkesioEnv {
  baseUrl: string;
  inboxId: string;
  token: string;
}
export interface GoogleEnv {
  apiKey: string;
  placeId: string;
}

export function getSupabasePublicEnv(): SupabasePublicEnv | null {
  const r = publicSupabase.safeParse(process.env);
  return r.success
    ? {
        url: r.data.NEXT_PUBLIC_SUPABASE_URL,
        anonKey: r.data.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      }
    : null;
}

/** Somente servidor. */
export function getSupabaseAdminEnv(): SupabaseAdminEnv | null {
  const r = adminSupabase.safeParse(process.env);
  return r.success
    ? {
        url: r.data.NEXT_PUBLIC_SUPABASE_URL,
        anonKey: r.data.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        serviceRoleKey: r.data.SUPABASE_SERVICE_ROLE_KEY,
      }
    : null;
}

export function getUazapiEnv(): UazapiEnv | null {
  const r = uazapi.safeParse(process.env);
  return r.success
    ? {
        baseUrl: r.data.UAZAPI_BASE_URL.replace(/\/+$/, ""),
        token: r.data.UAZAPI_TOKEN,
        studioPhone: r.data.UAZAPI_STUDIO_PHONE,
      }
    : null;
}

/** Somente servidor. null = credenciais da inbox Orkesio ausentes ou inválidas. */
export function getOrkesioEnv(): OrkesioEnv | null {
  const r = orkesio.safeParse({
    ORKESIO_BASE_URL: process.env.ORKESIO_BASE_URL?.trim(),
    ORKESIO_INBOX_ID: process.env.ORKESIO_INBOX_ID?.trim(),
    ORKESIO_INBOX_TOKEN: process.env.ORKESIO_INBOX_TOKEN?.trim(),
  });
  return r.success
    ? { baseUrl: r.data.ORKESIO_BASE_URL.replace(/\/+$/, ""), inboxId: r.data.ORKESIO_INBOX_ID, token: r.data.ORKESIO_INBOX_TOKEN }
    : null;
}

/** Somente servidor. Segredo do webhook (whsec_...), devolvido UMA vez no cadastro do webhook. */
export function getOrkesioWebhookSecret(): string | null {
  const r = orkesioWebhookSecret.safeParse(process.env.ORKESIO_WEBHOOK_SECRET?.trim());
  return r.success ? r.data : null;
}

/** Somente servidor. null = Resend não configurada (RESEND_API_KEY + EMAIL_FROM). */
export function getResendEnv(): ResendEnv | null {
  const r = resend.safeParse({ RESEND_API_KEY: process.env.RESEND_API_KEY?.trim(), EMAIL_FROM: process.env.EMAIL_FROM?.trim() });
  if (!r.success) return null;
  const list = (process.env.EMAIL_STUDIO_TO ?? "").split(",").map((x) => x.trim()).filter((x) => emailAddress.safeParse(x).success);
  const reply = process.env.EMAIL_REPLY_TO?.trim();
  return {
    apiKey: r.data.RESEND_API_KEY,
    from: r.data.EMAIL_FROM,
    studioTo: list.slice(0, 5),
    replyTo: reply && emailAddress.safeParse(reply).success ? reply : undefined,
  };
}

/**
 * Chave: GOOGLE_MAPS_API_KEY (nome atual). GOOGLE_PLACES_API_KEY continua aceita como nome antigo.
 * Valores vazios contam como ausentes. A chave só existe no servidor (sem prefixo NEXT_PUBLIC).
 */
export function getGoogleEnv(): GoogleEnv | null {
  const pick = (name: string) => {
    const v = process.env[name]?.trim();
    return v ? v : undefined;
  };
  const apiKey = pick("GOOGLE_MAPS_API_KEY") ?? pick("GOOGLE_PLACES_API_KEY");
  const placeId = pick("GOOGLE_PLACE_ID");
  if (!apiKey || apiKey.length < 10 || !placeId || placeId.length < 10) return null;
  return { apiKey, placeId };
}

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
}
