import { describe, expect, it } from "vitest";
import { bookingSchema, bookingStatusSchema } from "@/lib/validation/schemas";
import { buildBookingReceiptEmail, buildStudioEmail } from "@/server/integrations/resend/templates";
import { buildNotificationText } from "@/server/integrations/uazapi/messages";
import { usesEmail, usesWhatsapp } from "@/server/services/notification-channels";

const base = { name: "Maria Silva", email: "MARIA@exemplo.com ", phone: "(11) 99999-9999", contactConsent: true as const };
const parse = (over: Record<string, unknown> = {}) => bookingSchema.safeParse({ ...base, ...over });

describe("bookingSchema", () => {
  it("aceita o mínimo e normaliza e-mail, telefone e vazios", () => {
    const r = parse();
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.email).toBe("maria@exemplo.com");
      expect(r.data.phone).toBe("5511999999999");
      expect(r.data.procedureSlug).toBeNull();
            expect(r.data.notes).toBeNull();
    }
  });
  it("aceita procedimento, horário escolhido e observações", () => {
    const id = "123e4567-e89b-42d3-a456-426614174000";
    const r = parse({ procedureSlug: "volume-egipcio", slotId: id, notes: "  prefiro depois das 15h  " });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.procedureSlug).toBe("volume-egipcio");
      expect(r.data.slotId).toBe(id);
      expect(r.data.notes).toBe("prefiro depois das 15h");
    }
  });
  it("campos vazios do formulário viram nulos", () => {
    const r = parse({ procedureSlug: "", slotId: "", notes: "" });
    expect(r.success && r.data.procedureSlug === null && r.data.slotId === null && r.data.notes === null).toBe(true);
  });
  it("recusa horário e procedimento inválidos", () => {
    expect(parse({ slotId: "x; drop table" }).success).toBe(false);
    expect(parse({ procedureSlug: "../etc/passwd" }).success).toBe(false);
    expect(parse({ procedureSlug: "Volume Egipcio" }).success).toBe(false);
  });
  it("exige consentimento, nome, e-mail e celular válidos; limita observações", () => {
    expect(parse({ contactConsent: false }).success).toBe(false);
    expect(parse({ name: "A" }).success).toBe(false);
    expect(parse({ email: "x" }).success).toBe(false);
    expect(parse({ phone: "123" }).success).toBe(false);
    expect(parse({ notes: "x".repeat(1001) }).success).toBe(false);
  });
  it("status do pedido: só os quatro valores", () => {
    expect(bookingStatusSchema.safeParse({ status: "confirmed" }).success).toBe(true);
    expect(bookingStatusSchema.safeParse({ status: "open" }).success).toBe(false);
  });
});

describe("canais de aviso", () => {
  it("SAC e agendamento avisam só por e-mail; os demais seguem WhatsApp + e-mail", () => {
    for (const k of ["sac_new", "booking_new"] as const) {
      expect(usesWhatsapp(k)).toBe(false);
      expect(usesEmail(k)).toBe(true);
    }
    for (const k of ["intake_submitted", "feedback_new", "privacy_request_new"] as const) {
      expect(usesWhatsapp(k)).toBe(true);
      expect(usesEmail(k)).toBe(true);
    }
  });
});

describe("e-mails de agendamento e SAC", () => {
  it("aviso ao Studio: só protocolo/tipo e link do painel; sem dados da pessoa", () => {
    const sac = buildStudioEmail("sac_new", "https://site.example", { protocol: "SAC-2026-000001", typeLabel: "Dúvida" });
    expect(sac.subject).toContain("SAC");
    expect(sac.text).toContain("SAC-2026-000001");
    expect(sac.text).toContain("https://site.example/admin/sac");
    const bk = buildStudioEmail("booking_new", "https://site.example", { protocol: "AGD-2026-000001" });
    expect(bk.text).toContain("AGD-2026-000001");
    expect(bk.text).toContain("https://site.example/admin/agendamentos");
    expect(bk.html).not.toMatch(/maria|@exemplo|99999/i);
  });
  it("sem contexto o aviso continua válido", () => {
    expect(buildStudioEmail("booking_new", "https://site.example").text).toContain("agendamento");
  });
  it("escapa HTML em valores interpolados", () => {
    expect(buildStudioEmail("sac_new", "https://s.example", { protocol: "<script>x</script>" }).html).not.toContain("<script>");
  });
  it("recibo ao pedido traz protocolo e deixa claro que é preferência", () => {
    const r = buildBookingReceiptEmail("AGD-2026-000007");
    expect(r.text).toContain("AGD-2026-000007");
    expect(r.text).toMatch(/preferência/);
    expect(r.subject).toMatch(/agendamento/i);
  });
  it("texto de WhatsApp legado para booking_new continua minimizado", () => {
    const t = buildNotificationText("booking_new", { protocol: "AGD-2026-000001", adminUrl: "https://s.example" });
    expect(t).toContain("AGD-2026-000001");
    expect(t).toContain("/admin/agendamentos");
  });
});
