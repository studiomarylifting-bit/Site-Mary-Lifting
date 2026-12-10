"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { buttonClass, LinkButton } from "@/components/ui/Button";
import { useT } from "@/i18n/client";
import { isTrustedFrameEvent, parseFrameMessage } from "./frame-message";

/** Documento estático isolado (public/widgets). Só é aberto depois do clique do visitante. */
const FRAME_SRC = "/widgets/elfsight-reviews.html";
/**
 * Sem allow-same-origin: o conteúdo da Elfsight roda em origem opaca e não alcança cookies, DOM nem rotas do site.
 * allow-popups + allow-popups-to-escape-sandbox: os links do widget (perfil do autor, "ver no Google") abrem em
 * nova aba, e a aba aberta precisa sair do sandbox, senão as páginas do Google não funcionam. Nada além disso.
 */
const FRAME_SANDBOX = "allow-scripts allow-popups allow-popups-to-escape-sandbox";
const LOAD_TIMEOUT_MS = 10_000;
const INITIAL_HEIGHT = 160;

type Phase = "gate" | "loading" | "ready" | "failed";

/**
 * Avaliações do Google via Elfsight, carregadas somente após o clique. A escolha NÃO é memorizada:
 * sair da página (ou "Ocultar") destrói o iframe, e cada visita pede um novo clique.
 */
export function ElfsightReviews({ mapsUrl }: { mapsUrl: string }) {
  const t = useT();
  const [phase, setPhase] = useState<Phase>("gate");
  const [attempt, setAttempt] = useState(0);
  const [height, setHeight] = useState(INITIAL_HEIGHT);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const start = useCallback(() => {
    setHeight(INITIAL_HEIGHT);
    setAttempt((n) => n + 1);
    setPhase("loading");
  }, []);

  useEffect(() => {
    if (phase !== "loading" && phase !== "ready") return;

    const onMessage = (event: MessageEvent) => {
      if (!isTrustedFrameEvent(event, frameRef.current?.contentWindow)) return;
      const msg = parseFrameMessage(event.data);
      if (!msg) return;
      setHeight(msg.height);
      setPhase("ready");
    };
    window.addEventListener("message", onMessage);

    // Sem sinal de vida do widget: bloqueador de anúncios, rede ou serviço fora do ar.
    const timer = phase === "loading" ? window.setTimeout(() => setPhase("failed"), LOAD_TIMEOUT_MS) : undefined;

    return () => {
      window.removeEventListener("message", onMessage);
      if (timer) window.clearTimeout(timer);
    };
  }, [phase, attempt]);

  // Casca visual comum: fundo e borda seguem os tokens do tema (claro: off-white; escuro: grafite).
  const shell = "rounded-media border border-line bg-ivory";

  if (phase === "gate" || phase === "failed") {
    const failed = phase === "failed";
    return (
      <section aria-labelledby="reviews-gate-title" className={`${shell} rise mx-auto max-w-5xl px-6 py-10 sm:px-10 md:px-16 md:py-16`}>
        <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <p className="chip">{t("reviews.gateBadge")}</p>
          <h2 id="reviews-gate-title" className="mt-6 text-3xl md:text-4xl">
            {failed ? t("reviews.gateFailedTitle") : t("reviews.gateTitle")}
          </h2>
          <p className="mt-5 leading-relaxed text-cocoa" role={failed ? "alert" : undefined}>
            {failed ? t("reviews.gateFailedText") : t("reviews.gateText")}{" "}
            {!failed && (
              <Link href="/privacidade#cookies" className="underline underline-offset-4 hover:text-rose-deep">
                {t("reviews.gatePolicy")}
              </Link>
            )}
          </p>
          <div className="mt-9 flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:items-center">
            <button type="button" onClick={start} className={buttonClass("primary")}>
              {failed ? t("reviews.gateRetry") : t("reviews.gateShow")}
            </button>
            <LinkButton href={mapsUrl} external variant="outline" arrow>{t("reviews.gateMaps")}</LinkButton>
          </div>
          {!failed && (
            <div className="mt-5">
              <LinkButton href="/" variant="text">{t("reviews.gateContinue")}</LinkButton>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section aria-label={t("reviews.title")} className="space-y-4">
      {/* Moldura na cor do tema (Blush + borda Rosewood). O iframe é transparente: se aparecer branco, é o fundo do
          próprio widget (painel da Elfsight > Background), que o site não alcança por estar isolado. */}
      <div className="rise relative overflow-hidden rounded-media border border-rose/40 bg-blush p-1.5 shadow-lift sm:p-2">
        {phase === "loading" && <div aria-hidden className="skeleton absolute inset-1.5 z-10 rounded-card sm:inset-2" />}
        <iframe
          key={attempt}
          ref={frameRef}
          src={FRAME_SRC}
          title={t("reviews.gateFrameTitle")}
          sandbox={FRAME_SANDBOX}
          referrerPolicy="strict-origin-when-cross-origin"
          className="block w-full rounded-card border-0 transition-opacity duration-700"
          style={{ height, opacity: phase === "ready" ? 1 : 0 }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-2">
        <p aria-live="polite" className="text-xs text-taupe">
          {phase === "loading" ? t("reviews.gateLoading") : t("reviews.gateLoaded")}
        </p>
        <button type="button" onClick={() => setPhase("gate")} className={buttonClass("outline", "min-h-11 px-5 py-2.5")}>
          {t("reviews.gateHide")}
        </button>
      </div>
    </section>
  );
}
