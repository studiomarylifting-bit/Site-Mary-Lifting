"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/Alert";
import { fieldControl } from "@/components/ui/Field";
import { sendJson } from "@/lib/client/post-json";
import { useI18n } from "@/i18n/client";
import { translateMessage } from "@/i18n/server-messages";

const statuses = ["received", "contacted", "confirmed", "cancelled"] as const;

export function BookingAdminPanel({ id, status }: { id: string; status: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function changeStatus(next: string) {
    setBusy(true); setMsg(null);
    const r = await sendJson(`/api/admin/agendamentos/${id}`, { status: next }, "PATCH");
    setBusy(false);
    if (r.ok) { setMsg({ tone: "success", text: t("admin.bookings.saved") }); router.refresh(); }
    else setMsg({ tone: "error", text: translateMessage(r.message ?? t("admin.bookings.error"), locale) });
  }

  return (
    <section className="space-y-4 border-t border-line pt-8">
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="booking-status" className="text-sm font-medium text-cocoa">{t("admin.bookings.status")}</label>
        <select id="booking-status" value={status} disabled={busy} onChange={(e) => changeStatus(e.target.value)} className={`${fieldControl} select-control w-auto py-2.5`}>
          {statuses.map((v) => <option key={v} value={v}>{t(`admin.bookings.statuses.${v}`)}</option>)}
        </select>
      </div>
    </section>
  );
}
