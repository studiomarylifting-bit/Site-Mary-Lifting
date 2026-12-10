"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/Button";
import { useT } from "@/i18n/client";
import { setReviewsSourceAction, type SettingState } from "./actions";
import type { ReviewsSource } from "./queries";

const initial: SettingState = {};

export function ReviewsSourceForm({ current }: { current: ReviewsSource }) {
  const t = useT();
  const [state, action, pending] = useActionState(setReviewsSourceAction, initial);
  const options: { value: ReviewsSource; label: string; hint: string }[] = [
    { value: "elfsight", label: t("reviews.srcElfsight"), hint: t("reviews.srcElfsightHint") },
    { value: "google", label: t("reviews.srcGoogle"), hint: t("reviews.srcGoogleHint") },
  ];
  return (
    <form action={action} className="space-y-4">
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">{t("reviews.srcTitle")}</legend>
        {options.map((o) => (
          <label key={o.value} className="flex cursor-pointer gap-3 rounded-card border border-line bg-ivory p-4 has-[:checked]:border-rose-deep">
            <input type="radio" name="source" value={o.value} defaultChecked={o.value === current} className="mt-1 accent-[var(--color-rose-deep)]" />
            <span>
              <span className="block text-espresso">{o.label}</span>
              <span className="block text-sm text-cocoa">{o.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <button type="submit" disabled={pending} className={buttonClass("primary")}>
        {pending && <Loader2 size={16} className="animate-spin" aria-hidden />}
        {t("reviews.srcSave")}
      </button>
      {state.ok && <Alert tone="success">{t("reviews.srcSaved")}</Alert>}
      {state.code && <Alert tone="error">{t(`reviews.srcErr.${state.code}`)}</Alert>}
    </form>
  );
}
