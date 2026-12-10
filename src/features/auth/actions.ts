"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSiteUrl } from "@/lib/env";
import { rateLimitStatus, type RateLimitStatus } from "@/lib/security/rate-limit";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/schemas";
import { CONSENT_TEXT_VERSION, signupConsent } from "@/features/privacy/consents";
import { getLocale } from "@/i18n/server";
import type { Locale } from "@/i18n/config";
import { translateMessage } from "@/i18n/server-messages";
import { defaultLandingPath } from "@/server/policies/authz";
import { safeNextPath } from "./safe-next";

/** Mensagem no idioma da requisição (cookie de idioma). */
async function tr(message: string): Promise<string> {
  return translateMessage(message, await getLocale());
}

export interface FormState {
  ok?: boolean;
  message?: string;
  fields?: Record<string, string>;
}

function fieldErrors(issues: { path: (string | number)[]; message: string }[], locale: Locale = "pt") {
  const fields: Record<string, string> = {};
  for (const i of issues) fields[i.path.join(".") || "_"] ??= translateMessage(i.message, locale);
  return fields;
}

interface AuthErrorLike { status?: number; code?: string; message?: string }

/**
 * Erros de infraestrutura (banco sem migrations, chave errada, projeto fora do ar), não de credencial.
 * Ex.: "Database error saving new user" = o gatilho handle_new_user falhou (migrations não aplicadas).
 */
function isServiceError(e: AuthErrorLike): boolean {
  if (e.status !== undefined && e.status >= 500) return true;
  if (e.code === "unexpected_failure" || e.code === "no_authorization") return true;
  return /database error|invalid api key|fetch failed/i.test(e.message ?? "");
}

/** Só no servidor: código e mensagem do Supabase (nunca e-mail, senha ou token). */
function logAuthError(where: string, e: AuthErrorLike) {
  console.error(`[auth] ${where} falhou: status=${e.status ?? "?"} code=${e.code ?? "?"} msg=${e.message ?? ""}`);
}

const AUTH_RULE = { scope: "auth", windowSeconds: 600, max: 20 };

async function authLimit(): Promise<RateLimitStatus> {
  return rateLimitStatus(await headers(), AUTH_RULE);
}

/** Mensagem para quando o limite barra a requisição (ou o mecanismo de limite está fora do ar). */
async function limitMessage(status: RateLimitStatus, unavailable: string): Promise<string> {
  return status === "limited" ? tr("Muitas tentativas. Aguarde alguns minutos.") : tr(unavailable);
}

/**
 * Endereço público do site para os links dos e-mails (confirmação e recuperação de senha).
 * Usa NEXT_PUBLIC_SITE_URL; se não estiver definido em produção, deduz pelo host da requisição
 * (o Supabase só aceita destinos que estejam em Authentication > URL Configuration > Redirect URLs).
 */
async function siteOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL?.trim()) return getSiteUrl();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host || !/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return getSiteUrl();
  const proto = h.get("x-forwarded-proto") === "http" || /^localhost|^127\./.test(host) ? "http" : "https";
  return `${proto}://${host}`;
}

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fields: fieldErrors(parsed.error.issues, await getLocale()) };
  const limit = await authLimit();
  if (limit !== "ok") return { message: await limitMessage(limit, "Autenticação indisponível no momento.") };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { message: await tr("Autenticação indisponível no momento.") };

  const { data: signedIn, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    logAuthError("signIn", error);
    // Falha do servidor/projeto (não da credencial): diz que é o serviço, não a senha do usuário.
    if (isServiceError(error)) return { message: await tr("Autenticação indisponível no momento.") };
    // Mensagem genérica: não revela se o e-mail existe.
    return { message: await tr("E-mail ou senha incorretos, ou e-mail ainda não confirmado.") };
  }

  // Sem destino pedido: admin -> /admin, cliente -> /conta (papel lido do banco, nunca do cliente).
  const explicit = safeNextPath(String(formData.get("next") ?? ""));
  redirect(explicit ?? (signedIn.user ? await defaultLandingPath(signedIn.user.id) : "/conta"));
}

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
    acceptTerms: formData.get("acceptTerms") === "on",
  });
  if (!parsed.success) return { fields: fieldErrors(parsed.error.issues, await getLocale()) };
  const limit = await authLimit();
  if (limit !== "ok") return { message: await limitMessage(limit, "Cadastro indisponível no momento.") };
  

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { message: await tr("Cadastro indisponível no momento.") };

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      // Apenas dados de perfil. Papéis NUNCA são definidos aqui.
      data: { full_name: parsed.data.fullName, phone: parsed.data.phone },
      emailRedirectTo: `${await siteOrigin()}/auth/callback?next=/conta`,
    },
  });
  if (error) {
    logAuthError("signUp", error);
    if (isServiceError(error)) return { message: await tr("Cadastro indisponível no momento.") };
    if (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit") {
      return { message: await tr("Muitas tentativas. Aguarde alguns minutos.") };
    }
    return { message: await tr("Não foi possível concluir o cadastro. Verifique os dados e tente novamente.") };
  }

  // Registra o aceite de termos/política (versão + texto) com timestamp.
  const userId = data.user?.id;
  const admin = createSupabaseAdminClient();
  if (userId && admin) {
    const { error: consentError } = await admin.from("intake_consents").insert({
      user_id: userId,
      kind: signupConsent.kind,
      granted: true,
      text_version: CONSENT_TEXT_VERSION,
      consent_text: signupConsent.text,
      context: "signup",
    });
    // Não bloqueia o cadastro (a conta já existe), mas deixa rastro para quem opera o banco.
    if (consentError) console.error("[auth] aceite do cadastro não gravado:", consentError.code, consentError.message);
  }

  return {
    ok: true,
    message: await tr(
      "Cadastro realizado. Se a confirmação de e-mail estiver ativa, enviamos um link para confirmar sua conta."),
  };
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { fields: fieldErrors(parsed.error.issues, await getLocale()) };
  const limit = await authLimit();
  if (limit !== "ok") return { message: await limitMessage(limit, "Serviço indisponível no momento.") };
  

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { message: await tr("Serviço indisponível no momento.") };
  const { error: resetError } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteOrigin()}/auth/callback?next=/redefinir-senha`,
  });
  // A resposta ao visitante é sempre a mesma; o motivo real (SMTP, limite de e-mails, URL fora da lista) fica no log.
  if (resetError) logAuthError("resetPassword", resetError);
  // Resposta idêntica exista ou não a conta (evita enumeração de usuários).
  return { ok: true, message: await tr("Se houver uma conta com esse e-mail, enviaremos as instruções.") };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { fields: fieldErrors(parsed.error.issues, await getLocale()) };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { message: await tr("Serviço indisponível no momento.") };
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return { message: await tr("Link expirado. Solicite uma nova recuperação de senha.") };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { message: await tr("Não foi possível atualizar a senha. Tente novamente.") };
  redirect("/conta");
}
