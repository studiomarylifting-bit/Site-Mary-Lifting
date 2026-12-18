import { describe, expect, it } from "vitest";
import { runProductionChecks, summarize } from "@/lib/production-checks";

const good = {
  NEXT_PUBLIC_SITE_URL: "https://marylifting.com.br",
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-aaaaaaaaaaaaaaaaaaaa",
  SUPABASE_SERVICE_ROLE_KEY: "service-key-bbbbbbbbbbbbbbbbbbbb",
  RATE_LIMIT_SALT: "x".repeat(40),
  RATE_LIMIT_IP_HEADER: "x-forwarded-for",
  UAZAPI_BASE_URL: "https://studio.uazapi.com",
  UAZAPI_TOKEN: "token-12345678",
  UAZAPI_STUDIO_PHONE: "5511999999999",
  RESEND_API_KEY: "re_testkey12345",
  EMAIL_FROM: "Studio <contato@studio.example>",
  EMAIL_STUDIO_TO: "mary@studio.example",
  ORKESIO_BASE_URL: "https://orkesio.example",
  ORKESIO_INBOX_ID: "inbox_abc123",
  ORKESIO_INBOX_TOKEN: "acesso_12345678",
  ORKESIO_WEBHOOK_SECRET: "whsec_" + "A".repeat(32),
  GOOGLE_MAPS_API_KEY: "g".repeat(20),
  GOOGLE_PLACE_ID: "p".repeat(20),
  NEXT_PUBLIC_LEGAL_CONTROLLER_NAME: "Mary Lifting",
  NEXT_PUBLIC_LEGAL_CONTROLLER_DOCUMENT: "00.000.000/0001-00",
  NEXT_PUBLIC_LEGAL_PRIVACY_EMAIL: "privacidade@marylifting.com.br",
  NEXT_PUBLIC_LEGAL_DPO_NAME: "Mary",
  NEXT_PUBLIC_LEGAL_RETENTION_INTAKE: "5 anos",
};
const failing = (env: Record<string, string | undefined>) => runProductionChecks(env).filter((c) => c.level === "fail").map((c) => c.id);

describe("production-checks", () => {
  it("ambiente completo não tem falha nem aviso", () => {
    const s = summarize(runProductionChecks(good));
    expect(s.fail).toBe(0);
    expect(s.warn).toBe(0);
  });
  it("ambiente vazio falha nas obrigações e não quebra", () => {
    const f = failing({});
    for (const id of ["site-url", "supabase-url", "supabase-anon", "supabase-service", "rate-salt", "legal-NEXT_PUBLIC_LEGAL_CONTROLLER_NAME"]) {
      expect(f.includes(id)).toBe(true);
    }
  });
  it("recusa localhost, http e barra final no site", () => {
    expect(failing({ ...good, NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }).includes("site-url")).toBe(true);
    expect(failing({ ...good, NEXT_PUBLIC_SITE_URL: "http://marylifting.com.br" }).includes("site-url")).toBe(true);
    expect(failing({ ...good, NEXT_PUBLIC_SITE_URL: "https://marylifting.com.br/loja" }).includes("site-url")).toBe(true);
  });
  it("detecta service role igual à anon e segredo com NEXT_PUBLIC_", () => {
    expect(failing({ ...good, SUPABASE_SERVICE_ROLE_KEY: good.NEXT_PUBLIC_SUPABASE_ANON_KEY }).includes("supabase-keys-differ")).toBe(true);
    expect(failing({ ...good, NEXT_PUBLIC_UAZAPI_TOKEN: "abc" }).includes("no-public-secrets")).toBe(true);
    expect(failing({ ...good, NEXT_PUBLIC_SERVICE_ROLE_KEY: "abc" }).includes("no-public-secrets")).toBe(true);
  });
  it("a chave anon pública NÃO conta como segredo vazado", () => {
    expect(failing(good).includes("no-public-secrets")).toBe(false);
  });
  it("sal curto falha", () => {
    expect(failing({ ...good, RATE_LIMIT_SALT: "curto" }).includes("rate-salt")).toBe(true);
  });
  it("Uazapi: ausente = aviso; parcial = falha; http = falha; telefone ruim = falha", () => {
    const none = { ...good, UAZAPI_BASE_URL: "", UAZAPI_TOKEN: "", UAZAPI_STUDIO_PHONE: "" };
    expect(failing(none).length).toBe(0);
    expect(runProductionChecks(none).some((c) => c.id === "uazapi" && c.level === "warn")).toBe(true);
    expect(failing({ ...good, UAZAPI_TOKEN: "" }).includes("uazapi-complete")).toBe(true);
    expect(failing({ ...good, UAZAPI_BASE_URL: "http://x.uazapi.com" }).includes("uazapi-https")).toBe(true);
    expect(failing({ ...good, UAZAPI_STUDIO_PHONE: "11999999999" }).includes("uazapi-phone")).toBe(true);
  });
  it("dados legais: controlador obrigatório, DPO e retenção só avisam", () => {
    const env = { ...good, NEXT_PUBLIC_LEGAL_DPO_NAME: "", NEXT_PUBLIC_LEGAL_RETENTION_INTAKE: "" };
    expect(summarize(runProductionChecks(env)).fail).toBe(0);
    expect(summarize(runProductionChecks(env)).warn).toBe(2);
    expect(failing({ ...good, NEXT_PUBLIC_LEGAL_PRIVACY_EMAIL: "" }).length).toBe(1);
  });
  it("Resend: sem variáveis só avisa; incompleta ou com chave fora do formato falha", () => {
    const none = { ...good, RESEND_API_KEY: "", EMAIL_FROM: "", EMAIL_STUDIO_TO: "" };
    expect(summarize(runProductionChecks(none)).fail).toBe(0);
    expect(summarize(runProductionChecks(none)).warn).toBe(1);
    expect(failing({ ...good, EMAIL_STUDIO_TO: "" }).includes("resend-complete")).toBe(true);
    expect(failing({ ...good, RESEND_API_KEY: "chave-errada-123" }).includes("resend-key")).toBe(true);
  });
  it("Orkesio: sem variáveis só avisa; incompleta, http ou segredo fora do formato falha", () => {
    const none = { ...good, ORKESIO_BASE_URL: "", ORKESIO_INBOX_ID: "", ORKESIO_INBOX_TOKEN: "", ORKESIO_WEBHOOK_SECRET: "" };
    expect(summarize(runProductionChecks(none)).fail).toBe(0);
    expect(failing({ ...good, ORKESIO_INBOX_ID: "" }).includes("orkesio-complete")).toBe(true);
    expect(failing({ ...good, ORKESIO_BASE_URL: "http://x.example" }).includes("orkesio-https")).toBe(true);
    expect(failing({ ...good, ORKESIO_WEBHOOK_SECRET: "errado" }).includes("orkesio-secret")).toBe(true);
  });
  it("nunca imprime valores", () => {
    const text = JSON.stringify(runProductionChecks({ ...good, SUPABASE_SERVICE_ROLE_KEY: "SEGREDO-123", RATE_LIMIT_SALT: "SAL-SECRETO" }));
    expect(text.includes("SEGREDO-123")).toBe(false);
    expect(text.includes("SAL-SECRETO")).toBe(false);
  });
});
