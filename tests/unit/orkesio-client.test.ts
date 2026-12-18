import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { orkesioRequest } from "@/server/integrations/orkesio/client";

function setEnv() {
  vi.stubEnv("ORKESIO_BASE_URL", "https://orkesio.example/");
  vi.stubEnv("ORKESIO_INBOX_ID", "inbox_abc123");
  vi.stubEnv("ORKESIO_INBOX_TOKEN", "acesso_12345678");
}

describe("cliente Orkesio", () => {
  beforeEach(() => vi.unstubAllEnvs());
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sem configuração não faz rede", async () => {
    vi.stubEnv("ORKESIO_BASE_URL", "");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await orkesioRequest("GET", "/inbox/status")).toEqual({ ok: false, reason: "not_configured" });
    expect(f).toHaveBeenCalledTimes(0);
  });

  it("envia token e inboxid (nunca Bearer) e não manda admintoken", async () => {
    setEnv();
    const f = vi.fn(async () => new Response(JSON.stringify({ status: "connected" }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const r = await orkesioRequest("GET", "/inbox/status");
    expect(r.ok).toBe(true);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://orkesio.example/inbox/status");
    const h = init.headers as Record<string, string>;
    expect(h.token).toBe("acesso_12345678");
    expect(h.inboxid).toBe("inbox_abc123");
    expect(Object.keys(h).some((k) => /authorization|admintoken/i.test(k))).toBe(false);
  });

  it("mapeia erro HTTP para o código estável e Retry-After", async () => {
    setEnv();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "inbox_limit_reached", message: "x" }), { status: 429, headers: { "retry-after": "20" } })));
    expect(await orkesioRequest("POST", "/inbox/connect", {})).toEqual({ ok: false, reason: "http_error", status: 429, code: "inbox_limit_reached", retryAfter: 20 });
  });

  it("falha de rede vira network", async () => {
    setEnv();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fail"); }));
    expect(await orkesioRequest("GET", "/inbox/status")).toEqual({ ok: false, reason: "network" });
  });
});
