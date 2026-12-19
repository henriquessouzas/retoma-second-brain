import { describe, expect, it } from "vitest";
import { createContext } from "../../src/domain/context";

const origin = {
  id: "c1",
  project: "retoma",
  source: "claude-web",
  createdAt: new Date("2026-12-16T12:00:00Z"),
};
const input = { goal: "Lançar a v0.1", pending: ["Criar o banco"], nextStep: "Escolher as tabelas" };

describe("createContext", () => {
  it("guarda objetivo, pendências e próximo passo", () => {
    expect(createContext(input, origin)).toEqual({ ...origin, ...input, details: null });
  });

  it("aceita um trabalho sem pendências", () => {
    expect(createContext({ ...input, pending: [] }, origin).pending).toEqual([]);
  });

  it("trata detalhes em branco como ausentes", () => {
    expect(createContext({ ...input, details: "  " }, origin).details).toBeNull();
    expect(createContext({ ...input, details: " Testei X " }, origin).details).toBe("Testei X");
  });

  it("aponta qual pendência está vazia", () => {
    expect(() => createContext({ ...input, pending: ["ok", " "] }, origin)).toThrow('"pendência 2"');
  });

  it("aceita 20 pendências e recusa 21", () => {
    const pending = Array.from({ length: 21 }, (_, i) => `Item ${i}`);
    expect(createContext({ ...input, pending: pending.slice(1) }, origin).pending).toHaveLength(20);
    expect(() => createContext({ ...input, pending }, origin)).toThrow("até 20 pendências e recebeu 21");
  });
});
