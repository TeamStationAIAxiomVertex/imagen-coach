import { spawn } from "node:child_process";

const child = spawn(process.execPath, ["mcp/sonia-okf-google-docs-server.mjs"], { stdio: ["pipe", "pipe", "pipe"] });
const pending = [];
let buffer = "";
child.stdout.on("data", (chunk) => {
  buffer += chunk.toString("utf8");
  let index;
  while ((index = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (line) pending.push(JSON.parse(line));
  }
});

function send(id, method, params = {}) {
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
}

async function nextResponse() {
  for (let i = 0; i < 50; i += 1) {
    if (pending.length) return pending.shift();
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Timed out waiting for MCP response");
}

send(1, "initialize", { protocolVersion: "2025-06-18" });
const init = await nextResponse();
if (init.result?.serverInfo?.name !== "sonia-okf-google-docs-context") throw new Error("MCP initialize failed");

send(2, "resources/list");
const listed = await nextResponse();
const resources = listed.result?.resources || [];
if (resources.length < 5) throw new Error(`Expected at least 5 resources, got ${resources.length}`);
if (!resources.some((resource) => resource.uri === "sonia://okf/context")) throw new Error("Missing OKF context resource");
if (resources.some((resource) => /secret|token|password/i.test(JSON.stringify(resource)))) throw new Error("Resource list leaks sensitive labels");

send(3, "resources/read", { uri: "sonia://okf/context" });
const context = await nextResponse();
const text = context.result?.contents?.[0]?.text || "";
if (!text.includes("Ontology Knowledge Framework")) throw new Error("OKF context text missing framework label");
if (!text.includes("credentialsStoredInRepo")) throw new Error("OKF context text missing credential boundary");

send(4, "tools/list");
const tools = await nextResponse();
if ((tools.result?.tools || []).length !== 0) throw new Error("OKF MCP server must not expose tools");

child.stdin.end();
await new Promise((resolve) => child.once("close", resolve));
console.log(`Sonia OKF MCP test passed with ${resources.length} resources.`);
