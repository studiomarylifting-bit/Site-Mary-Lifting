import { createBrowserClient } from "@supabase/ssr";

/**
 * Cliente do NAVEGADOR (anon key, pública por desenho). Usado só para o Realtime do painel admin:
 * a RLS da tabela whatsapp_connection garante que apenas administradores recebem os dados.
 * Não altera nem cria cookies de autenticação: apenas lê a sessão existente.
 */
export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createBrowserClient(url, key);
}
