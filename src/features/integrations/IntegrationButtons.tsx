"use client";

import { useState, useTransition } from "react";
import { Loader2, RefreshCw, Send } from "lucide-react";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/Button";
import { retryFailedNotificationsAction, sendUazapiTestAction, type IntegrationState } from "./actions";

function Result({ state, kind }: { state: IntegrationState | null; kind: "test" | "retry" }) {
  const t = useT();
  if (!state) return null;
  if (state.code) return <Alert tone="error">{t(`admin.integrations.err.${state.code}`, { status: state.status ?? "" })}</Alert>;
  if (kind === "retry") return <Alert tone="success">{t("admin.integrations.retryDone", { sent: state.sent ?? 0, failed: state.failed ?? 0 })}</Alert>;
  return <Alert tone="success">{t("admin.integrations.testSent")}</Alert>;
}

export function UazapiTestButton({ disabled }: { disabled: boolean }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [state, setState] = useState<IntegrationState | null>(null);
  return (
    <div className="space-y-3">
      <button type="button" disabled={disabled || pending} className={buttonClass("primary")} onClick={() => start(async () => setState(await sendUazapiTestAction()))}>
        {pending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Send size={16} aria-hidden />}
        {pending ? t("admin.integrations.sending") : t("admin.integrations.testButton")}
      </button>
      <Result state={state} kind="test" />
    </div>
  );
}

export function RetryButton({ disabled }: { disabled: boolean }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [state, setState] = useState<IntegrationState | null>(null);
  return (
    <div className="space-y-3">
      <button type="button" disabled={disabled || pending} className={buttonClass("outline")} onClick={() => start(async () => setState(await retryFailedNotificationsAction()))}>
        {pending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <RefreshCw size={16} aria-hidden />}
        {pending ? t("admin.integrations.sending") : t("admin.integrations.retryButton")}
      </button>
      <Result state={state} kind="retry" />
    </div>
  );
}
