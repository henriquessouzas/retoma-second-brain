import { describe, expect, it } from "vitest";
import { ftsQuery } from "../../src/storage/fts-query";

describe("ftsQuery", () => {
  it.each([
    ["decisões", "decisao"],
    ["decisão", "decisoes"],
    ["canais", "canal"],
    ["canal", "canais"],
    ["imagens", "imagem"],
    ["imagem", "imagens"],
    ["valores", "valor"],
    ["notas", "nota"],
  ])("procurar %j também procura %j", (word, variant) => {
    expect(ftsQuery(word)?.split(" OR ")).toContain(`"${variant}"`);
  });

  it.each(["mais", "dois", "pix"])("não inventa variação para a palavra curta %j", (word) => {
    expect(ftsQuery(word)).not.toContain(" OR ");
  });
});
