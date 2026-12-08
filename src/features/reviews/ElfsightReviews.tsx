"use client";

import { useEffect } from "react";

/** Widget de avaliações do Google (Elfsight). O ID não é segredo: é o identificador público do widget. */
const WIDGET_ID = "f375ab75-8c3a-49a9-92c9-e1d76e8835f1";
const SCRIPT_SRC = "https://elfsightcdn.com/platform.js";

/**
 * Carrega o script da Elfsight e renderiza o widget (carregamento preguiçoso, só quando aparece na tela).
 * O script é reinserido a cada visita à página, para o widget também aparecer após navegação interna do site.
 */
export function ElfsightReviews({ label }: { label: string }) {
  useEffect(() => {
    document.querySelectorAll(`script[src="${SCRIPT_SRC}"]`).forEach((s) => s.remove());
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    document.body.appendChild(script);
    return () => script.remove();
  }, []);

  return (
    <section aria-label={label} className="min-h-[24rem]">
      <div className={`elfsight-app-${WIDGET_ID}`} data-elfsight-app-lazy />
    </section>
  );
}
