import { describe, expect, it } from "vitest";
import {
  BOOKING_HORIZON_DAYS, addDays, horizonDates, isHm, isWithinHorizon, isYmd, normalizeTimes, periodOfTime, studioNow, trimTime, weekday,
} from "@/lib/booking/slots";

const now = { date: "2026-12-24", time: "10:30" };

describe("datas e horários", () => {
  it("valida AAAA-MM-DD e HH:MM", () => {
    expect(isYmd("2026-12-24")).toBe(true);
    expect(isYmd("2026-02-30")).toBe(false);
    expect(isYmd("24/12/2026")).toBe(false);
    expect(isYmd(null)).toBe(false);
    expect(isHm("09:00")).toBe(true);
    expect(isHm("24:00")).toBe(false);
    expect(isHm("9:00")).toBe(false);
    expect(isHm("09:60")).toBe(false);
  });
  it("soma dias atravessando mês e ano", () => {
    expect(addDays("2026-12-24", 10)).toBe("2027-01-03");
    expect(addDays("2026-02-27", 2)).toBe("2026-03-01");
  });
  it("dia da semana (0 = domingo)", () => {
    expect(weekday("2026-12-24")).toBe(4); // quinta-feira
    expect(weekday("2026-12-27")).toBe(0);
  });
  it("trimTime corta os segundos do banco", () => {
    expect(trimTime("09:00:00")).toBe("09:00");
  });
  it("normalizeTimes: únicos, válidos e ordenados", () => {
    expect(normalizeTimes(["14:00", "09:00", "14:00", "xx", "25:00", "09:30"])).toEqual(["09:00", "09:30", "14:00"]);
    expect(normalizeTimes("09:00")).toEqual([]);
  });
});

describe("janela de 30 dias", () => {
  it("horizonDates traz hoje e os 30 dias seguintes", () => {
    const d = horizonDates("2026-12-24");
    expect(d).toHaveLength(BOOKING_HORIZON_DAYS + 1);
    expect(d[0]).toBe("2026-12-24");
    expect(d.at(-1)).toBe("2027-01-23");
  });
  it("aceita futuro dentro da janela", () => {
    expect(isWithinHorizon("2026-12-25", "09:00", now)).toBe(true);
    expect(isWithinHorizon("2027-01-23", "18:00", now)).toBe(true); // último dia
  });
  it("recusa além de 30 dias e datas passadas", () => {
    expect(isWithinHorizon("2027-01-24", "09:00", now)).toBe(false);
    expect(isWithinHorizon("2026-12-23", "09:00", now)).toBe(false);
  });
  it("hoje: só horários depois de agora", () => {
    expect(isWithinHorizon("2026-12-24", "10:30", now)).toBe(false);
    expect(isWithinHorizon("2026-12-24", "09:00", now)).toBe(false);
    expect(isWithinHorizon("2026-12-24", "10:31", now)).toBe(true);
  });
  it("recusa formato inválido", () => {
    expect(isWithinHorizon("2026-12-25", "9h", now)).toBe(false);
    expect(isWithinHorizon("amanhã", "09:00", now)).toBe(false);
  });
});

describe("período e fuso", () => {
  it("período pelo horário", () => {
    expect(periodOfTime("08:00")).toBe("morning");
    expect(periodOfTime("11:59")).toBe("morning");
    expect(periodOfTime("12:00")).toBe("afternoon");
    expect(periodOfTime("17:59")).toBe("afternoon");
    expect(periodOfTime("18:00")).toBe("evening");
  });
  it("studioNow usa o fuso de São Paulo (UTC-3), não o do servidor", () => {
    // 2026-12-25 01:30 UTC = 2026-12-24 22:30 em São Paulo
    expect(studioNow(new Date("2026-12-25T01:30:00Z"))).toEqual({ date: "2026-12-24", time: "22:30" });
    expect(studioNow(new Date("2026-12-24T15:00:00Z"))).toEqual({ date: "2026-12-24", time: "12:00" });
  });
});
