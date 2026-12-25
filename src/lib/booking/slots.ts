/**
 * Horários de agendamento: regras puras (sem rede), usadas no servidor, na tela do admin e nos testes.
 * Datas viajam como "AAAA-MM-DD" e horários como "HH:MM", sempre no fuso do Studio (America/Sao_Paulo),
 * para não depender do relógio nem do fuso do navegador.
 */
export const STUDIO_TZ = "America/Sao_Paulo";
/** Janela de agendamento: de hoje até hoje + 30 dias. */
export const BOOKING_HORIZON_DAYS = 30;
export const MAX_TIMES_PER_REQUEST = 24;

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
const HM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const isYmd = (v: unknown): v is string => {
  if (typeof v !== "string") return false;
  const m = YMD.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  return d.toISOString().slice(0, 10) === v;
};
export const isHm = (v: unknown): v is string => typeof v === "string" && HM.test(v);

/** Hora que o banco devolve ("09:00:00") → "09:00". */
export const trimTime = (t: string): string => t.slice(0, 5);

/** "Agora" no fuso do Studio. */
export function studioNow(now: Date = new Date()): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: STUDIO_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const g = (t: string) => parts.find((p) => p.type === t)!.value;
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
}

export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Dia da semana (0 = domingo) de uma data AAAA-MM-DD. */
export function weekday(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Todas as datas da janela: hoje, hoje+1, …, hoje+30. */
export function horizonDates(today: string, days = BOOKING_HORIZON_DAYS): string[] {
  return Array.from({ length: days + 1 }, (_, i) => addDays(today, i));
}

/** Período (manhã/tarde/noite) a partir do horário: antes das 12h, antes das 18h, depois. */
export function periodOfTime(hm: string): "morning" | "afternoon" | "evening" {
  const h = Number(hm.slice(0, 2));
  return h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
}

/**
 * O horário pode ser reservado/publicado? Dentro da janela e ainda no futuro (hoje só depois do horário atual).
 * `includePast` serve ao admin, que pode revisar o dia de hoje inteiro.
 */
export function isWithinHorizon(date: string, hm: string, now: { date: string; time: string }, days = BOOKING_HORIZON_DAYS): boolean {
  if (!isYmd(date) || !isHm(hm)) return false;
  if (date < now.date || date > addDays(now.date, days)) return false;
  if (date === now.date && hm <= now.time) return false;
  return true;
}

/** Lista de horários únicos, válidos e ordenados (entrada do admin). Descarta o que não for HH:MM. */
export function normalizeTimes(times: unknown): string[] {
  if (!Array.isArray(times)) return [];
  return [...new Set(times.filter(isHm))].sort();
}
