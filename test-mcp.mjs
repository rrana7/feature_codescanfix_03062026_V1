import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

async function testServer(name, url) {
  console.log(`\n--- Testing ${name} at ${url} ---`);
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(url));

  try {
    await client.connect(transport);
    console.log(`[${name}] Connected successfully`);
    const { tools } = await client.listTools();
    console.log(`[${name}] Found ${tools.length} tool(s):`);
    tools.forEach(t => console.log(`  - ${t.name}: ${t.description?.slice(0, 80)}`));
    await client.close();
  } catch (error) {
    console.error(`[${name}] Failed:`, error.message || error);
  }
}

await testServer('fetch', 'http://localhost:3001/mcp');
await testServer('sec-edgar', 'http://localhost:3002/mcp');
