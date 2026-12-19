import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Brain } from "../storage/brain";
import { formatHits, formatItem, formatPage, formatRevision, formatSummary } from "./format";
import { ToolRefusal, runTool, valueOf } from "./tool-runner";

const PAGE_SIZE = 50;

const READ = { readOnlyHint: true, openWorldHint: false };

export function registerReadTools(server: McpServer, brain: DurableObjectStub<Brain>): void {
  server.registerTool(
    "resume_project",
    {
      description:
        "Mostra onde um projeto parou: objetivo, próximo passo, pendências, decisões em vigor e notas recentes. Use ao continuar um trabalho.",
      inputSchema: z.object({ project: z.string().describe("Nome do projeto, como em list_projects") }),
      annotations: READ,
    },
    ({ project }) =>
      runTool("resume_project", async () => formatSummary(valueOf(await brain.summarizeProject(project)))),
  );

  server.registerTool(
    "search",
    {
      description:
        "Busca por palavras em contextos, decisões e notas, sem diferenciar acentos nem maiúsculas. Basta uma das palavras aparecer. Use read para ver o item inteiro.",
      inputSchema: z.object({
        query: z.string().describe("Palavras que devem estar no texto, sem frases longas"),
        project: z.string().optional().describe("Limita a um projeto. Sem ele, procura em todos"),
        limit: z.number().int().min(1).max(20).default(10),
      }),
      annotations: READ,
    },
    ({ query, project, limit }) =>
      runTool("search", async () => formatHits(valueOf(await brain.search(query, project, limit)))),
  );

  server.registerTool(
    "list_items",
    {
      description:
        "Lista os títulos de tudo o que um projeto tem, inclusive decisões substituídas. Para continuar um trabalho, use resume_project; para achar um assunto, search.",
      inputSchema: z.object({
        project: z.string().describe("Nome do projeto, como em list_projects"),
        kind: z.enum(["context", "decision", "note"]).optional().describe("Limita a um tipo de item"),
        offset: z.number().int().min(0).default(0).describe("Quantos itens pular, para ver os mais antigos"),
      }),
      annotations: READ,
    },
    ({ project, kind, offset }) =>
      runTool("list_items", async () =>
        formatPage(valueOf(await brain.listItems(project, kind, offset, PAGE_SIZE)), offset),
      ),
  );

  server.registerTool(
    "read",
    {
      description: "Lê um item inteiro (contexto, decisão ou nota) pelo id. Em notas, informa a versão que update_note exige.",
      inputSchema: z.object({
        id: z.string(),
        version: z.number().int().min(1).optional().describe("Só para notas: lê uma versão antiga. Sem ela, vem o texto atual"),
      }),
      annotations: READ,
    },
    ({ id, version }) =>
      runTool("read", async () => {
        const found = await brain.readItem(id);
        if (!found) throw new ToolRefusal(`Nenhum item com o id ${id}.`);
        if (version === undefined) return formatItem(found);

        if (found.kind !== "note") throw new ToolRefusal("Só notas têm versões. Leia este item sem informar a versão.");
        if (version === found.item.version) return formatItem(found);
        const revision = (await brain.noteRevisions(id)).find((r) => r.version === version);
        if (!revision) throw new ToolRefusal(`A nota não tem a versão ${version}. A atual é a ${found.item.version}.`);
        return formatRevision(id, revision);
      }),
  );
}
