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
