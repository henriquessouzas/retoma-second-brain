import { reset } from "cloudflare:test";
import { afterEach, describe, expect, it } from "vitest";
import { call, connect } from "./client";

afterEach(() => reset());

const idIn = (text: string) => /id ([0-9a-f-]{36})/.exec(text)?.[1] ?? "";
const context = { project: "Retoma", goal: "Lançar a v0.1", pending: ["Busca"], next_step: "Escolher as tabelas" };

describe("resume_project", () => {
  it("uma IA retoma o que outra deixou", async () => {
    const web = await connect("claude-web");
    await call(web, "create_project", { name: "Retoma" });
    await call(web, "save_context", { ...context, next_step: "Passo antigo" });
    await call(web, "save_context", { ...context, details: "Testei X e não deu" });
    const old = await call(web, "record_decision", { project: "Retoma", title: "Guardar em arquivos", reason: "Simples" });
    await call(web, "replace_decision", { decision_id: idIn(old.text), title: "Guardar em SQLite", reason: "Permite busca" });
    await call(web, "save_note", { project: "Retoma", title: "Links úteis", content: "Conteúdo da nota" });

    const { text } = await call(await connect("claude-code"), "resume_project", { project: "retoma" });

    expect(text).toContain("por claude-web");
    expect(text).toContain("## Próximo passo\nEscolher as tabelas");
    expect(text).toContain("## Pendências\n- Busca");
    expect(text).toContain("Guardar em SQLite. Motivo: Permite busca");
    expect(text).toContain("Links úteis");
    // o que já não vale, ou é longo demais, fica fora do resumo
    expect(text).not.toContain("Passo antigo");
    expect(text).not.toContain("Guardar em arquivos");
    expect(text).not.toContain("Testei X");
    expect(text).not.toContain("Conteúdo da nota");
  });

  it("continua curto com muitas decisões e motivos longos", async () => {
    const client = await connect();
    await call(client, "create_project", { name: "Retoma" });
    for (let n = 1; n <= 17; n++) {
      await call(client, "record_decision", { project: "Retoma", title: `Decisão ${n}`, reason: "r".repeat(2000) });
    }
    const { text } = await call(client, "resume_project", { project: "Retoma" });

    expect(text).toContain("Nenhum contexto foi salvo ainda");
    expect(text).toContain("## Decisões em vigor (15 mais recentes de 17)\n- Decisão 17.");
    expect(text).not.toContain("- Decisão 2.");
    expect(text.length).toBeLessThan(5000);
  });

  it("não mistura projetos", async () => {
    const client = await connect();
    await call(client, "create_project", { name: "Retoma" });
    await call(client, "create_project", { name: "Outro" });
    await call(client, "save_note", { project: "Outro", title: "Nota alheia", content: "x" });
    await call(client, "save_context", { ...context, project: "Outro", goal: "Objetivo alheio" });

    expect((await call(client, "resume_project", { project: "Retoma" })).text).not.toMatch(/alhei[ao]/);
  });
});

describe("read", () => {
  it("lê inteiro cada tipo de item", async () => {
    const client = await connect();
    await call(client, "create_project", { name: "Retoma" });
    const read = async (saved: { text: string }) => (await call(client, "read", { id: idIn(saved.text) })).text;

    const saved = await call(client, "save_context", { ...context, details: "Testei X e não deu" });
    expect(await read(saved)).toContain("## Detalhes\nTestei X e não deu");

    const note = await call(client, "save_note", { project: "Retoma", title: "Plano", content: "Texto" });
    expect(await read(note)).toContain("Versão 1\n\nTexto");

    const old = await call(client, "record_decision", { project: "Retoma", title: "A", reason: "Motivo inteiro" });
    const next = await call(client, "replace_decision", { decision_id: idIn(old.text), title: "B", reason: "Melhor" });
    expect(await read(old)).toContain(`pela decisão ${idIn(next.text)}`);
    expect(await read(next)).toContain("Situação: Em vigor");
  });

  it("avisa quando o id não existe", async () => {
    expect(await call(await connect(), "read", { id: "x" })).toEqual({ text: "Nenhum item com o id x.", isError: true });
  });
});

describe("search", () => {
  it("encontra por MCP e indica o que abrir", async () => {
    const client = await connect();
    await call(client, "create_project", { name: "Retoma" });
    const saved = await call(client, "record_decision", { project: "Retoma", title: "Usar SQLite", reason: "Permite busca" });

    expect((await call(client, "search", { query: "sqlite" })).text).toBe(
      `- Decisão: Usar SQLite (projeto Retoma, id ${idIn(saved.text)})\n  Permite busca`,
    );
    expect((await call(client, "search", { query: "postgres" })).text).toContain("Nada encontrado");
  });
});

describe("list_items", () => {
  it("lista tudo, por tipo e em páginas", async () => {
    const client = await connect();
    await call(client, "create_project", { name: "Retoma" });
    expect((await call(client, "list_items", { project: "Retoma" })).text).toBe("Nenhum item guardado.");

    await call(client, "save_context", context);
    const old = await call(client, "record_decision", { project: "Retoma", title: "Arquivos", reason: "Simples" });
    await call(client, "replace_decision", { decision_id: idIn(old.text), title: "SQLite", reason: "Busca" });
    for (let n = 1; n <= 50; n++) await call(client, "save_note", { project: "Retoma", title: `Nota ${n}`, content: "x" });

    const decisions = (await call(client, "list_items", { project: "Retoma", kind: "decision" })).text;
    expect(decisions).toContain("Itens 1 a 2 de 2");
    expect(decisions).toContain("Decisão substituída, não vale mais: Arquivos");

    const first = (await call(client, "list_items", { project: "Retoma" })).text;
    const second = (await call(client, "list_items", { project: "Retoma", offset: 50 })).text;
    expect(first).toContain("Itens 1 a 50 de 53");
    expect(first).toContain("offset 50");
    expect(second).toContain("Itens 51 a 53 de 53");
    const ids = `${first}${second}`.match(/id [0-9a-f-]{36}/g) ?? [];
    expect(new Set(ids).size).toBe(53);
  });
});

describe("read com versão", () => {
  it("lê o texto antigo de uma nota, avisando que não é o atual", async () => {
    const client = await connect();
    await call(client, "create_project", { name: "Retoma" });
    const id = idIn((await call(client, "save_note", { project: "Retoma", title: "Plano", content: "antigo" })).text);
    await call(client, "update_note", { note_id: id, version: 1, title: "Plano", content: "novo" });

    const old = (await call(client, "read", { id, version: 1 })).text;
    expect(old).toContain("Versão antiga 1");
    expect(old).toContain("antigo");
    expect((await call(client, "read", { id, version: 2 })).text).toContain("novo");
    expect(await call(client, "read", { id, version: 9 })).toEqual({
      text: "A nota não tem a versão 9. A atual é a 2.",
      isError: true,
    });
  });

  it("recusa versão em item que não é nota", async () => {
    const client = await connect();
    await call(client, "create_project", { name: "Retoma" });
    const saved = await call(client, "save_context", context);
    expect((await call(client, "read", { id: idIn(saved.text), version: 1 })).text).toContain("Só notas têm versões");
  });
});
