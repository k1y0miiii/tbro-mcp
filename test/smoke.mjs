// Смоук-тест: поднимает MCP-сервер по stdio, листит тулзы, вызывает их.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const env = { ...process.env, PATH: `${process.env.HOME}/.cargo/bin:${process.env.PATH}` };
const transport = new StdioClientTransport({ command: "node", args: ["build/index.js"], env });
const client = new Client({ name: "smoke", version: "0.0.0" });
await client.connect(transport);

const tools = await client.listTools();
console.log("ТУЛЗЫ:", tools.tools.map((t) => t.name).join(", "));

const f = await client.callTool({ name: "web_fetch", arguments: { url: "https://example.com" } });
const ftext = f.content[0].text;
console.log(`\nweb_fetch example.com → ${ftext.length} символов:\n${ftext.slice(0, 160)}`);

const s = await client.callTool({ name: "web_search", arguments: { query: "rust async book", max_chars: 700 } });
const stext = s.content[0].text;
console.log(`\nweb_search 'rust async book' → ${stext.length} символов (cap 700):\n${stext.slice(0, 500)}`);

await client.close();
console.log("\nSMOKE_OK");
