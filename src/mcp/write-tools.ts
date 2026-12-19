import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Brain } from "../storage/brain";
import { ToolRefusal, runTool, valueOf } from "./tool-runner";

const CREATE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const CHANGE = { ...CREATE, destructiveHint: true };

const project = z.string().describe("Nome do projeto, como em list_projects");
const decision = {
  title: z.string().describe("O que foi decidido, em uma frase de até 200 caracteres"),
  reason: z.string().describe("Por que, e o que foi descartado. Até 2.000 caracteres"),
};
const note = {
  title: z.string().describe("Até 150 caracteres"),
  content: z.string().describe("Texto inteiro da nota, em Markdown. Até 20.000 caracteres"),
};

export function registerWriteTools(server: McpServer, brain: DurableObjectStub<Brain>, source: () => string): void {
  server.registerTool(
    "save_context",
    {
      description:
        "Guarda onde o trabalho parou, para outra conversa ou IA retomar. Use quando a pessoa pedir para salvar ou for parar. Cada chamada cria um retrato novo e completo: inclua as pendências que continuam valendo. Decisões vão em record_decision.",
      inputSchema: z.object({
        project,
        goal: z.string().describe("Objetivo atual do trabalho, até 500 caracteres"),
        pending: z.array(z.string()).describe("O que falta, até 20 itens de 300 caracteres. Lista vazia se nada falta"),
        next_step: z.string().describe("A primeira coisa a fazer ao retomar, até 500 caracteres"),
        details: z.string().optional().describe("O que não cabe no resumo, até 20.000 caracteres"),
      }),
      annotations: CREATE,
    },
    ({ project, goal, pending, next_step, details }) =>
      runTool("save_context", async () => {
        const { context, hasLocation } = valueOf(
          await brain.saveContext(project, { goal, pending, nextStep: next_step, details }, source()),
        );
        const reminder = hasLocation
          ? ""
          : " Este projeto ainda não tem local guardado: se você sabe em que pasta ou repositório ele fica, use set_project_location.";
        return `Contexto salvo (id ${context.id}).${reminder}`;
      }),
  );

  server.registerTool(
    "record_decision",
    {
      description:
        "Registra uma decisão tomada pela pessoa, com o motivo. Se ela muda uma decisão em vigor, use replace_decision.",
      inputSchema: z.object({ project, ...decision }),
      annotations: CREATE,
    },
    ({ project, title, reason }) =>
      runTool("record_decision", async () => {
        const saved = valueOf(await brain.recordDecision(project, { title, reason }, source()));
        return `Decisão registrada: ${saved.title} (id ${saved.id}).`;
      }),
  );

  server.registerTool(
    "replace_decision",
    {
      description: "Troca uma decisão em vigor por outra. A antiga continua guardada e aponta para a nova.",
      inputSchema: z.object({ decision_id: z.string().describe("Id da decisão em vigor"), ...decision }),
      annotations: CREATE,
    },
    ({ decision_id, title, reason }) =>
      runTool("replace_decision", async () => {
        const { previous, replacement } = valueOf(
          await brain.supersedeDecision(decision_id, { title, reason }, source()),
        );
        return `Decisão em vigor: ${replacement.title} (id ${replacement.id}). Substituiu: ${previous.title} (id ${previous.id}).`;
      }),
  );

  server.registerTool(
    "save_note",
    {
      description: "Guarda uma informação avulsa do projeto, que não é decisão nem retrato de parada.",
      inputSchema: z.object({ project, ...note }),
      annotations: CREATE,
    },
    ({ project, title, content }) =>
      runTool("save_note", async () => {
        const saved = valueOf(await brain.saveNote(project, { title, content }, source()));
        return `Nota salva: ${saved.title} (id ${saved.id}, versão ${saved.version}).`;
      }),
  );

  server.registerTool(
    "update_note",
    {
      description:
        "Substitui o texto inteiro de uma nota. Leia a nota antes e informe a versão lida: se ela mudou nesse meio-tempo, nada é salvo. A versão anterior fica guardada.",
      inputSchema: z.object({
        note_id: z.string(),
        version: z.number().int().describe("Versão da nota que você leu"),
        ...note,
      }),
      annotations: CHANGE,
    },
    ({ note_id, version, title, content }) =>
      runTool("update_note", async () => {
        const result = valueOf(await brain.updateNote(note_id, { title, content }, version, source()));
        switch (result.status) {
          case "updated":
            return `Nota atualizada: ${result.note.title} (versão ${result.note.version}).`;
          case "not_found":
            throw new ToolRefusal(`A nota ${note_id} não existe.`);
          case "conflict":
            throw new ToolRefusal(
              `Nada foi salvo: a nota está na versão ${result.current.version}, e você leu a ${version}. Refaça a mudança sobre o texto atual:\n\n# ${result.current.title}\n\n${result.current.content}`,
            );
        }
      }),
  );
}
