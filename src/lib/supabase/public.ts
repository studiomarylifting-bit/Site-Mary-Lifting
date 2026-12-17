import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicEnv } from "@/lib/env";

/**
 * Cliente ANON sem sessão para dados públicos (RLS libera leitura). Como não depende de cookies,
 * a resposta pode ir para o cache de dados do Next (fetch com revalidate) em vez de ir ao banco a cada clique.
 * Em desenvolvimento não usa cache (veja o comentário em features/catalog/repository.ts).
 */
export function createSupabasePublicClient(revalidateSeconds: number) {
  const env = getSupabasePublicEnv();
  if (!env) return null;
  const seconds = process.env.NODE_ENV === "production" ? revalidateSeconds : 0;
  return {
    baseUrl: env.url,
    client: createClient(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: seconds } }) },
    }),
  };
}
