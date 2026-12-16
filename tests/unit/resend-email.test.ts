import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail, sendEmailToStudio } from "@/server/integrations/resend/client";
import { buildIntakeReceiptEmail, buildPrivacyReceiptEmail, buildStudioEmail, escapeHtml } from "@/server/integrations/resend/templates";
import { getResendEnv } from "@/lib/env";

const KEY = "re_testkey12345";

function setEnv(over: Record<string, string> = {}) {
  vi.stubEnv("RESEND_API_KEY", over.RESEND_API_KEY ?? KEY);
  vi.stubEnv("EMAIL_FROM", over.EMAIL_FROM ?? "Studio Mary Lifting <contato@studio.example>");
  vi.stubEnv("EMAIL_STUDIO_TO", over.EMAIL_STUDIO_TO ?? "mary@studio.example, outra@studio.example");
  vi.stubEnv("EMAIL_REPLY_TO", over.EMAIL_REPLY_TO ?? "");
}

describe("getResendEnv", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("null sem chave ou remetente", () => {
    setEnv({ RESEND_API_KEY: "" });
    expect(getResendEnv()).toBeNull();
    setEnv({ EMAIL_FROM: "" });
    expect(getResendEnv()).toBeNull();
  });
  it("recusa chave fora do formato re_ e remetente inválido", () => {
    setEnv({ RESEND_API_KEY: "abc123456789" });
    expect(getResendEnv()).toBeNull();
    setEnv({ EMAIL_FROM: "isso não é e-mail" });
    expect(getResendEnv()).toBeNull();
  });
  it("aceita 'Nome <email>' e filtra destinatários inválidos", () => {
    setEnv({ EMAIL_STUDIO_TO: "mary@studio.example, lixo, outra@studio.example" });
    expect(getResendEnv()?.studioTo).toEqual(["mary@studio.example", "outra@studio.example"]);
  });
});

describe("sendEmail", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("não chama a rede sem configuração", async () => {
    setEnv({ RESEND_API_KEY: "" });
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await sendEmail({ to: "a@b.co", subject: "s", html: "h", text: "t" })).toEqual({ ok: false, reason: "not_configured" });
    expect(f).not.toHaveBeenCalled();
  });

  it("envia com Bearer, Idempotency-Key e corpo correto", async () => {
    setEnv();
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: "abc" }) });
    vi.stubGlobal("fetch", f);
    const r = await sendEmail({ to: "cliente@x.co", subject: "Assunto", html: "<p>oi</p>", text: "oi", idempotencyKey: "k1" });
    expect(r).toEqual({ ok: true, id: "abc" });
    const [url, init] = f.mock.calls[0] as [string, { headers: Record<string, string>; body: string }];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(init.headers["Idempotency-Key"]).toBe("k1");
    const body = JSON.parse(init.body);
    expect(body.to).toEqual(["cliente@x.co"]);
    expect(body.from).toContain("contato@studio.example");
  });

  it("não reintenta 4xx", async () => {
    setEnv();
    const f = vi.fn().mockResolvedValue({ ok: false, status: 422, json: async () => ({}) });
    vi.stubGlobal("fetch", f);
    expect(await sendEmail({ to: "a@b.co", subject: "s", html: "h", text: "t" })).toEqual({ ok: false, reason: "http_error", status: 422 });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("sem EMAIL_STUDIO_TO o aviso interno não sai", async () => {
    setEnv({ EMAIL_STUDIO_TO: "" });
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await sendEmailToStudio({ subject: "s", html: "h", text: "t" })).toEqual({ ok: false, reason: "no_recipient" });
    expect(f).not.toHaveBeenCalled();
  });
});

describe("templates", () => {
  it("escapa HTML", () => {
    expect(escapeHtml(`<script>"x"&'y'</script>`)).toBe("&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;");
  });
  it("aviso ao Studio é minimizado e aponta para o painel", () => {
    for (const k of ["intake_submitted", "feedback_new", "privacy_request_new"] as const) {
      const m = buildStudioEmail(k, "https://site.example");
      expect(m.text).toContain("https://site.example/admin");
      expect(m.html).not.toMatch(/@|telefone|alerg/i);
    }
  });
  it("recibos não carregam dados da pessoa", () => {
    expect(buildPrivacyReceiptEmail("deletion").text).toContain("exclusão de dados");
    expect(buildPrivacyReceiptEmail("tipo-desconhecido").text).toContain("sua solicitação");
    expect(buildIntakeReceiptEmail().html).not.toMatch(/alerg|medic/i);
  });
});
