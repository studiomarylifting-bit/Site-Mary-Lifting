/**
 * Efeitos de rolagem em DOM puro (sem React), para poderem ser testados num navegador de verdade.
 * Usados por src/components/layout/ScrollEffects.tsx.
 */

/** Blocos que entram com o efeito: filhos do container de cada seção; em grades e listas, cada item. */
export function revealUnits(root: Element): Element[] {
  const units: Element[] = [];
  root.querySelectorAll(":scope section > div > *, :scope > div > *").forEach((el) => {
    if (el.matches(".rise, [hidden], script, style")) return;
    const spreads = el.matches("ul, ol") || (getComputedStyle(el).display === "grid" && el.children.length >= 3);
    if (spreads) Array.from(el.children).forEach((c) => units.push(c));
    else units.push(el);
  });
  return units;
}

/** Esconde o que está abaixo da primeira tela e o revela (com atraso escalonado) ao se aproximar. */
export function startReveal(main: HTMLElement): () => void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) return () => {};

  const seen = new WeakSet<Element>();
  const io = new IntersectionObserver(
    (entries) => {
      const visible = entries.filter((e) => e.isIntersecting);
      visible.forEach((entry, i) => {
        const el = entry.target as HTMLElement;
        io.unobserve(el);
        el.style.setProperty("--rv-d", `${Math.min(i, 5) * 90}ms`);
        el.setAttribute("data-rv", "1");
        window.setTimeout(() => {
          el.removeAttribute("data-rv");
          el.style.removeProperty("--rv-d");
        }, 1500 + Math.min(i, 5) * 90);
      });
    },
    { rootMargin: "0px 0px -6% 0px", threshold: 0.05 },
  );

  const scan = () => {
    const vh = window.innerHeight;
    revealUnits(main).forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      // O que já está na primeira tela fica como está.
      if (el.getBoundingClientRect().top < vh * 0.9) return;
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
}

/** Névoa do pé da tela: opacidade proporcional à distância até o fim da página. */
export function startBottomBlur(el: HTMLElement): () => void {
  let frame = 0;
  const update = () => {
    frame = 0;
    const remaining = document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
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
}

/** Brilho que segue o ponteiro nos elementos .spot (mouse e toque). Uma escuta só, delegada ao documento. */
export function startSpotlight(): () => void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  let active: HTMLElement | null = null;
  const move = (e: PointerEvent) => {
    const el = (e.target as Element | null)?.closest<HTMLElement>(".spot");
    if (active && active !== el) active.removeAttribute("data-spot");
    active = el ?? null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
    if (e.pointerType !== "mouse") el.setAttribute("data-spot", "on");
  };
  const end = () => {
    active?.removeAttribute("data-spot");
    active = null;
  };
  document.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("pointerdown", move, { passive: true });
  document.addEventListener("pointerup", end, { passive: true });
  document.addEventListener("pointercancel", end, { passive: true });
  return () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerdown", move);
    document.removeEventListener("pointerup", end);
    document.removeEventListener("pointercancel", end);
  };
}

/** Parallax leve: [data-parallax="0.12"] desloca o elemento na vertical conforme a rolagem. Só dentro da tela. */
export function startParallax(root: ParentNode = document): () => void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const items = Array.from(root.querySelectorAll<HTMLElement>("[data-parallax]"));
  if (!items.length) return () => {};
  let frame = 0;
  const update = () => {
    frame = 0;
    const vh = window.innerHeight;
    for (const el of items) {
      const r = el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) continue;
      const rate = Number(el.dataset.parallax) || 0;
      const offset = (r.top + r.height / 2 - vh / 2) * rate * -1;
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    }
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
    items.forEach((el) => el.style.removeProperty("transform"));
  };
}

/** Barra de progresso de leitura (0 a 1) no elemento dado. */
export function startProgress(el: HTMLElement): () => void {
  let frame = 0;
  const update = () => {
    frame = 0;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    el.style.setProperty("--p", String(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0));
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
}
