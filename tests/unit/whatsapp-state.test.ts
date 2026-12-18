import { describe, expect, it, vi } from "vitest";
import { applyConnectionEvent } from "@/server/integrations/orkesio/state";
import type { InboxSnapshot } from "@/server/integrations/orkesio/inbox";
import { CONNECTING_FRESH_MS, connectGuard, panelMode, EMPTY_STATE, type WhatsappState } from "@/features/whatsapp/types";

const snap = (status: InboxSnapshot["status"]): InboxSnapshot => ({ status, reason: null, phone: null, name: "Studio", qrCode: null, pairCode: null, bannedUntil: null });
const fakeAdmin = (data: unknown = "applied", error: unknown = null) => {
  const rpc = vi.fn(async () => ({ data, error }));
  return { admin: { rpc } as never, rpc };
};

describe("applyConnectionEvent", () => {
  it("status unknown nunca chega ao banco (preserva o último estado válido)", async () => {
    for (const source of ["webhook", "local"] as const) {
      const { admin, rpc } = fakeAdmin();
      expect(await applyConnectionEvent(admin, "evt_x", "2026-12-17T12:00:00Z", "inbox", snap("unknown"), source)).toBe("ignored");
      expect(rpc).toHaveBeenCalledTimes(0);
    }
  });
  it("envia a origem (webhook/local) e o estado conhecido", async () => {
    const { admin, rpc } = fakeAdmin();
    expect(await applyConnectionEvent(admin, "evt_x", "2026-12-17T12:00:00Z", "inbox", snap("connected"), "webhook")).toBe("applied");
    const args = (rpc.mock.calls[0] as unknown as [string, Record<string, unknown>])[1];
    expect(args.p_source).toBe("webhook");
    expect(args.p_status).toBe("connected");
  });
  it("repassa duplicate, stale e ignored; erro vira error", async () => {
    for (const r of ["duplicate", "stale", "ignored"]) {
      expect(await applyConnectionEvent(fakeAdmin(r).admin, "e", "2026-12-17T12:00:00Z", "i", snap("connected"), "webhook")).toBe(r);
    }
    expect(await applyConnectionEvent(fakeAdmin(null, { code: "XX" }).admin, "e", "2026-12-17T12:00:00Z", "i", snap("connected"), "local")).toBe("error");
  });
});

const st = (status: WhatsappState["status"], updatedAt: string | null = null): WhatsappState => ({ ...EMPTY_STATE, status, updatedAt });
const NOW = Date.parse("2026-12-17T12:00:00Z");

describe("hibernated e modo do painel", () => {
  it("cada estado mostra a opção adequada", () => {
    expect(panelMode("hibernated")).toBe("reconnect");
    expect(panelMode("connected")).toBe("connected");
    expect(panelMode("connecting")).toBe("connecting");
    expect(panelMode("disconnected")).toBe("pair");
    expect(panelMode("unknown")).toBe("pair");
  });
  it("hibernated recusa pareamento inicial (QR/código) e não dispara reset", () => {
    expect(connectGuard(st("hibernated"), NOW)).toBe("hibernated");
  });
  it("connected e connecting recente bloqueiam; connecting antigo, disconnected e unknown liberam", () => {
    expect(connectGuard(st("connected"), NOW)).toBe("alreadyActive");
    expect(connectGuard(st("connecting", new Date(NOW - 10_000).toISOString()), NOW)).toBe("alreadyActive");
    expect(connectGuard(st("connecting", new Date(NOW - CONNECTING_FRESH_MS - 1000).toISOString()), NOW)).toBeNull();
    expect(connectGuard(st("connecting", null), NOW)).toBeNull();
    expect(connectGuard(st("disconnected"), NOW)).toBeNull();
    expect(connectGuard(st("unknown"), NOW)).toBeNull();
  });
});
