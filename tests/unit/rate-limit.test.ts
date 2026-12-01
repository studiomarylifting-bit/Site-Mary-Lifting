import { describe, expect, it, vi } from "vitest";
import { getClientIp, hashIdentifier, pickClientIp, RULES } from "@/lib/security/rate-limit";

describe("rate limit helpers", () => {
  it("extrai o primeiro IP de x-forwarded-for", () => {
    const h = new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" });
    expect(getClientIp(h)).toBe("203.0.113.9");
    expect(getClientIp(new Headers())).toBe("unknown");
  });

  it("só confia no cabeçalho escolhido e só aceita formato de IP", () => {
    const h = new Headers({ "x-forwarded-for": "1.1.1.1", "cf-connecting-ip": "203.0.113.7", "x-real-ip": "198.51.100.2" });
    expect(pickClientIp(h, "cf-connecting-ip")).toBe("203.0.113.7");
    expect(pickClientIp(h, "x-real-ip")).toBe("198.51.100.2");
    expect(pickClientIp(h)).toBe("1.1.1.1");
    expect(pickClientIp(new Headers({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1");
    expect(pickClientIp(new Headers({ "x-forwarded-for": "<script>alert(1)</script>" }))).toBe("unknown");
    expect(pickClientIp(new Headers({ "x-forwarded-for": "a".repeat(200) }))).toBe("unknown");
  });

  it("hash do identificador é estável, salgado e não contém o IP", () => {
    vi.stubEnv("RATE_LIMIT_SALT", "sal-a");
    const a = hashIdentifier("203.0.113.9");
    expect(a).toBe(hashIdentifier("203.0.113.9"));
    expect(a).not.toContain("203");
    expect(a).toHaveLength(32);
    vi.stubEnv("RATE_LIMIT_SALT", "sal-b");
    expect(hashIdentifier("203.0.113.9")).not.toBe(a);
  });

  it("regras definem limites positivos", () => {
    for (const r of Object.values(RULES)) {
      expect(r.max).toBeGreaterThan(0);
      expect(r.windowSeconds).toBeGreaterThan(0);
    }
  });
});
