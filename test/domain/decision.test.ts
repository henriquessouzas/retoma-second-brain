import { describe, expect, it } from "vitest";
import { createDecision, supersedeDecision } from "../../src/domain/decision";

const first = {
  id: "d1",
  project: "retoma",
  source: "claude-web",
  createdAt: new Date("2026-12-16T12:00:00Z"),
};
const second = {
  id: "d2",
  project: "retoma",
  source: "claude-code",
  createdAt: new Date("2026-12-17T12:00:00Z"),
};
const useFiles = { title: "Guardar em arquivos", reason: "É simples" };
const useSqlite = { title: "Guardar em SQLite", reason: "Permite busca" };

describe("createDecision", () => {
  it("nasce em vigor", () => {
    expect(createDecision(useFiles, first)).toEqual({ ...first, ...useFiles, status: "active" });
  });

  it("exige o motivo", () => {
    expect(() => createDecision({ ...useFiles, reason: " " }, first)).toThrow('"motivo"');
  });
});

describe("supersedeDecision", () => {
  it("preserva a antiga, apontando para a nova", () => {
    const current = createDecision(useFiles, first);
    const { previous, replacement } = supersedeDecision(current, useSqlite, second);

    expect(previous).toEqual({
      ...first,
      ...useFiles,
      status: "superseded",
      supersededBy: "d2",
      supersededAt: second.createdAt,
    });
    expect(replacement).toEqual({ ...second, ...useSqlite, status: "active" });
    expect(current.status).toBe("active");
  });

  it("recusa substituir a mesma decisão duas vezes e indica a substituta", () => {
    const { previous } = supersedeDecision(createDecision(useFiles, first), useSqlite, second);
    expect(() => supersedeDecision(previous, useFiles, { ...second, id: "d3" })).toThrow(
      "já foi substituída por d2",
    );
  });

  it("recusa decisão de outro projeto", () => {
    const current = createDecision(useFiles, first);
    expect(() => supersedeDecision(current, useSqlite, { ...second, project: "outro" })).toThrow(
      "mesmo projeto",
    );
  });

  it("recusa que a decisão substitua a si mesma", () => {
    const current = createDecision(useFiles, first);
    expect(() => supersedeDecision(current, useSqlite, first)).toThrow("a si mesma");
  });
});
