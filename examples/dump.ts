// Print what a client gets from one of the example servers: the instructions as sent and the
// tool list, with their sizes. This is step 1 of an audit: measure what is sent, not what is
// written.
//
//   npx tsx dump.ts before
//   npx tsx dump.ts after
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

const which = process.argv[2] ?? "before";
const { server } = (await import(`./${which}.ts`)) as {
  server: { connect: (transport: unknown) => Promise<void> };
};

const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
await server.connect(serverSide);
const client = new Client({ name: "dump", version: "0" });
await client.connect(clientSide);

const instructions = client.getInstructions() ?? "";
const { tools } = await client.listTools();

console.log(`instructions: ${instructions.length} characters`);
console.log(`tools: ${tools.length}, ${JSON.stringify(tools).length} bytes`);
for (const tool of tools) {
  console.log(
    `- ${tool.name} | ${(tool.description ?? "").length} chars | annotations: ${JSON.stringify(tool.annotations ?? null)}`,
  );
}
if (process.argv.includes("--full")) {
  console.log("\n--- instructions as sent ---\n" + instructions);
  console.log("\n--- tools/list ---\n" + JSON.stringify(tools, null, 2));
}
