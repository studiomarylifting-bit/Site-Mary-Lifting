import { describe, expect, it } from "vitest";
import { extractBearer, isHeartbeatAuthorized, runHeartbeat } from "@/server/maintenance/heartbeat";

const SECRET = "keepalive-secret-1234";

describe("heartbeat: autorização", () => {
  it("extrai só o formato Bearer", () => {
    expect(extractBearer("Bearer abc")).toBe("abc");
    expect(extractBearer("bearer abc")).toBeNull();
    expect(extractBearer("Basic abc")).toBeNull();
    expect(extractBearer(null)).toBeNull();
  });
  it("sem cabeçalho ou com chave inválida: nega", () => {
    expect(isHeartbeatAuthorized(null, [SECRET])).toBe(false);
    expect(isHeartbeatAuthorized("Bearer errada-errada-errada", [SECRET])).toBe(false);
    expect(isHeartbeatAuthorized(`Bearer ${SECRET}x`, [SECRET])).toBe(false);
  });
  it("chave válida: autoriza (qualquer um dos dois segredos)", () => {
    expect(isHeartbeatAuthorized(`Bearer ${SECRET}`, [SECRET, undefined])).toBe(true);
    expect(isHeartbeatAuthorized("Bearer cron-secret-abcdef-123", [SECRET, "cron-secret-abcdef-123"])).toBe(true);
  });
  it("sem segredo configurado, ou curto demais, nunca autoriza", () => {
    expect(isHeartbeatAuthorized("Bearer abc", [undefined, ""])).toBe(false);
    expect(isHeartbeatAuthorized("Bearer curto", ["curto"])).toBe(false);
    expect(isHeartbeatAuthorized("Bearer ", [SECRET])).toBe(false);
  });
});

describe("heartbeat: execução", () => {
  it("consulta bem-sucedida", async () => {
    const r = await runHeartbeat(async () => ({ error: null }));
    expect(r.ok).toBe(true);
  });
  it("erro do banco vira resultado controlado", async () => {
    const r = await runHeartbeat(async () => ({ error: { code: "42P01", message: "relation does not exist" } }));
    expect(r).toMatchObject({ ok: false, reason: "db_error" });
  });
  it("exceção (Supabase fora do ar) vira resultado controlado", async () => {
    const r = await runHeartbeat(async () => {
      throw new Error("fetch failed");
    });
    expect(r).toMatchObject({ ok: false, reason: "db_error" });
  });
  it("tempo limite aborta a consulta", async () => {
    let aborted = false;
    const r = await runHeartbeat(
      (signal) =>
        new Promise(() => {
          signal.addEventListener("abort", () => (aborted = true));
        }),
      30,
    );
    expect(r).toMatchObject({ ok: false, reason: "timeout" });
    expect(aborted).toBe(true);
  });
});
