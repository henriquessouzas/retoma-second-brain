import { describe, expect, it } from "vitest";
import { projectSlug } from "../../src/domain/project-slug";

describe("projectSlug", () => {
  it.each(["Gestão de Férias", "gestao de ferias", "  GESTÃO -- de férias! "])(
    "leva %j ao mesmo projeto",
    (name) => {
      expect(projectSlug(name)).toBe("gestao-de-ferias");
    },
  );

  it("trata igual o acento composto e o decomposto", () => {
    expect(projectSlug("café")).toBe(projectSlug("café"));
  });

  it("limita a 60 caracteres sem deixar hífen no fim", () => {
    expect(projectSlug("a".repeat(80))).toBe("a".repeat(60));
    expect(projectSlug(`${"a".repeat(59)} resto`)).toBe("a".repeat(59));
  });

  it.each(["", "   ", "!!!", "日本"])("recusa %j, que não gera identificador", (name) => {
    expect(() => projectSlug(name)).toThrow("ao menos uma letra");
  });
});
