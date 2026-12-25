"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { localeMeta, type Locale } from "@/i18n/config";
import { weekday } from "@/lib/booking/slots";

interface Props {
  /** Datas exibidas (AAAA-MM-DD), em ordem: a janela de agendamento. */
  dates: string[];
  /** Quantidade de horários por dia (mostra o ponto de "tem horário"). */
  marks: Record<string, number>;
  selected: string | null;
  onSelect: (date: string) => void;
  /** Dia clicável? Os demais ficam esmaecidos. */
  selectable: (date: string) => boolean;
  locale: Locale;
  label: string;
}

/** Calendário da janela de agendamento (até ~31 dias, no máximo 2 meses). Botões em pílula; teclado e leitor de tela ok. */
export function DayPicker({ dates, marks, selected, onSelect, selectable, locale, label }: Props) {
  const intl = localeMeta[locale].intl;
  const [shown, setShown] = useState(() => {
    const first = dates.find((d) => selectable(d));
    return first ? Math.max(0, [...new Set(dates.map((d) => d.slice(0, 7)))].indexOf(first.slice(0, 7))) : 0;
  });
  const months = new Map<string, string[]>();
  for (const d of dates) {
    const k = d.slice(0, 7);
    months.set(k, [...(months.get(k) ?? []), d]);
  }
  const dow = new Intl.DateTimeFormat(intl, { weekday: "short", timeZone: "UTC" });
  const weekLabels = Array.from({ length: 7 }, (_, i) => dow.format(new Date(Date.UTC(2023, 0, 1 + i, 12))));
  const monthFmt = new Intl.DateTimeFormat(intl, { month: "long", year: "numeric", timeZone: "UTC" });
  const dayFmt = new Intl.DateTimeFormat(intl, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const at = (ymd: string) => new Date(`${ymd}T12:00:00Z`);

  const entries = [...months.entries()];
  const idx = Math.min(shown, entries.length - 1);
  const nav = "grid h-9 w-9 place-items-center rounded-full text-espresso transition-colors duration-200 hover:bg-ivory disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div role="group" aria-label={label}>
      {entries.slice(idx, idx + 1).map(([key, list]) => (
        <div key={key}>
          <div className="mb-3 flex items-center justify-between">
            <button type="button" className={nav} disabled={idx === 0} onClick={() => setShown(idx - 1)} aria-label="‹"><ChevronLeft size={18} aria-hidden /></button>
            <p className="text-sm font-medium capitalize text-espresso" aria-live="polite">{monthFmt.format(at(`${key}-01`))}</p>
            <button type="button" className={nav} disabled={idx >= entries.length - 1} onClick={() => setShown(idx + 1)} aria-label="›"><ChevronRight size={18} aria-hidden /></button>
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {weekLabels.map((w, i) => (
              <span key={i} className="pb-1 text-[0.7rem] uppercase tracking-wider text-taupe" aria-hidden>{w.replace(".", "").slice(0, 3)}</span>
            ))}
            {Array.from({ length: weekday(list[0]!) }, (_, i) => <span key={`b${i}`} aria-hidden />)}
            {list.map((d) => {
              const ok = selectable(d);
              const on = selected === d;
              const count = marks[d] ?? 0;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={!ok}
                  aria-pressed={on}
                  aria-label={`${dayFmt.format(at(d))}${count ? `, ${count}` : ""}`}
                  onClick={() => onSelect(d)}
                  className={`relative grid h-11 w-full place-items-center rounded-full text-sm transition-colors duration-200 ${
                    on
                      ? "bg-espresso text-ivory"
                      : ok
                        ? "bg-ivory text-espresso ring-1 ring-line hover:ring-rose"
                        : "text-taupe/50"
                  } disabled:cursor-not-allowed`}
                >
                  {Number(d.slice(8))}
                  {ok && !on && <span aria-hidden className="absolute bottom-1.5 h-1 w-1 rounded-full bg-rose-deep" />}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
