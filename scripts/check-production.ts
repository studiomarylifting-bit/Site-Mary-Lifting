/**
 * Confere se o ambiente está pronto para PRODUÇÃO, sem imprimir nenhum valor secreto.
 * Uso: npm run check:prod            (lê .env.local e/ou as variáveis do ambiente)
 *      NODE_ENV=production npm run check:prod
 * Sai com código 1 se houver qualquer FALHA (use no CI/deploy). Avisos não derrubam.
 */
import { existsSync, readFileSync } from "node:fs";
import { runProductionChecks, summarize } from "../src/lib/production-checks";

for (const file of [".env.production.local", ".env.local"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || m[1] === undefined) continue;
    if (process.env[m[1]] === undefined) process.env[m[1]] = (m[2] ?? "").replace(/^["']|["']$/g, "");
  }
}

const checks = runProductionChecks(process.env);
const icon = { ok: "OK    ", warn: "AVISO ", fail: "FALHA " } as const;
for (const c of checks) {
  console.log(`${icon[c.level]} ${c.title}`);
  if (c.fix) console.log(`       -> ${c.fix}`);
}
const s = summarize(checks);
console.log(`\n${s.ok} ok · ${s.warn} aviso(s) · ${s.fail} falha(s)`);
if (s.fail > 0) {
  console.log("Corrija as FALHAS antes de publicar. Veja docs/PRODUCAO.md.");
  process.exit(1);
}
