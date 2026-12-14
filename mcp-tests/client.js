// Minimal MCP client: starts accessflow-mcp-server over stdio with the values in .env.
//   node client.js                      -> list tools with their input schemas
//   node client.js <tool> '<json args>' -> call a tool and print the result
import 'dotenv/config';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverEntry = path.join(here, 'node_modules/accessflow-mcp-server/dist/index.js');

export async function connect() {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverEntry],
    env: { NODE_USE_ENV_PROXY: '1', ...process.env, LOG_LEVEL: process.env.LOG_LEVEL || 'error' },
    stderr: 'ignore',
  });
  const client = new Client({ name: 'mcp-qa', version: '1.0.0' });
  await client.connect(transport);
  return client;
}

/** Calls a tool; returns { isError, text, json } (json when the text parses). */
export async function call(client, name, args = {}) {
  const res = await client.callTool({ name, arguments: args });
  const text = (res.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  let json;
  try { json = JSON.parse(text); } catch { json = undefined; }
  return { isError: !!res.isError, text, json };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const client = await connect();
  const [tool, args] = process.argv.slice(2);
  if (!tool) {
    const { tools } = await client.listTools();
    for (const t of tools) console.log(`## ${t.name}\n${t.description}\n${JSON.stringify(t.inputSchema, null, 1)}\n`);
  } else {
    const r = await call(client, tool, args ? JSON.parse(args) : {});
    console.log(r.isError ? '[isError]' : '', r.json ? JSON.stringify(r.json, null, 2) : r.text);
  }
  await client.close();
}
