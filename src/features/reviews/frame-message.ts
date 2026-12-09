/**
 * Validação da mensagem enviada pelo iframe do widget (public/widgets/elfsight-reviews-frame.js).
 * O iframe roda em origem opaca (sandbox sem allow-same-origin), então event.origin é a string "null":
 * a origem sozinha não identifica ninguém. A identificação real é event.source === iframe.contentWindow.
 */
export const FRAME_MESSAGE_TYPE = "ml-reviews-frame";
export const FRAME_MESSAGE_VERSION = 1;
export const FRAME_MIN_HEIGHT = 40;
export const FRAME_MAX_HEIGHT = 3000;
/** Origem de um documento em sandbox sem allow-same-origin. */
export const OPAQUE_ORIGIN = "null";

/** Retorna a altura (px, inteira) se a mensagem tiver exatamente o formato esperado; senão, null. */
export function parseFrameMessage(data: unknown): { height: number } | null {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  if (Object.getPrototypeOf(data) !== Object.prototype) return null;
  const keys = Object.keys(data);
  if (keys.length !== 3 || !keys.includes("type") || !keys.includes("v") || !keys.includes("height")) return null;
  const m = data as { type?: unknown; v?: unknown; height?: unknown };
  if (m.type !== FRAME_MESSAGE_TYPE || m.v !== FRAME_MESSAGE_VERSION) return null;
  if (typeof m.height !== "number" || !Number.isFinite(m.height)) return null;
  if (m.height < FRAME_MIN_HEIGHT) return null;
  // Acima do teto o iframe fica com o teto (e rola por dentro), em vez de crescer sem limite.
  return { height: Math.min(Math.round(m.height), FRAME_MAX_HEIGHT) };
}

/** A mensagem só vale se vier do iframe que nós criamos e da origem opaca esperada. */
export function isTrustedFrameEvent(
  event: { source: unknown; origin: string },
  frameWindow: Window | null | undefined,
): boolean {
  return !!frameWindow && event.source === frameWindow && event.origin === OPAQUE_ORIGIN;
}
