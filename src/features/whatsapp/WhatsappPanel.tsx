"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Copy, Loader2, Link2, LogOut, QrCode, RefreshCw, RotateCw } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { useT } from "@/i18n/client";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { disconnectAction, reconnectAction, refreshStatusAction, startPairAction, startQrAction } from "./actions";
import { panelMode, rowToState, type WhatsappActionResult, type WhatsappState } from "./types";

/** Passado esse tempo em `connecting` sem novo evento, avisamos que pode ter faltado confirmação. */
const STALE_MS = 180_000;

type Method = "qr" | "pair";
type Live = "pending" | "on" | "off";

function formatPhone(digits: string | null): string {
  return digits ? `+${digits}` : "";
}

export function WhatsappPanel({ configured, initial }: { configured: boolean; initial: WhatsappState }) {
  const t = useT();
  const [state, setState] = useState<WhatsappState>(initial);
  const [method, setMethod] = useState<Method | null>(null);
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<WhatsappActionResult | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const [live, setLive] = useState<Live>("pending");
  const [now, setNow] = useState(() => Date.now());
  const [pending, start] = useTransition();

  // Atualização em tempo real pelo NOSSO banco (Supabase Realtime, protegido por RLS). Não consulta a Orkesio.
  useEffect(() => {
    if (!configured) return;
    const sb = createSupabaseBrowserClient();
    if (!sb) {
      setLive("off");
      return;
    }
    const channel = sb
      .channel("whatsapp-connection")
      .on("postgres_changes", { event: "*", schema: "public", table: "whatsapp_connection" }, (payload) => {
        const row = payload.new as Record<string, unknown> | undefined;
        if (row && Object.keys(row).length > 0) setState(rowToState(row));
      })
      .subscribe((s) => {
        if (s === "SUBSCRIBED") setLive("on");
        else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") setLive("off");
      });
    return () => {
      void sb.removeChannel(channel);
    };
  }, [configured]);

  // Só reavalia o relógio local (sem rede) enquanto conecta, para o aviso de "sem confirmação".
  useEffect(() => {
    if (state.status !== "connecting") return;
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [state.status]);

  if (!configured) return <Alert tone="info">{t("admin.whatsapp.notConfigured")}</Alert>;

  const mode = panelMode(state.status);
  const connecting = mode === "connecting";
  const connected = mode === "connected";
  const hibernated = mode === "reconnect";
  const stale = connecting && state.updatedAt ? now - Date.parse(state.updatedAt) > STALE_MS : false;
  const showMethod: Method = method ?? (state.pairCode ? "pair" : "qr");

  function run(action: () => Promise<WhatsappActionResult>, m?: Method) {
    setResult(null);
    setConfirming(false);
    start(async () => {
      const r = await action();
      setResult(r);
      if (r.state) setState(r.state);
      if (m && (r.ok || r.code === "alreadyActive")) setMethod(m);
    });
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sem permissão de área de transferência: o código continua visível para digitar */
    }
  }

  const busy = pending;
  const statusTone = connected ? "text-rose-deep" : connecting ? "text-espresso" : "text-cocoa";

  return (
    <div className="space-y-6">
      <div className="rounded-media border border-line bg-ivory p-5" aria-live="polite">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-rose-deep">{t("admin.whatsapp.statusLabel")}</p>
        <p className={`mt-1 font-display text-2xl font-semibold ${statusTone}`}>{t(`admin.whatsapp.status.${state.status}`)}</p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-cocoa">{t("admin.whatsapp.inbox")}</dt>
            <dd className="text-espresso">{state.inboxName ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-cocoa">{t("admin.whatsapp.number")}</dt>
            <dd className="text-espresso">{formatPhone(state.phone) || "—"}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-taupe">{live === "on" ? t("admin.whatsapp.liveOn") : live === "off" ? t("admin.whatsapp.liveOff") : t("admin.whatsapp.livePending")}</p>
      </div>

      {state.status === "disconnected" && state.reason && (state.reason === "banned" || state.reason === "plan_limit" || state.reason === "token_expired" || state.reason === "logged_out") && (
        <Alert tone="error">{t(`admin.whatsapp.reason.${state.reason}`)}</Alert>
      )}
      {stale && <Alert tone="info">{t("admin.whatsapp.stale")}</Alert>}
      {result?.code && (
        <Alert tone="error">
          {t(`admin.whatsapp.err.${result.code}`, { seconds: result.retryAfter ?? "" })}
        </Alert>
      )}
      {result?.ok && !result.state && <Alert tone="success">{t("admin.whatsapp.reconnecting")}</Alert>}

      {connecting && (
        <div className="rounded-media border border-rose/40 bg-blush p-5">
          {showMethod === "pair" && state.pairCode ? (
            <div className="space-y-3">
              <p className="text-sm text-cocoa">{t("admin.whatsapp.pairIntro")}</p>
              <div className="flex flex-wrap items-center gap-3">
                <p className="select-all font-display text-4xl font-semibold tracking-[0.2em] text-espresso" aria-label={t("admin.whatsapp.pairCode")}>{state.pairCode}</p>
                <button type="button" className={buttonClass("outline")} onClick={() => copy(state.pairCode as string)}>
                  {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
                  {copied ? t("admin.whatsapp.copied") : t("admin.whatsapp.copy")}
                </button>
              </div>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-cocoa">
                <li>{t("admin.whatsapp.pairStep1")}</li>
                <li>{t("admin.whatsapp.pairStep2")}</li>
                <li>{t("admin.whatsapp.pairStep3")}</li>
              </ol>
            </div>
          ) : state.qrCode ? (
            <div className="space-y-3">
              <p className="text-sm text-cocoa">{t("admin.whatsapp.qrIntro")}</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- data URI temporário, não passa pelo otimizador */}
              <img src={state.qrCode} alt={t("admin.whatsapp.qrAlt")} width={256} height={256} className="h-64 w-64 rounded-field bg-white p-3" />
            </div>
          ) : (
            <p className="flex items-center gap-2 text-sm text-cocoa"><Loader2 size={16} className="animate-spin" aria-hidden />{t("admin.whatsapp.waitingCode")}</p>
          )}
          <p className="mt-3 text-xs text-taupe">{t("admin.whatsapp.waitingScan")}</p>
        </div>
      )}

      {hibernated && <Alert tone="info">{t("admin.whatsapp.hibernatedNotice")}</Alert>}

      {mode === "pair" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => startPairAction(phone), "pair");
            }}
          >
            <TextField
              id="wa-phone"
              label={t("admin.whatsapp.phoneLabel")}
              hint={t("admin.whatsapp.phoneHint")}
              inputMode="tel"
              autoComplete="off"
              placeholder="5511999999999"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={busy || connecting}
            />
            <button type="submit" disabled={busy || connecting || phone.trim().length < 8} className={buttonClass("primary")}>
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Link2 size={16} aria-hidden />}
              {t("admin.whatsapp.pairButton")}
            </button>
          </form>
          <div className="space-y-3">
            <p className="text-sm font-medium text-cocoa">{t("admin.whatsapp.qrTitle")}</p>
            <p className="text-xs text-cocoa/85">{t("admin.whatsapp.qrHint")}</p>
            <button type="button" disabled={busy || connecting} className={buttonClass("outline")} onClick={() => run(startQrAction, "qr")}>
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <QrCode size={16} aria-hidden />}
              {t("admin.whatsapp.qrButton")}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-start gap-3 border-t border-line pt-5">
        {!connecting && (
          <button type="button" disabled={busy} className={buttonClass(hibernated ? "primary" : "outline")} onClick={() => run(reconnectAction)} title={t("admin.whatsapp.reconnectHint")}>
            <RotateCw size={16} aria-hidden />
            {t("admin.whatsapp.reconnect")}
          </button>
        )}
        <button type="button" disabled={busy} className={buttonClass(stale ? "primary" : "outline")} onClick={() => run(refreshStatusAction)}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <RefreshCw size={16} aria-hidden />}
          {t("admin.whatsapp.refresh")}
        </button>
        {(connected || connecting || hibernated) && !confirming && (
          <button type="button" disabled={busy} className={buttonClass("outline")} onClick={() => setConfirming(true)}>
            <LogOut size={16} aria-hidden />
            {t("admin.whatsapp.disconnect")}
          </button>
        )}
      </div>

      {confirming && (
        <div role="alertdialog" aria-labelledby="wa-confirm-title" aria-describedby="wa-confirm-text" className="space-y-3 rounded-media border border-rose-deep/50 bg-rose/10 p-5">
          <p id="wa-confirm-title" className="font-display text-lg font-semibold text-espresso">{t("admin.whatsapp.confirmTitle")}</p>
          <p id="wa-confirm-text" className="text-sm text-cocoa">{t("admin.whatsapp.confirmText")}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={busy} className={buttonClass("primary")} onClick={() => run(() => disconnectAction(true))}>
              {t("admin.whatsapp.confirmYes")}
            </button>
            <button type="button" className={buttonClass("outline")} onClick={() => setConfirming(false)}>{t("admin.whatsapp.cancel")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
