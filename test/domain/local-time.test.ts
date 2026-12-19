import { describe, expect, it } from "vitest";
import { localDateTime, localDay } from "../../src/domain/local-time";

describe("horário local", () => {
  it("não joga para o dia seguinte o que foi salvo à noite no Brasil", () => {
    const night = new Date("2026-12-19T00:12:00Z");
    expect(localDay(night)).toBe("2026-12-18");
    expect(localDateTime(night)).toBe("2026-12-18 21:12 (horário de Brasília)");
  });

  it("mostra a meia-noite como 00:00", () => {
    expect(localDateTime(new Date("2026-12-18T03:00:00Z"))).toBe("2026-12-18 00:00 (horário de Brasília)");
  });
});
