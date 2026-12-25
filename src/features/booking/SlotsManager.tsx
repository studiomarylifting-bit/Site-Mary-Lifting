"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/Button";
import { DayPicker } from "@/components/ui/DayPicker";
import { fieldControl } from "@/components/ui/Field";
import { sendJson } from "@/lib/client/post-json";
import { isHm } from "@/lib/booking/slots";
import { useI18n } from "@/i18n/client";
import { translateMessage } from "@/i18n/server-messages";
import { localeMeta } from "@/i18n/config";

export interface AdminSlot { id: string; date: string; time: string; booked: boolean }

/** Horários sugeridos (de hora em hora). Qualquer outro horário entra pelo campo livre. */
const PRESETS = Array.from({ length: 13 }, (_, i) => `${String(i + 8).padStart(2, "0")}:00`);

export function SlotsManager({ today, dates, slots }: { today: string; dates: string[]; slots: AdminSlot[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [day, setDay] = useState<string>(today);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const marks: Record<string, number> = {};
  for (const s of slots) marks[s.date] = (marks[s.date] ?? 0) + 1;
  const ofDay = slots.filter((s) => s.date === day);
  const byTime = new Map(ofDay.map((s) => [s.time, s]));
  const dayLabel = new Intl.DateTimeFormat(localeMeta[locale].intl, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

  async function run(action: () => ReturnType<typeof sendJson>) {
    setBusy(true); setMsg(null);
    const r = await action();
    setBusy(false);
    if (r.ok) { router.refresh(); return true; }
    const first = r.fields ? Object.values(r.fields)[0] : undefined;
    setMsg({ tone: "error", text: translateMessage(r.message ?? t("admin.bookings.slots.error"), locale) + (first ? ` (${translateMessage(first, locale)})` : "") });
    return false;
  }

  const add = (times: string[]) => run(() => sendJson("/api/admin/horarios", { date: day, times }));
  const remove = (id: string) => run(() => sendJson(`/api/admin/horarios/${id}`, null, "DELETE"));

  async function addCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!isHm(custom)) return;
    if (await add([custom])) setCustom("");
  }

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <div className="lg:col-span-6 xl:col-span-5">
        <DayPicker
          dates={dates}
          marks={marks}
          selected={day}
          onSelect={setDay}
          selectable={() => true}
          locale={locale}
          label={t("admin.bookings.slots.pickDay")}
        />
      </div>

      <div className="space-y-6 lg:col-span-6 xl:col-span-7" aria-busy={busy}>
        <div>
          <h2 className="text-2xl capitalize">{dayLabel}</h2>
          <p className="mt-1 text-sm text-cocoa">{t("admin.bookings.slots.dayHint")}</p>
        </div>
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

        <div role="group" aria-label={t("admin.bookings.slots.times")} className="flex flex-wrap gap-2">
          {PRESETS.map((time) => {
            const s = byTime.get(time);
            return (
              <button
                key={time}
                type="button"
                disabled={busy || s?.booked}
                aria-pressed={!!s}
                title={s?.booked ? t("admin.bookings.slots.booked") : undefined}
                onClick={() => (s ? remove(s.id) : add([time]))}
                className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm transition-colors duration-200 disabled:cursor-not-allowed ${
                  s ? (s.booked ? "bg-nude text-cocoa" : "bg-rose-deep text-cream") : "border border-line text-espresso hover:bg-blush"
                }`}
              >
                {time}{s?.booked && ` · ${t("admin.bookings.slots.booked")}`}
              </button>
            );
          })}
        </div>

        {ofDay.some((s) => !PRESETS.includes(s.time)) && (
          <ul className="flex flex-wrap gap-2" aria-label={t("admin.bookings.slots.others")}>
            {ofDay.filter((s) => !PRESETS.includes(s.time)).map((s) => (
              <li key={s.id} className={`inline-flex min-h-10 items-center gap-2 rounded-full pl-4 pr-2 text-sm ${s.booked ? "bg-nude text-cocoa" : "bg-rose-deep text-cream"}`}>
                {s.time}{s.booked && ` · ${t("admin.bookings.slots.booked")}`}
                {!s.booked && (
                  <button type="button" disabled={busy} onClick={() => remove(s.id)} aria-label={`${t("admin.bookings.slots.remove")} ${s.time}`} className="grid h-7 w-7 place-items-center rounded-full hover:bg-ivory/20">
                    <X size={14} aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={addCustom} className="flex flex-wrap items-end gap-3 border-t border-line pt-6">
          <div className="space-y-1.5">
            <label htmlFor="custom-time" className="text-sm font-medium text-cocoa">{t("admin.bookings.slots.custom")}</label>
            <div className="flex items-center gap-2">
              <select id="custom-time" aria-label="Hora" value={custom.slice(0, 2)} onChange={(e) => setCustom(`${e.target.value}:${custom.slice(3, 5) || "00"}`)} className={`${fieldControl} select-control w-auto tabular-nums`}>
                <option value="" disabled>HH</option>
                {Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")).map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
              <span aria-hidden>:</span>
              <select aria-label="Minutos" value={custom.slice(3, 5)} onChange={(e) => setCustom(`${custom.slice(0, 2) || "08"}:${e.target.value}`)} className={`${fieldControl} select-control w-auto tabular-nums`}>
                <option value="" disabled>MM</option>
                {Array.from({ length: 12 }, (_, m) => String(m * 5).padStart(2, "0")).map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </div>
          <button type="submit" disabled={busy || !isHm(custom)} className={buttonClass("outline")}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {t("admin.bookings.slots.add")}
          </button>
        </form>
        <p className="text-xs text-taupe">{t("admin.bookings.slots.legend")}</p>
      </div>
    </div>
  );
}
