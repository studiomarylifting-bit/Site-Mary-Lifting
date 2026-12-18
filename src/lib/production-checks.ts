/**
 * Verificações de ambiente para PRODUÇÃO. Função pura (sem rede, sem I/O): recebe as variáveis
 * e devolve resultados. NUNCA inclui o valor de uma variável no texto (só o nome).
 * Usada por `npm run check:prod` e coberta por testes.
 */
export type Level = "ok" | "warn" | "fail";
export interface Check {
  id: string;
  level: Level;
  title: string;
  /** O que fazer (só quando não está ok). */
  fix?: string;
}
type Env = Record<string, string | undefined>;

const has = (env: Env, k: string) => Boolean(env[k]?.trim());
const v = (env: Env, k: string) => env[k]?.trim() ?? "";
const isLocal = (url: string) => /^(https?:\/\/)?(localhost|127\.|0\.0\.0\.0|\[::1\])/i.test(url);

function isCleanHttpsOrigin(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.pathname === "/" || u.pathname === "") && !u.search && !u.hash;
  } catch {
    return false;
  }
}

/** Nomes que NUNCA podem ter o prefixo NEXT_PUBLIC_ (iria para o navegador). */
const SECRETISH = /(SERVICE_ROLE|SECRET|TOKEN|PASSWORD|PRIVATE|SALT|API_KEY)/i;

