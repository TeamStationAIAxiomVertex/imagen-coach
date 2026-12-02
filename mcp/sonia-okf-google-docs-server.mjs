#!/usr/bin/env node
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const siteUrl = "https://coachdeimagen.com";
const resources = [
  { uri: "sonia://okf/context", name: "Sonia OKF Google Docs context", mimeType: "application/json", path: "content/strategy/sonia-okf-google-docs-context.json", description: "Governed context retrieval manifest for Sonia-only Google Docs, source corpus, ontology and AEO resources." },
  { uri: "sonia://okf/pillar-ontology", name: "Sonia pillar ontology", mimeType: "application/json", path: "content/strategy/sonia-pillar-ontology.json", description: "Source-grounded ontology linking service pillars, audiences, geographies, article clusters and retrieval questions." },
  { uri: "sonia://okf/drive-source-inventory", name: "Sonia Drive source inventory", mimeType: "application/json", path: "content/sonia-knowledge/drive-source-inventory.json", description: "Controlled Sonia-only Drive corpus inventory. This resource is for governance and provenance, not public raw content exposure." },
  { uri: "sonia://okf/drive-quote-bank", name: "Sonia sanitized Drive quote bank", mimeType: "application/json", path: "content/sonia-knowledge/drive-quote-bank.json", description: "Sanitized teaching signals selected from the reviewed Sonia source corpus." },
  { uri: "sonia://okf/aeo-authority-map", name: "Sonia AEO authority map", mimeType: "application/json", path: "content/strategy/sonia-aeo-authority-map.json", description: "Seventy-two priority AEO answer cards used for Cloudflare AI Search and LLM retrieval." }
];
const resourceMap = new Map(resources.map((resource) => [resource.uri, resource]));
const response = (id, result) => ({ jsonrpc: "2.0", id, result });
const errorResponse = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

async function readResource(uri) {
  const resource = resourceMap.get(uri);
  if (!resource) throw new Error(`Unknown resource: ${uri}`);
  const text = await readFile(path.join(root, resource.path), "utf8");
  return { contents: [{ uri: resource.uri, mimeType: resource.mimeType, text }] };
}

async function handle(message) {
  const { id, method, params } = message;
  if (method === "initialize") return response(id, { protocolVersion: params?.protocolVersion || "2025-06-18", serverInfo: { name: "sonia-okf-google-docs-context", version: "2026.10.12" }, capabilities: { resources: {}, tools: {}, prompts: {} }, instructions: "Use Sonia-only governed resources. Do not request or expose raw private Google Docs content, secrets, payment data, old prices or logistics." });
  if (method === "resources/list") return response(id, { resources: resources.map(({ path: _path, ...resource }) => resource) });
  if (method === "resources/read") return response(id, await readResource(params?.uri));
  if (method === "tools/list") return response(id, { tools: [] });
  if (method === "prompts/list") return response(id, { prompts: [] });
  if (method === "ping") return response(id, { ok: true, siteUrl });
  if (method?.startsWith("notifications/")) return null;
  return errorResponse(id, -32601, `Method not found: ${method}`);
}

const rl = createInterface({ input, crlfDelay: Infinity });
for await (const line of rl) {
  const trimmed = line.trim();
  if (!trimmed) continue;
  try {
    const message = JSON.parse(trimmed);
    const result = await handle(message);
    if (result) output.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    output.write(`${JSON.stringify(errorResponse(null, -32603, error.message))}\n`);
  }
}
