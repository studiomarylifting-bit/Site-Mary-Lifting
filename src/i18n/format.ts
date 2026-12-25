import { localeMeta, type Locale } from "./config";

/** Datas no idioma ativo (puro). Entrada inválida devolve texto vazio em vez de "Invalid Date". */
export function formatDate(iso: string | Date | null | undefined, locale: Locale, withTime = false): string {
  if (!iso) return "";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "";
  return withTime
    ? d.toLocaleString(localeMeta[locale].intl, { dateStyle: "short", timeStyle: "short" })
    : d.toLocaleDateString(localeMeta[locale].intl);
}

/** Data "AAAA-MM-DD" (sem hora) no calendário local: evita o dia errado que new Date("AAAA-MM-DD") causa em fuso negativo. */
export function formatYmd(ymd: string | null | undefined, locale: Locale): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? "");
  if (!m) return "";
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString(localeMeta[locale].intl);
}
