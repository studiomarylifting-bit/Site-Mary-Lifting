import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature, parseWebhookBody } from "@/server/integrations/orkesio/webhook";
import { cleanPhone, normalizeInbox } from "@/server/integrations/orkesio/inbox";

const KEY = Buffer.from("chave-de-teste-com-32-bytes-ok!!");
const SECRET = `whsec_${KEY.toString("base64")}`;
const NOW = 1_800_000_000;
const sign = (id: string, ts: number, body: string, key = KEY) => `v1,${createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64")}`;
const BODY = '{"a":1}';
const base = { id: "evt_ABCDEFGHIJ0123456789abcdef", timestamp: String(NOW), body: BODY, secret: SECRET, nowSeconds: NOW };

describe("webhook Orkesio: assinatura", () => {
  it("aceita assinatura válida", () => {
    expect(verifyWebhookSignature({ ...base, signature: sign(base.id, NOW, BODY) })).toBe("ok");
  });
  it("aceita se uma das várias assinaturas v1 for válida", () => {
    expect(verifyWebhookSignature({ ...base, signature: `v1,AAAA ${sign(base.id, NOW, BODY)}` })).toBe("ok");
  });
  it("rejeita corpo adulterado, segredo errado e id diferente", () => {
    const sig = sign(base.id, NOW, BODY);
    expect(verifyWebhookSignature({ ...base, body: '{"a":2}', signature: sig })).toBe("bad_signature");
    expect(verifyWebhookSignature({ ...base, signature: sign(base.id, NOW, BODY, Buffer.from("outra-chave-completamente-difer")) })).toBe("bad_signature");
    expect(verifyWebhookSignature({ ...base, id: "evt_outroidoutroidoutro", signature: sig })).toBe("bad_signature");
  });
  it("rejeita cabeçalhos ausentes ou malformados", () => {
    expect(verifyWebhookSignature({ ...base, signature: null })).toBe("bad_headers");
    expect(verifyWebhookSignature({ ...base, id: null, signature: "v1,x" })).toBe("bad_headers");
    expect(verifyWebhookSignature({ ...base, timestamp: "abc", signature: "v1,x" })).toBe("bad_headers");
    expect(verifyWebhookSignature({ ...base, signature: "v2,abc" })).toBe("bad_signature");
  });
  it("rejeita entrega antiga ou com relógio no futuro", () => {
    const old = NOW - 301;
    expect(verifyWebhookSignature({ ...base, timestamp: String(old), signature: sign(base.id, old, BODY) })).toBe("stale");
    const fut = NOW + 301;
    expect(verifyWebhookSignature({ ...base, timestamp: String(fut), signature: sign(base.id, fut, BODY) })).toBe("stale");
  });
});

const evt = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    id: "evt_ABCDEFGHIJ0123456789abcdef",
    type: "inbox.status",
    created_at: "2026-12-17T12:00:00Z",
    inbox: { id: "inbox_abc123", name: "Studio", phone: "5511999999999", channel: "whatsapp" },
    data: { status: "connected" },
    ...over,
  });

describe("webhook Orkesio: corpo", () => {
  it("interpreta inbox.status", () => {
    const r = parseWebhookBody(evt());
    expect(r.kind).toBe("inbox_status");
    if (r.kind === "inbox_status") {
      expect(r.event.inboxId).toBe("inbox_abc123");
      expect(r.event.snapshot.status).toBe("connected");
      expect(r.event.snapshot.phone).toBe("5511999999999");
      expect(r.event.snapshot.name).toBe("Studio");
    }
  });
  it("ignora outros tipos e recusa corpo inválido", () => {
    expect(parseWebhookBody(evt({ type: "message.received" })).kind).toBe("ignored");
    expect(parseWebhookBody("não é json").kind).toBe("invalid");
    expect(parseWebhookBody(evt({ id: "x" })).kind).toBe("invalid");
    expect(parseWebhookBody(evt({ created_at: "ontem" })).kind).toBe("invalid");
  });
  it("hibernated é um status conhecido e é aplicado", () => {
    const r = parseWebhookBody(evt({ data: { status: "hibernated" } }));
    expect(r.kind === "inbox_status" && r.event.snapshot.status).toBe("hibernated");
  });
});

describe("webhook Orkesio: status desconhecido", () => {
  // O estado anterior (connected / disconnected / connecting) não muda: o parser nem produz um snapshot gravável.
  for (const previous of ["connected", "disconnected", "connecting"]) {
    it(`status novo após ${previous} não gera estado a gravar`, () => {
      const r = parseWebhookBody(evt({ data: { status: "algo-novo", previous } }));
      expect(r).toEqual({ kind: "unknown_status", rawStatus: "algo-novo" });
    });
  }
  it("status ausente ou com texto estranho vira unknown_status sem repassar o texto", () => {
    expect(parseWebhookBody(evt({ data: {} }))).toEqual({ kind: "unknown_status", rawStatus: null });
    expect(parseWebhookBody(evt({ data: { status: "<script>x</script>" } }))).toEqual({ kind: "unknown_status", rawStatus: null });
  });
  it("não vaza QR nem código do evento desconhecido", () => {
    const r = parseWebhookBody(evt({ data: { status: "algo", qr_code: "data:image/png;base64,AAAA", pair_code: "ABCD-1234" } }));
    expect(JSON.stringify(r)).not.toMatch(/AAAA|ABCD-1234/);
  });
});

describe("inbox: normalização", () => {
  const png = "data:image/png;base64,iVBORw0KGgo=";
  it("mantém QR e código só enquanto conectando", () => {
    expect(normalizeInbox({ status: "connecting", qr_code: png, pair_code: "ABCD-1234" })).toMatchObject({ qrCode: png, pairCode: "ABCD-1234" });
    expect(normalizeInbox({ status: "connected", qr_code: png, pair_code: "ABCD-1234" })).toMatchObject({ qrCode: null, pairCode: null });
  });
  it("descarta QR fora do formato (ex.: SVG/script) e telefone inválido", () => {
    expect(normalizeInbox({ status: "connecting", qr_code: "javascript:alert(1)" }).qrCode).toBeNull();
    expect(normalizeInbox({ status: "connecting", qr_code: "data:image/svg+xml;base64,AAAA" }).qrCode).toBeNull();
    expect(normalizeInbox({ phone: "abc" }).phone).toBeNull();
  });
});

describe("cleanPhone", () => {
  it("aceita qualquer número internacional, com ou sem máscara", () => {
    expect(cleanPhone("+55 (11) 99999-9999")).toBe("5511999999999");
    expect(cleanPhone("351912345678")).toBe("351912345678");
    expect(cleanPhone("12025550123")).toBe("12025550123");
  });
  it("recusa curto, longo e letras", () => {
    expect(cleanPhone("1234567")).toBeNull();
    expect(cleanPhone("1".repeat(16))).toBeNull();
    expect(cleanPhone("11 9999x9999")).toBeNull();
  });
});
