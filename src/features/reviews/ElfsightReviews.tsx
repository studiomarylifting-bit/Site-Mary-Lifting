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

  if (phase === "gate" || phase === "failed") {
    const failed = phase === "failed";
    return (
      <section aria-labelledby="reviews-gate-title" className="rounded-media bg-ivory p-6 shadow-soft md:p-10">
        <h2 id="reviews-gate-title" className="text-2xl">
          {failed ? t("reviews.gateFailedTitle") : t("reviews.gateTitle")}
        </h2>
        <p className="mt-4 max-w-3xl leading-relaxed text-cocoa" role={failed ? "alert" : undefined}>
          {failed ? t("reviews.gateFailedText") : t("reviews.gateText")}{" "}
          {!failed && (
            <Link href="/privacidade#cookies" className="underline underline-offset-4 hover:text-rose-deep">
              {t("reviews.gatePolicy")}
            </Link>
          )}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" onClick={start} className={buttonClass("primary")}>
            {failed ? t("reviews.gateRetry") : t("reviews.gateShow")}
          </button>
          <LinkButton href={mapsUrl} external variant="outline" arrow>{t("reviews.gateMaps")}</LinkButton>
        </div>
      </section>
    );
  }

  return (
    <section aria-label={t("reviews.title")} className="space-y-4">
      <div className="overflow-hidden rounded-media bg-ivory shadow-soft">
        <iframe
          key={attempt}
          ref={frameRef}
          src={FRAME_SRC}
          title={t("reviews.gateFrameTitle")}
          sandbox={FRAME_SANDBOX}
          referrerPolicy="strict-origin-when-cross-origin"
          className="block w-full border-0"
          style={{ height }}
        />
      </div>
      <p aria-live="polite" className="text-xs text-cocoa/85">
        {phase === "loading" ? t("reviews.gateLoading") : t("reviews.gateLoaded")}
      </p>
      <button type="button" onClick={() => setPhase("gate")} className={buttonClass("outline")}>
        {t("reviews.gateHide")}
      </button>
    </section>
  );
}