export function runProductionChecks(env: Env): Check[] {
  const out: Check[] = [];
  const add = (id: string, ok: boolean, title: string, fix: string, level: Level = "fail") =>
    out.push(ok ? { id, level: "ok", title } : { id, level, title, fix });

  // --- Site
  const site = v(env, "NEXT_PUBLIC_SITE_URL");
  add("site-url", isCleanHttpsOrigin(site) && !isLocal(site),
    "NEXT_PUBLIC_SITE_URL é o domínio final em https", "Defina NEXT_PUBLIC_SITE_URL=https://seudominio.com.br (só o domínio: sem caminho, sem localhost).");

  // --- Supabase
  const sUrl = v(env, "NEXT_PUBLIC_SUPABASE_URL");
  add("supabase-url", sUrl.startsWith("https://") && !isLocal(sUrl), "Supabase URL em https (não local)", "Use a URL do projeto em Settings > API.");
  add("supabase-anon", has(env, "NEXT_PUBLIC_SUPABASE_ANON_KEY"), "Chave anon do Supabase definida", "Copie a anon/publishable key de Settings > API.");
  add("supabase-service", has(env, "SUPABASE_SERVICE_ROLE_KEY"), "Service role definida (somente servidor)", "Defina SUPABASE_SERVICE_ROLE_KEY no painel do provedor de hospedagem, nunca no repositório.");
  add("supabase-keys-differ", !has(env, "SUPABASE_SERVICE_ROLE_KEY") || v(env, "SUPABASE_SERVICE_ROLE_KEY") !== v(env, "NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    "Service role diferente da anon", "A service role foi colada no lugar da anon (ou vice-versa). Corrija.");

  // --- Segredos expostos por engano
  const leaked = Object.keys(env).filter((k) => k.startsWith("NEXT_PUBLIC_") && SECRETISH.test(k.replace("NEXT_PUBLIC_SUPABASE_ANON_KEY", "")));
  add("no-public-secrets", leaked.length === 0, "Nenhum segredo com prefixo NEXT_PUBLIC_",
    `Renomeie (sem NEXT_PUBLIC_): ${leaked.join(", ")}.`);

  // --- Anti-abuso
  add("rate-salt", v(env, "RATE_LIMIT_SALT").length >= 32, "RATE_LIMIT_SALT aleatório com 32+ caracteres",
    "Gere com: openssl rand -hex 32 e defina RATE_LIMIT_SALT no provedor.");
  add("rate-ip-header", has(env, "RATE_LIMIT_IP_HEADER"), "RATE_LIMIT_IP_HEADER definido conforme o provedor",
    "Vercel: x-forwarded-for · Cloudflare: cf-connecting-ip. Sem isso vale x-forwarded-for; confirme que o seu proxy o sobrescreve.", "warn");

  // --- Uazapi
  const uaz = ["UAZAPI_BASE_URL", "UAZAPI_TOKEN", "UAZAPI_STUDIO_PHONE"];
  const uazSet = uaz.filter((k) => has(env, k));
  if (uazSet.length === 0) {
    out.push({ id: "uazapi", level: "warn", title: "Uazapi não configurada (avisos ao WhatsApp ficam desligados)", fix: "Preencha UAZAPI_BASE_URL, UAZAPI_TOKEN e UAZAPI_STUDIO_PHONE e teste em /admin/integracoes." });
  } else {
    add("uazapi-complete", uazSet.length === uaz.length, "Uazapi completa (3 variáveis)", `Faltam: ${uaz.filter((k) => !has(env, k)).join(", ")}.`);
    add("uazapi-https", !has(env, "UAZAPI_BASE_URL") || v(env, "UAZAPI_BASE_URL").startsWith("https://"), "UAZAPI_BASE_URL em https", "O token não pode trafegar por http.");
    add("uazapi-phone", !has(env, "UAZAPI_STUDIO_PHONE") || /^55\d{10,11}$/.test(v(env, "UAZAPI_STUDIO_PHONE")), "UAZAPI_STUDIO_PHONE no formato 55DDDNUMERO", "Só dígitos, ex.: 5511999999999.");
  }

  // --- Resend (e-mail)
  const mailKeys = ["RESEND_API_KEY", "EMAIL_FROM", "EMAIL_STUDIO_TO"];
  const mailSet = mailKeys.filter((k) => has(env, k));
  if (mailSet.length === 0) {
    out.push({ id: "resend", level: "warn", title: "Resend não configurada (e-mails de aviso e recibos ficam desligados)", fix: "Preencha RESEND_API_KEY, EMAIL_FROM e EMAIL_STUDIO_TO e teste em /admin/integracoes." });
  } else {
    add("resend-complete", mailSet.length === mailKeys.length, "Resend completa (3 variáveis)", `Faltam: ${mailKeys.filter((k) => !has(env, k)).join(", ")}.`);
    add("resend-key", !has(env, "RESEND_API_KEY") || /^re_[A-Za-z0-9_-]{8,}$/.test(v(env, "RESEND_API_KEY")), "RESEND_API_KEY no formato re_...", "Crie a chave em resend.com → API Keys.");
  }

  // --- WhatsApp / Orkesio (conexão pelo painel; o envio automático ainda não existe)
  const waKeys = ["ORKESIO_BASE_URL", "ORKESIO_INBOX_ID", "ORKESIO_INBOX_TOKEN", "ORKESIO_WEBHOOK_SECRET"];
  const waSet = waKeys.filter((k) => has(env, k));
  if (waSet.length === 0) {
    out.push({ id: "orkesio", level: "warn", title: "Orkesio (conexão do WhatsApp) não configurada", fix: "Siga docs/WHATSAPP.md e preencha as 4 variáveis ORKESIO_*." });
  } else {
    add("orkesio-complete", waSet.length === waKeys.length, "Orkesio completa (4 variáveis)", `Faltam: ${waKeys.filter((k) => !has(env, k)).join(", ")}.`);
    add("orkesio-https", !has(env, "ORKESIO_BASE_URL") || v(env, "ORKESIO_BASE_URL").startsWith("https://"), "ORKESIO_BASE_URL em https", "O token não pode trafegar por http.");
    add("orkesio-secret", !has(env, "ORKESIO_WEBHOOK_SECRET") || /^whsec_[A-Za-z0-9+/=_-]{16,}$/.test(v(env, "ORKESIO_WEBHOOK_SECRET")), "ORKESIO_WEBHOOK_SECRET no formato whsec_...", "Use o segredo devolvido ao cadastrar o webhook (aparece uma única vez).");
  }

  // --- Google
  const googleKey = has(env, "GOOGLE_MAPS_API_KEY") || has(env, "GOOGLE_PLACES_API_KEY"); // o segundo é o nome antigo
  add("google", googleKey && has(env, "GOOGLE_PLACE_ID"), "Google Places configurado (avaliações)", "Preencha GOOGLE_MAPS_API_KEY e GOOGLE_PLACE_ID e restrinja a chave no Google Cloud.", "warn");

  // --- Dados legais (a página mostra "a definir" se faltar: inaceitável em produção)
  for (const [k, label, level] of [
    ["NEXT_PUBLIC_LEGAL_CONTROLLER_NAME", "Nome do controlador (LGPD)", "fail"],
    ["NEXT_PUBLIC_LEGAL_CONTROLLER_DOCUMENT", "CNPJ/CPF do controlador", "fail"],
    ["NEXT_PUBLIC_LEGAL_PRIVACY_EMAIL", "E-mail de privacidade", "fail"],
    ["NEXT_PUBLIC_LEGAL_DPO_NAME", "Encarregado (DPO)", "warn"],
    ["NEXT_PUBLIC_LEGAL_RETENTION_INTAKE", "Prazo de retenção da ficha (definir com orientação jurídica)", "warn"],
  ] as const) add(`legal-${k}`, has(env, k), `${label} preenchido`, `Defina ${k}.`, level);

  return out;
}

export const summarize = (checks: Check[]) => ({
  fail: checks.filter((c) => c.level === "fail").length,
  warn: checks.filter((c) => c.level === "warn").length,
  ok: checks.filter((c) => c.level === "ok").length,
});
