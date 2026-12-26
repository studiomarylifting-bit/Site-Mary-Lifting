"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/Button";
import { CheckField, SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { DayPicker } from "@/components/ui/DayPicker";
import { BOOKING_HORIZON_DAYS, addDays } from "@/lib/booking/slots";
import { localeMeta } from "@/i18n/config";
import { sendJson } from "@/lib/client/post-json";
import { useI18n } from "@/i18n/client";
import { translateMessage } from "@/i18n/server-messages";

interface Values {
  name: string; email: string; phone: string; procedureSlug: string;
  notes: string; contactConsent: boolean; website: string;
}

export interface ProcedureOption { slug: string; name: string }
export interface SlotOption { id: string; date: string; time: string }

export function BookingForm({
  defaults,
  procedures,
  locked = false,
  slots,
  today,
}: {
  defaults?: Partial<Pick<Values, "name" | "email" | "phone" | "procedureSlug">>;
  procedures: ProcedureOption[];
  /** Procedimento vindo da página do serviço: campo só leitura. */
  locked?: boolean;
  /** Horários livres (já filtrados no servidor: janela de 30 dias, futuros, sem pedido ativo). */
  slots: SlotOption[];
  /** Hoje no fuso do Studio (AAAA-MM-DD). */
  today: string;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const renderedAt = useRef(Date.now());
  const [protocol, setProtocol] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [slotId, setSlotId] = useState<string | null>(null);
  const marks: Record<string, number> = {};
  for (const sl of slots) marks[sl.date] = (marks[sl.date] ?? 0) + 1;
  const dayLabel = day ? new Intl.DateTimeFormat(localeMeta[locale].intl, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)) : "";
  const dates = Array.from({ length: BOOKING_HORIZON_DAYS + 1 }, (_, i) => addDays(today, i));
  const {
    register, handleSubmit, setError: setFieldError, reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ defaultValues: { procedureSlug: "", notes: "", ...defaults, contactConsent: false, website: "" } });

  async function onSubmit(values: Values) {
    setError(null);
    if (slots.length > 0 && !slotId) {
      setError(t("booking.form.needSlot"));
      return;
    }
    const result = await sendJson("/api/agendamento", { ...values, slotId, renderedAt: renderedAt.current });
    if (result.ok) {
      setProtocol(String(result.protocol ?? ""));
      reset();
      setDay(null);
      setSlotId(null);
      return;
    }
    if (result.fields) {
      for (const [k, msg] of Object.entries(result.fields)) setFieldError(k as keyof Values, { message: translateMessage(msg, locale) });
    }
    if (result.code === "slot_taken" || result.code === "bad_slot") {
      setSlotId(null);
      router.refresh(); // recarrega a lista: o horário que acabou de ser reservado some
      setError(t("booking.form.slotTaken"));
      return;
    }
    setError(translateMessage(result.message ?? "Não foi possível enviar.", locale));
  }

  if (protocol) {
    return (
      <Alert tone="success" title={t("booking.form.doneTitle")}>
        {t("booking.form.doneKeep")}<strong className="font-medium">{protocol}</strong>.
        {t("booking.form.doneText")}
      </Alert>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6" aria-busy={isSubmitting}>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="grid gap-6 md:grid-cols-2">
        <TextField id="name" label={t("booking.form.name")} autoComplete="name" required error={errors.name?.message} {...register("name", { required: t("booking.form.reqName") })} />
        <TextField id="email" type="email" label={t("booking.form.email")} autoComplete="email" required error={errors.email?.message} {...register("email", { required: t("booking.form.reqEmail") })} />
        <TextField id="phone" type="tel" label={t("booking.form.phone")} autoComplete="tel" placeholder="(11) 99999-9999" required error={errors.phone?.message} {...register("phone", { required: t("booking.form.reqPhone") })} />
        {locked && procedures[0] ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-cocoa">{t("booking.form.procedure")}</p>
            <input type="hidden" {...register("procedureSlug")} />
            <div className="flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-field)] border border-line bg-ivory px-4 py-2 text-espresso">
              <span>{procedures[0].name}</span>
              <Link href="/agendamento" className="shrink-0 text-xs text-rose-deep transition-colors hover:text-espresso">{t("booking.form.procedureChange")}</Link>
            </div>
          </div>
        ) : (
          <SelectField id="procedureSlug" label={t("booking.form.procedure")} placeholder={t("booking.form.procedureNone")} options={procedures.map((p) => ({ value: p.slug, label: p.name }))} error={errors.procedureSlug?.message} {...register("procedureSlug")} />
        )}
      </div>
      <fieldset className="space-y-4 rounded-[var(--radius-media)] border border-line bg-blush p-5 md:p-6">
        <legend className="float-left mb-4 w-full text-sm font-medium text-espresso">{t("booking.form.when")}</legend>
        <div className="clear-both" />
        {slots.length === 0 ? (
          <p className="rounded-2xl bg-cream p-4 text-sm text-cocoa">{t("booking.form.whenNone")}</p>
        ) : (
          <>
            <p className="text-sm text-cocoa/85">{t("booking.form.whenHint")}</p>
            <div className="grid gap-6 md:grid-cols-[minmax(0,20rem)_1fr]">
              <DayPicker
                dates={dates}
                marks={marks}
                selected={day}
                onSelect={(d) => { setDay(d); setSlotId(null); }}
                selectable={(d) => (marks[d] ?? 0) > 0}
                locale={locale}
                label={t("booking.form.pickDay")}
              />
              <div className="space-y-3" aria-live="polite">
                {day ? (
                  <>
                    <p className="text-sm font-medium capitalize text-espresso">{dayLabel}</p>
                    <div role="group" aria-label={t("booking.form.pickTime")} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {slots.filter((sl) => sl.date === day).map((sl) => (
                        <button
                          key={sl.id}
                          type="button"
                          aria-pressed={slotId === sl.id}
                          onClick={() => setSlotId(sl.id)}
                          className={`inline-flex min-h-11 items-center justify-center rounded-full px-3 text-sm tabular-nums transition-colors duration-200 ${slotId === sl.id ? "bg-rose-deep text-cream" : "border border-line bg-cream text-espresso hover:border-rose"}`}
                        >
                          {sl.time}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="grid h-full min-h-24 place-items-center rounded-2xl bg-cream p-4 text-center text-sm text-taupe">{t("booking.form.pickTime")}</p>
                )}
              </div>
            </div>
          </>
        )}
      </fieldset>
      <TextAreaField id="notes" label={t("booking.form.notes")} rows={4} hint={t("booking.form.notesHint")} error={errors.notes?.message} {...register("notes")} />
      <CheckField id="contactConsent" label={t("consent.booking_contact")} error={errors.contactConsent?.message} {...register("contactConsent", { required: t("booking.form.reqConsent") })} />
      <div className="hp-field" aria-hidden="true">
        <label htmlFor="website">{t("booking.form.honeypot")}</label>
        <input id="website" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>
      <button type="submit" disabled={isSubmitting} className={buttonClass("primary")}>
        {isSubmitting && <Loader2 size={16} className="animate-spin" aria-hidden />}
        {isSubmitting ? t("app.sending") : t("booking.form.submit")}
      </button>
    </form>
  );
}
