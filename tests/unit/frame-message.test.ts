import { describe, expect, it } from "vitest";
import { FRAME_MAX_HEIGHT, isTrustedFrameEvent, parseFrameMessage } from "@/features/reviews/frame-message";

const ok = { type: "ml-reviews-frame", v: 1, height: 420 };

describe("mensagem do iframe do widget", () => {
  it("aceita o formato exato e arredonda a altura", () => {
    expect(parseFrameMessage(ok)).toEqual({ height: 420 });
    expect(parseFrameMessage({ ...ok, height: 420.6 })).toEqual({ height: 421 });
  });

  it("limita a altura máxima e rejeita a mínima", () => {
    expect(parseFrameMessage({ ...ok, height: 99999 })).toEqual({ height: FRAME_MAX_HEIGHT });
    expect(parseFrameMessage({ ...ok, height: 39 })).toBeNull();
    expect(parseFrameMessage({ ...ok, height: 0 })).toBeNull();
    expect(parseFrameMessage({ ...ok, height: -500 })).toBeNull();
  });

  it("rejeita altura que não é número finito", () => {
    for (const height of [NaN, Infinity, -Infinity, "420", null, undefined, {}, [420], true]) {
      expect(parseFrameMessage({ ...ok, height })).toBeNull();
    }
  });

  it("rejeita tipo, versão, chaves a mais ou a menos e formatos estranhos", () => {
    expect(parseFrameMessage({ ...ok, type: "outro" })).toBeNull();
    expect(parseFrameMessage({ ...ok, v: 2 })).toBeNull();
    expect(parseFrameMessage({ ...ok, v: "1" })).toBeNull();
    expect(parseFrameMessage({ ...ok, extra: 1 })).toBeNull();
    expect(parseFrameMessage({ type: ok.type, height: 420 })).toBeNull();
    for (const bad of [null, undefined, "texto", 42, [], [ok], () => ok, new Date(), Object.create(null)]) {
      expect(parseFrameMessage(bad)).toBeNull();
    }
  });

  it("só confia em quem veio do iframe nosso e da origem opaca", () => {
    const frame = {} as Window;
    const other = {} as Window;
    expect(isTrustedFrameEvent({ source: frame, origin: "null" }, frame)).toBe(true);
    expect(isTrustedFrameEvent({ source: other, origin: "null" }, frame)).toBe(false); // outra janela
    expect(isTrustedFrameEvent({ source: frame, origin: "https://evil.example" }, frame)).toBe(false);
    expect(isTrustedFrameEvent({ source: frame, origin: "https://site.example" }, frame)).toBe(false); // nem a nossa origem vale
    expect(isTrustedFrameEvent({ source: null, origin: "null" }, frame)).toBe(false);
    expect(isTrustedFrameEvent({ source: frame, origin: "null" }, null)).toBe(false); // iframe já removido
    expect(isTrustedFrameEvent({ source: frame, origin: "null" }, undefined)).toBe(false);
  });
});
