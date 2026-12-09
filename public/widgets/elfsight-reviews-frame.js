/*
 * Roda dentro do iframe isolado. Mede a altura do widget e avisa a página (/avaliacoes).
 * Formato da mensagem (validado de forma estrita pelo receptor, ver src/features/reviews/frame-message.ts):
 *   { type: "ml-reviews-frame", v: 1, height: <número> }
 * Só envia depois que o widget desenhou conteúdo (altura >= 40), o que a página usa como "carregou".
 * O destino é a nossa própria origem (location.origin: a URL deste arquivo), nunca "*".
 */
(function () {
  "use strict";
  var root = document.getElementById("ml-root");
  if (!root || typeof ResizeObserver === "undefined") return;
  var last = -1;
  var scheduled = false;

  function send() {
    scheduled = false;
    var h = Math.ceil(root.getBoundingClientRect().height);
    if (h < 40 || h === last) return;
    last = h;
    try {
      window.parent.postMessage({ type: "ml-reviews-frame", v: 1, height: h }, location.origin);
    } catch (e) {
      /* sem pai (aberto direto): nada a fazer */
    }
  }

  new ResizeObserver(function () {
    if (!scheduled) {
      scheduled = true;
      window.requestAnimationFrame(send);
    }
  }).observe(root);
})();
