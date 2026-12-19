import type { Client } from "@modelcontextprotocol/client";
import { reset } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { call, connect } from "./client";

afterEach(() => reset());

const brain = () => env.BRAIN.getByName("principal");
const idIn = (text: string) => /id ([0-9a-f-]{36})/.exec(text)?.[1] ?? "";

async function withProject(name?: string): Promise<Client> {
  const client = await connect(name);
  await call(client, "create_project", { name: "Retoma" });
  return client;
}

describe("gravar por MCP", () => {
  it("guarda o contexto com a IA de origem", async () => {
    const client = await withProject("claude-web");
    const saved = await call(client, "save_context", {
      project: "retoma",
      goal: "Lançar a v0.1",
      pending: ["Busca"],
      next_step: "Escolher as tabelas",
    });
    expect(saved.isError).toBe(false);
    expect(await brain().readContext(idIn(saved.text))).toMatchObject({
      goal: "Lançar a v0.1",
      pending: ["Busca"],
      nextStep: "Escolher as tabelas",
      details: null,
      source: "claude-web",
    });
  });

  it("registra uma decisão e depois a substitui", async () => {
    const client = await withProject();
    const first = await call(client, "record_decision", { project: "Retoma", title: "Arquivos", reason: "Simples" });
    const second = await call(client, "replace_decision", {
      decision_id: idIn(first.text),
      title: "SQLite",
      reason: "Permite busca",
    });
    expect(await brain().readDecision(idIn(first.text))).toMatchObject({
      status: "superseded",
      supersededBy: idIn(second.text),
    });
  });

  it("em conflito, não salva e devolve o texto atual da nota", async () => {
    const client = await withProject();
    const saved = await call(client, "save_note", { project: "Retoma", title: "Plano", content: "v1" });
    const note_id = idIn(saved.text);
    await call(client, "update_note", { note_id, version: 1, title: "Plano", content: "da outra IA" });

    const stale = await call(client, "update_note", { note_id, version: 1, title: "Plano", content: "atrasada" });

    expect(stale.isError).toBe(true);
    expect(stale.text).toContain("está na versão 2, e você leu a 1");
    expect(stale.text).toContain("da outra IA");
    expect(await brain().readNote(note_id)).toMatchObject({ content: "da outra IA", version: 2 });
  });

  it("recusa projeto que não existe e nota desconhecida", async () => {
    const client = await withProject();
    const wrong = await call(client, "save_note", { project: "Retma", title: "x", content: "x" });
    expect(wrong).toEqual({ text: 'O projeto "Retma" não existe. Projetos existentes: Retoma.', isError: true });

    const missing = await call(client, "update_note", { note_id: "n9", version: 1, title: "x", content: "x" });
    expect(missing).toEqual({ text: "A nota n9 não existe.", isError: true });
  });

  it("identifica pelo User-Agent o cliente do protocolo de 2025", async () => {
    await withProject();
    const response = await exports.default.fetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          host: "localhost",
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": "2025-06-18",
          "user-agent": "outra-ia/2.0 (cli)",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "save_note", arguments: { project: "Retoma", title: "Ideia", content: "Texto" } },
        }),
      }),
    );
    expect(await brain().readNote(idIn(await response.text()))).toMatchObject({ source: "outra-ia" });
  });
});
