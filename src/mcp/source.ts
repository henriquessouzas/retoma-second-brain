import type { McpServer } from "@modelcontextprotocol/server";

const MAX_LENGTH = 60;

/**
 * Nome da IA que chamou. Clientes do protocolo atual o enviam em cada pedido; os
 * de 2025, só na conexão inicial, que é outro pedido, então vale o User-Agent.
 * É declarado pelo próprio cliente: serve de registro, não de permissão.
 */
export function callSource(server: McpServer, request: Request | undefined): string {
  const declared = server.server.getClientVersion()?.name.trim();
  const userAgent = request?.headers.get("user-agent")?.trim().split(/[\s/]/)[0];
  return (declared || userAgent || "desconhecida").slice(0, MAX_LENGTH).trim();
}
