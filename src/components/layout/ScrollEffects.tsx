"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { startBottomBlur, startReveal } from "@/lib/scroll-effects";

/**
 * Efeitos de rolagem do site público: revelação dos blocos e névoa fixa no pé da tela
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
    if (SKIP_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;
    const main = document.getElementById("conteudo");
    return main ? startReveal(main) : undefined;
  }, [pathname]);

  return <div aria-hidden className="bottom-blur" />;
}
