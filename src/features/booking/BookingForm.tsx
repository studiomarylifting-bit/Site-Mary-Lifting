"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/Button";
import { CheckField, SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { sendJson } from "@/lib/client/post-json";
import { useI18n } from "@/i18n/client";
import { translateMessage } from "@/i18n/server-messages";

const periods = ["morning", "afternoon", "evening"] as const;

interface Values {
  name: string; email: string; phone: string; procedureSlug: string; preferredDate: string; period: string;
  notes: string; contactConsent: boolean; website: string;
}

export interface ProcedureOption { slug: string; name: string }

/** AAAA-MM-DD no fuso do aparelho (o limite real é validado no servidor). */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function BookingForm({
  defaults,
  procedures,
}: {
  defaults?: Partial<Pick<Values, "name" | "email" | "phone" | "procedureSlug">>;
  procedures: ProcedureOption[];
}) {
  const { t, locale } = useI18n();
  const renderedAt = useRef(Date.now());
  const [protocol, setProtocol] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register, handleSubmit, setError: setFieldError, reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ defaultValues: { procedureSlug: "", preferredDate: "", period: "", notes: "", ...defaults, contactConsent: false, website: "" } });

  async function onSubmit(values: Values) {
    setError(null);
    const result = await sendJson("/api/agendamento", { ...values, renderedAt: renderedAt.current });
    if (result.ok) {
      setProtocol(String(result.protocol ?? ""));
      reset();
      return;
    }
    if (result.fields) {
      for (const [k, msg] of Object.entries(result.fields)) setFieldError(k as keyof Values, { message: translateMessage(msg, locale) });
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
        <SelectField id="procedureSlug" label={t("booking.form.procedure")} placeholder={t("booking.form.procedureNone")} options={procedures.map((p) => ({ value: p.slug, label: p.name }))} error={errors.procedureSlug?.message} {...register("procedureSlug")} />
        <div className="space-y-1.5">
          <TextField id="preferredDate" type="date" label={t("booking.form.date")} hint={t("booking.form.dateHint")} min={today()} error={errors.preferredDate?.message} {...register("preferredDate")} />
        </div>
        <SelectField id="period" label={t("booking.form.period")} placeholder={t("booking.form.periodAny")} options={periods.map((value) => ({ value, label: t(`booking.form.periods.${value}`) }))} error={errors.period?.message} {...register("period")} />
      </div>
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
