/**
 * Confere se o projeto Supabase apontado pelo .env tem o que o app precisa (somente leitura).
 *   npm run check:db   (lê .env.local)
 * Usa a service_role só localmente, via REST; nada é gravado nem impresso além de OK/FALTA.
 */
import { existsSync, readFileSync } from "node:fs";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !line.trim().startsWith("#") && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

const tables = [
  "profiles", "user_roles", "intake_forms", "intake_consents", "feedback", "sac_tickets", "sac_messages",
  "privacy_requests", "notification_events", "rate_limits", "service_categories", "services", "site_images",
];

async function main() {
  if (!url || !anon || !service) {
    console.error("FALTA: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY e/ou SUPABASE_SERVICE_ROLE_KEY no .env");
    process.exit(1);
  }
  let missing = 0;
  for (const t of tables) {
    const r = await fetch(`${url}/rest/v1/${t}?select=*&limit=1`, { headers: { apikey: service, Authorization: `Bearer ${service}` } });
    const ok = r.ok;
    if (!ok) missing++;
    console.log(`${ok ? "OK   " : "FALTA"} ${t}${ok ? "" : ` (HTTP ${r.status})`}`);
  }
  const cat = await fetch(`${url}/rest/v1/service_categories?select=slug&limit=1`, { headers: { apikey: anon, Authorization: `Bearer ${anon}` } });
  const rows = cat.ok ? ((await cat.json()) as unknown[]) : [];
  console.log(rows.length ? "OK    catálogo com dados (seed aplicado)" : "FALTA catálogo vazio: rode supabase/seed.sql no SQL Editor");
  if (!rows.length) missing++;
  const adm = await fetch(`${url}/rest/v1/user_roles?select=user_id&role=eq.admin&limit=1`, { headers: { apikey: service, Authorization: `Bearer ${service}` } });
  const admins = adm.ok ? ((await adm.json()) as unknown[]) : [];
  console.log(admins.length ? "OK    existe ao menos 1 admin" : "AVISO nenhum admin em user_roles (veja docs/PRODUCAO.md)");
  console.log(missing ? `\n${missing} item(ns) faltando: aplique as migrations em ordem (supabase/migrations).` : "\nBanco pronto.");
  process.exit(missing ? 1 : 0);
}
main().catch((e) => { console.error("Falha ao consultar o Supabase:", (e as Error).message); process.exit(1); });
