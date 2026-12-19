import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { exports } from "cloudflare:workers";

/** Liga o cliente MCP oficial ao Worker, sem rede. */
export async function connect(name = "claude-code"): Promise<Client> {
  const client = new Client({ name, version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
      fetch: (url, init) => {
        const headers = new Headers(init?.headers);
        headers.set("host", "localhost");
        headers.set("user-agent", `${name}/1.0.0`);
        return exports.default.fetch(new Request(url, { ...init, headers }));
      },
    }),
  );
  return client;
}

export async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const text = result.content.map((block) => (block.type === "text" ? block.text : "")).join("\n");
  return { text, isError: result.isError === true };
}
