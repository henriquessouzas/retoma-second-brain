import { describe, expect, it } from "vitest";
import { createNote } from "../../src/domain/note";

const origin = {
  id: "n1",
  project: "retoma",
  source: "claude-code",
  createdAt: new Date("2026-12-16T12:00:00Z"),
};

describe("createNote", () => {
  it("guarda o texto com data e origem", () => {
    expect(createNote({ title: " Ideia ", content: "Texto\n" }, origin)).toEqual({
      ...origin,
      title: "Ideia",
      content: "Texto",
    });
  });

  it("recusa nota sem título, conteúdo ou origem", () => {
    expect(() => createNote({ title: " ", content: "x" }, origin)).toThrow('"título"');
    expect(() => createNote({ title: "x", content: "" }, origin)).toThrow('"conteúdo"');
    expect(() => createNote({ title: "x", content: "x" }, { ...origin, source: "" })).toThrow('"origem"');
  });
});
