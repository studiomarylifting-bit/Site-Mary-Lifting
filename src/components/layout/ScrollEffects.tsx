"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { startBottomBlur, startParallax, startProgress, startReveal, startSpotlight } from "@/lib/scroll-effects";

/**
 * Efeitos de rolagem do site público: revelação dos blocos, névoa fixa no pé da tela, barra de progresso, parallax e brilho que segue o ponteiro
 * (a lógica está em src/lib/scroll-effects.ts). Sem JavaScript ou com "reduzir movimento",
 * a página aparece normal. Não se aplica a /admin e /conta.
 */
const SKIP_PREFIXES = ["/admin", "/conta"];

export function ScrollEffects() {
  const pathname = usePathname();

  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".bottom-blur");
    return el ? startBottomBlur(el) : undefined;
  }, [pathname]);

  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".scroll-progress");
    return el ? startProgress(el) : undefined;
  }, [pathname]);

  useEffect(() => startSpotlight(), []);

  useEffect(() => {
    // Espera a hidratação e o primeiro layout antes de medir.
    let stop: (() => void) | undefined;
    const id = window.setTimeout(() => (stop = startParallax(document.getElementById("conteudo") ?? document)), 150);
    return () => {
      window.clearTimeout(id);
      stop?.();
    };
  }, [pathname]);

  useEffect(() => {
    if (SKIP_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;
    const main = document.getElementById("conteudo");
    return main ? startReveal(main) : undefined;
  }, [pathname]);

  return (
    <>
      <div aria-hidden className="scroll-progress" />
      <div aria-hidden className="bottom-blur" />
    </>
  );
}
