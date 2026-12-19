import type { CallToolResult } from "@modelcontextprotocol/server";
import type { Outcome } from "../storage/brain";

const text = (value: string): CallToolResult => ({ content: [{ type: "text", text: value }] });

/** Recusa que deve ser explicada a quem chamou, sem ser uma falha do servidor. */
export class ToolRefusal extends Error {}

export function valueOf<T>(outcome: Outcome<T>): T {
  if (!outcome.ok) throw new ToolRefusal(outcome.reason);
  return outcome.value;
}

/**
 * Executa uma ferramenta e registra nome, duração e resultado. O log nunca leva
 * argumentos nem conteúdo, e um erro inesperado não expõe detalhes ao cliente.
 */
export async function runTool(tool: string, run: () => Promise<string>): Promise<CallToolResult> {
  const start = Date.now();
  const log = (outcome: string) => console.log(JSON.stringify({ tool, ms: Date.now() - start, outcome }));
  try {
    const result = await run();
    log("ok");
    return text(result);
  } catch (error) {
    if (error instanceof ToolRefusal) {
      log("refused");
      return { ...text(error.message), isError: true };
    }
    log(`error:${error instanceof Error ? error.name : "unknown"}`);
    return {
      ...text("Erro interno no Retoma. A operação pode não ter sido concluída; confira antes de repetir."),
      isError: true,
    };
  }
}
