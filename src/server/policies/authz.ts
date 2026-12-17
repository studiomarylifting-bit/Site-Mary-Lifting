import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface SessionUser {
  id: string;
  email: string | undefined;
}

/** Usuário autenticado validado no servidor do Supabase (não confia em cookie cru). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email };
});

/**
 * Só para ROTULAR a navegação (Entrar / Conta / Painel): lê o usuário do cookie sem chamar a rede.
 * Não é prova de identidade e nunca deve proteger nada; autorização usa getSessionUser/requireAdmin.
 */
export const getViewerHint = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;
  try {
    // Lê só o "sub" do JWT (sem validar): evita o aviso do Supabase ao tocar em session.user.
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { sub?: string; email?: string };
    return payload.sub ? { id: payload.sub, email: payload.email } : null;
  } catch {
    return null;
  }
});

/**
 * Papel admin consultado no banco (user_roles) via RLS do próprio usuário.
 * Nunca derivado de metadata, cookie ou claim controlável pelo cliente.
 */
export const isAdminUser = cache(async (userId: string): Promise<boolean> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return false;
  const { data } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return data?.role === "admin";
});

export async function requireAdmin(): Promise<SessionUser | null> {
  const user = await getSessionUser();
  if (!user) return null;
  return (await isAdminUser(user.id)) ? user : null;
}

/** Destino padrão após entrar: admin cai no painel, cliente na própria conta. */
export async function defaultLandingPath(userId: string): Promise<"/admin" | "/conta"> {
  return (await isAdminUser(userId)) ? "/admin" : "/conta";
}
