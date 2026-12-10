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
// Altura inicial próxima à do widget carregado (ele informa a altura real depois), para a página não "pular".
const INITIAL_HEIGHT = 560;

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

  if (phase === "gate" || phase === "failed") {
    const failed = phase === "failed";
    return (
      <section
        aria-labelledby="reviews-gate-title"
        className="rise relative isolate mx-auto grid min-h-[36rem] w-full place-items-center overflow-hidden rounded-media border border-rose/40 bg-blush md:min-h-[40rem]"
      >
        {/* Prévia desfocada: só formas decorativas (nenhuma avaliação, nome ou nota inventados) e nada de rede.
            O widget real só é carregado depois do clique. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 grid select-none grid-cols-1 gap-4 p-4 opacity-80 blur-md sm:grid-cols-2 lg:grid-cols-4 md:p-6">
          {Array.from({ length: 8 }).map((_, n) => (
            <div key={n} className="space-y-4 rounded-card bg-ivory p-5">
              <div className="flex gap-1">{Array.from({ length: 5 }).map((__, k) => <span key={k} className="h-4 w-4 rounded-sm bg-rose" />)}</div>
              <div className="space-y-2">
                <span className="block h-3 w-full rounded-full bg-nude" />
                <span className="block h-3 w-5/6 rounded-full bg-nude" />
                <span className="block h-3 w-2/3 rounded-full bg-nude" />
              </div>
              <div className="flex items-center gap-3">
                <span className="h-9 w-9 rounded-full bg-sand" />
                <span className="block h-3 w-24 rounded-full bg-nude" />
              </div>
            </div>
          ))}
        </div>
        <div aria-hidden className="absolute inset-0 -z-10 bg-cream/40 backdrop-blur-sm" />

        <div className="relative mx-4 my-8 flex max-w-2xl flex-col items-center rounded-media border border-line bg-ivory/80 px-6 py-9 text-center shadow-lift backdrop-blur-xl sm:px-10 md:py-12">
          <p className="chip">{t("reviews.gateBadge")}</p>
          <h2 id="reviews-gate-title" className="mt-5 text-3xl md:text-4xl">
            {failed ? t("reviews.gateFailedTitle") : t("reviews.gateTitle")}
          </h2>
          <p className="mt-4 leading-relaxed text-cocoa" role={failed ? "alert" : undefined}>
            {failed ? t("reviews.gateFailedText") : t("reviews.gateText")}{" "}
            {!failed && (
              <Link href="/privacidade#cookies" className="underline underline-offset-4 hover:text-rose-deep">
                {t("reviews.gatePolicy")}
              </Link>
            )}
          </p>
          <div className="mt-8 flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:items-center">
            <button type="button" onClick={start} className={buttonClass("primary")}>
              {failed ? t("reviews.gateRetry") : t("reviews.gateShow")}
            </button>
            {/* Se o serviço falhar, o caminho alternativo (Google Maps) volta a aparecer. */}
            {failed && <LinkButton href={mapsUrl} external variant="outline" arrow>{t("reviews.gateMaps")}</LinkButton>}
          </div>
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
