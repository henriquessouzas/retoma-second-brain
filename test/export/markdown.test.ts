import { reset } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import type { ExportedFile } from "../../src/export/markdown";
import { call, connect } from "../mcp/client";

afterEach(() => reset());

const get = (headers: Record<string, string> = {}) =>
  exports.default.fetch(new Request("http://localhost/export", { headers: { host: "localhost", ...headers } }));

const exported = async () => ((await (await get()).json()) as { files: ExportedFile[] }).files;
const idIn = (text: string) => /id ([0-9a-f-]{36})/.exec(text)?.[1] ?? "";

describe("exportação", () => {
  it("leva tudo, inclusive o que foi substituído ou editado", async () => {
    const client = await connect();
    const project = "Gestão de Férias";
    await call(client, "create_project", { name: project });
    await call(client, "save_context", { project, goal: "Lançar", pending: ["Testar"], next_step: "Publicar", details: "Detalhe longo" });
    const old = await call(client, "record_decision", { project, title: "Usar arquivos", reason: "Simples" });
    const next = await call(client, "replace_decision", { decision_id: idIn(old.text), title: "Usar SQLite", reason: "Busca" });
    const note = await call(client, "save_note", { project, title: "Plano", content: "texto original" });
    await call(client, "update_note", { note_id: idIn(note.text), version: 1, title: "Plano", content: "texto novo" });

    const files = await exported();
    const find = (part: string) => files.find((file) => file.path.includes(part))?.content ?? "";

    expect(files.map((file) => file.path.replace(/\d{4}-\d\d-\d\d/, "DATA").replace(/-[0-9a-f]{8}(?=[-.])/, "-ID"))).toEqual([
      "gestao-de-ferias/projeto.md",
      "gestao-de-ferias/contextos/DATA-lancar-ID.md",
      "gestao-de-ferias/decisoes/DATA-usar-arquivos-ID.md",
      "gestao-de-ferias/decisoes/DATA-usar-sqlite-ID.md",
      "gestao-de-ferias/notas/DATA-plano-ID.md",
      "gestao-de-ferias/notas/versoes/DATA-plano-ID-v1.md",
    ]);
    expect(find("contextos/")).toContain("## Pendências\n\n- Testar\n\n## Detalhes\n\nDetalhe longo");
    expect(find("usar-arquivos")).toMatch(new RegExp(`Substituída por \\[\\[\\d{4}-\\d\\d-\\d\\d-usar-sqlite-${idIn(next.text).slice(0, 8)}\\]\\]`));
    expect(find("notas/versoes/")).toContain("texto original");
    expect(files.find((file) => /notas\/\d/.test(file.path))?.content).toContain("texto novo");
  });

  it("não deixa título estranho escapar da pasta nem quebrar o cabeçalho", async () => {
    const client = await connect('ia:"teste"');
    await call(client, "create_project", { name: "Retoma" });
    await call(client, "save_note", { project: "Retoma", title: "../../fora: C:\\x", content: "a" });
    await call(client, "save_note", { project: "Retoma", title: "日本", content: "b" });

    const notes = (await exported()).filter((file) => file.path.includes("/notas/"));
    expect(notes).toHaveLength(2);
    for (const note of notes) expect(note.path).toMatch(/^retoma\/notas\/[a-z0-9-]+\.md$/);
    expect(notes[0]?.content).toContain('origem: "ia:\\"teste\\""');
  });

  it("recusa pedido vindo de outro site", async () => {
    expect((await get({ origin: "https://example.com" })).status).toBe(403);
  });
});
