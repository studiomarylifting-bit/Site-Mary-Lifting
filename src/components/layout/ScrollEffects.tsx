"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Efeitos de rolagem do site público:
 * - revela os blocos (com atraso escalonado nas grades) quando chegam perto da tela;
 * - mantém a névoa fixa no pé da tela, que some ao chegar no fim da página (para não borrar o rodapé).
 * Tudo é progressivo: sem JavaScript ou com "reduzir movimento", a página aparece normal.
 */
const SKIP_PREFIXES = ["/admin", "/conta"];

function revealUnits(root: Element): Element[] {
  const units: Element[] = [];
  root.querySelectorAll(":scope section > div > *, :scope > div > *").forEach((el) => {
    if (el.matches(".rise, [hidden], script, style")) return;
    const spreads = el.matches("ul, ol") || (getComputedStyle(el).display === "grid" && el.children.length >= 3);
    if (spreads) Array.from(el.children).forEach((c) => units.push(c));
    else units.push(el);
  });
  return units;
}

export function ScrollEffects() {
  const pathname = usePathname();

  // Névoa do pé da tela: opacidade proporcional à distância até o fim da página.
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".bottom-blur");
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const doc = document.documentElement;
      const remaining = doc.scrollHeight - (window.scrollY + window.innerHeight);
      el.style.setProperty("--blur-o", String(Math.max(0, Math.min(1, remaining / 160))));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [pathname]);

  // Revelação dos blocos.
  useEffect(() => {
    if (SKIP_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;
    const main = document.getElementById("conteudo");
    if (!main) return;

    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        visible.forEach((entry, i) => {
          const el = entry.target as HTMLElement;
          el.style.setProperty("--rv-d", `${Math.min(i, 5) * 80}ms`);
          el.setAttribute("data-rv", "1");
          io.unobserve(el);
          const done = () => {
            el.removeAttribute("data-rv");
            el.style.removeProperty("--rv-d");
          };
          el.addEventListener("transitionend", done, { once: true });
          window.setTimeout(done, 1600); // garantia, caso o transitionend não dispare
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );

    const scan = () => {
      const vh = window.innerHeight;
      revealUnits(main).forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        // O que já está na primeira tela fica como está; só o que vem depois é revelado.
        if (el.getBoundingClientRect().top < vh * 0.92) return;
        el.setAttribute("data-rv", "0");
        io.observe(el);
      });
    };

    // Espera a hidratação terminar para não mexer em elementos que o React ainda vai conferir.
    const start = window.setTimeout(scan, 120);
    let timer = 0;
    const mo = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(scan, 150); // conteúdo que chega depois (streaming)
    });
    mo.observe(main, { childList: true, subtree: true });

    return () => {
      window.clearTimeout(start);
      window.clearTimeout(timer);
      mo.disconnect();
      io.disconnect();
      main.querySelectorAll("[data-rv]").forEach((el) => el.removeAttribute("data-rv"));
    };
  }, [pathname]);

  return <div aria-hidden className="bottom-blur" />;
}
