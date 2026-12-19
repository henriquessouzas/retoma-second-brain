import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  localhostAllowedOrigins,
  originValidationResponse,
} from "@modelcontextprotocol/server";
import { toMarkdownFiles } from "./export/markdown";
import { createServer } from "./mcp/server";

export { Brain } from "./storage/brain";

export default {
  async fetch(request, env): Promise<Response> {
    // Ainda não há login. Até existir, só a própria máquina é atendida: publicado
    // por engano, o servidor recusa tudo, e um site aberto no navegador não chega às notas.
    const rejected =
      hostHeaderValidationResponse(request, localhostAllowedHostnames()) ??
      originValidationResponse(request, localhostAllowedOrigins());
    if (rejected) return rejected;

    const brain = env.BRAIN.getByName("principal");
    const { pathname } = new URL(request.url);

    if (pathname === "/export" && request.method === "GET") {
      const files = toMarkdownFiles(await brain.archive());
      return Response.json({ files }, { headers: { "cache-control": "no-store" } });
    }
    if (pathname !== "/mcp") return new Response("Not found", { status: 404 });

    return createMcpHandler((context) => createServer(brain, context.requestInfo)).fetch(request);
  },
} satisfies ExportedHandler<Env>;
