import { reset } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { version } from "../../package.json";
import { call, connect } from "./client";

afterEach(() => reset());

describe("acesso ao servidor", () => {
  const request = (headers: Record<string, string>, path = "/mcp") =>
    exports.default.fetch(new Request(`http://localhost${path}`, { method: "POST", headers }));

  it("recusa pedido feito por outro endereço", async () => {
    expect((await request({ host: "retoma.example.com" })).status).toBe(403);
  });

  it("recusa pedido vindo de um site aberto no navegador", async () => {
    expect((await request({ host: "localhost", origin: "https://example.com" })).status).toBe(403);
  });

  it("só atende em /mcp", async () => {
    expect((await request({ host: "localhost" }, "/")).status).toBe(404);
  });
});

describe("identificação do servidor", () => {
  it("informa a versão do package.json", async () => {
    expect((await connect()).getServerVersion()).toMatchObject({ name: "retoma", version });
  });
});

describe("projetos por MCP", () => {
  it("cria uma vez só e lista", async () => {
    const client = await connect();
    expect((await call(client, "list_projects")).text).toBe("Ainda não há nenhum projeto.");
    expect((await call(client, "create_project", { name: "Gestão de Férias" })).text).toBe("Projeto criado: Gestão de Férias");
    expect((await call(client, "create_project", { name: "gestao de ferias" })).text).toBe("O projeto já existia: Gestão de Férias");
    expect((await call(client, "list_projects")).text).toBe("- Gestão de Férias");
  });

  it("devolve a recusa do domínio como erro da ferramenta", async () => {
    const client = await connect();
    expect(await call(client, "create_project", { name: " " })).toEqual({
      text: 'Preencha o campo "nome do projeto".',
      isError: true,
    });
  });
});

describe("local do projeto por MCP", () => {
  it("lembra de gravar o local e depois o mostra ao retomar", async () => {
    const client = await connect();
    const context = { project: "Loja", goal: "Abrir", pending: [], next_step: "Cotar frete" };
    await call(client, "create_project", { name: "Loja" });
    expect((await call(client, "save_context", context)).text).toContain("use set_project_location");

    await call(client, "set_project_location", { project: "Loja", location: "C:\\loja" });

    expect((await call(client, "save_context", context)).text).not.toContain("set_project_location");
    expect((await call(client, "resume_project", { project: "Loja" })).text).toContain("# Loja\n\nLocal: C:\\loja\n");
    expect((await call(client, "list_projects")).text).toBe("- Loja (local: C:\\loja)");
  });

  it("não troca o local sem saber qual é o atual", async () => {
    const client = await connect();
    await call(client, "create_project", { name: "Loja", location: "C:\\loja" });
    const move = { project: "Loja", location: "D:\\loja" };

    expect(await call(client, "set_project_location", move)).toMatchObject({ isError: true });
    expect(await call(client, "set_project_location", { ...move, replaces: "C:\\loja" })).toEqual({
      text: "Local de Loja: D:\\loja",
      isError: false,
    });
  });
});
