import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Boots the real Pages runtime (wrangler pages dev, reading wrangler.jsonc) on
// the built dist and asserts the contract of every backend behavior: HTML,
// markdown negotiation, assets, bot-auth directory, both APIs, 404, redirects.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WRANGLER = path.join(ROOT, "node_modules", ".bin", "wrangler");
const READY_TIMEOUT_MS = 90_000;

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitUntilReady(base, child) {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`wrangler exited early with code ${child.exitCode}`);
    try {
      const res = await fetch(`${base}/`, { redirect: "manual" });
      await res.arrayBuffer();
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error(`wrangler pages dev not ready after ${READY_TIMEOUT_MS} ms`);
}

const validEvent = {
  eventName: "whatsapp_handoff",
  site: "main",
  route: "/",
  placement: "hero",
  targetType: "whatsapp",
  targetPath: "https://wa.me/1",
  ctaLabel: "Agendar",
};

const MCP_HEADERS = { "content-type": "application/json", accept: "application/json, text/event-stream" };
const rpc = (id, method, params) => ({ jsonrpc: "2.0", id, method, params });
const toolData = (text) => JSON.parse(text).result.structuredContent;

function mcpChecks() {
  const call = (name, args) => rpc(9, "tools/call", { name, arguments: args });
  return [
    { name: "mcp initialize", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "1" } }), status: 200, type: "application/json", body: (text) => JSON.parse(text).result.serverInfo.name === "coach-de-imagen-sonia-mcrorey" },
    { name: "mcp initialized notification", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: { jsonrpc: "2.0", method: "notifications/initialized" }, status: 202 },
    { name: "mcp descriptions name no other tool", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(2, "tools/list"), status: 200, body: (text) => { const tools = JSON.parse(text).result.tools; const names = tools.map((t) => t.name); return tools.length === 10 && tools.every((t) => { const texts = [t.description, ...Object.values(t.inputSchema?.properties || {}).map((p) => p.description || "")].join(" "); return names.every((other) => other === t.name || !new RegExp(`\\b${other}\\b`).test(texts)) && t.annotations?.title === t.title; }); } },
    { name: "mcp tools/list", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(2, "tools/list"), status: 200, body: (text) => ["search_sonia", "get_answer_card", "get_page", "booking_info", "sobre_sonia", "listar_servicios", "ciudades_atendidas", "request_diagnostic", "ask", "marca_sonia"].every((name) => JSON.parse(text).result.tools.some((tool) => tool.name === name && tool.annotations?.readOnlyHint === true && tool.annotations?.destructiveHint === false)) },
    { name: "mcp listing png icon", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(4, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "1" } }), status: 200, body: (text) => { const i = JSON.parse(text).result.serverInfo.icons; return i.length === 2 && i[1].src.endsWith("/assets/sonia-icon-512.png") && i[1].mimeType === "image/png" && i[1].sizes[0] === "512x512"; } },
    { name: "mcp listing serverInfo", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(4, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "1" } }), status: 200, body: (text) => { const r = JSON.parse(text).result; return r.serverInfo.title === "Coach de Imagen Sonia McRorey" && r.serverInfo.websiteUrl === "https://coachdeimagen.com/" && r.serverInfo.icons[0].src.endsWith("/assets/sonia-icon.svg") && /request_diagnostic/.test(r.instructions); } },
    { name: "mcp marca_sonia", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("marca_sonia", {}), status: 200, body: (text) => toolData(text).colores.some((c) => c.hex === "#8c4799") && toolData(text).logos.length === 4 && /Georgia/.test(toolData(text).tipografia.titulos.familia) },
    { name: "mcp sobre_sonia 15 years", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("sobre_sonia", {}), status: 200, body: (text) => /Más de 15 años/.test(toolData(text).experiencia) },
    { name: "mcp search_sonia", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("search_sonia", { query: "presencia ejecutiva" }), status: 200, body: (text) => toolData(text).results.length > 0 },
    { name: "mcp get_answer_card en", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("get_answer_card", { id: "que-es-coaching-de-imagen", lang: "en" }), status: 200, body: (text) => toolData(text).language === "en" && toolData(text).url.includes("/respuestas/") },
    { name: "mcp get_page", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("get_page", { url: "https://coachdeimagen.com/presencia-ejecutiva/" }), status: 200, body: (text) => toolData(text).markdown.startsWith("#") },
    { name: "mcp get_page other host", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("get_page", { url: "https://example.com/" }), status: 200, body: (text) => JSON.parse(text).result.isError === true },
    { name: "mcp booking_info", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("booking_info", {}), status: 200, body: (text) => toolData(text).whatsappNumber === "523325922500" && /no publica precios/.test(toolData(text).prices) },
    { name: "mcp booking_info has CONTACT", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("booking_info", {}), status: 200, body: (text) => toolData(text).telefono === "+52 33 2592 2500" && /WeWork/.test(toolData(text).direccion) && toolData(text).modalidades.length === 3 && /no publica precios/.test(toolData(text).precios) },
    { name: "mcp sobre_sonia", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("sobre_sonia", {}), status: 200, body: (text) => /AICI/.test(toolData(text).rol_actual) && toolData(text).formacion.length === 2 && toolData(text).perfiles.linkedin.includes("smcasesoradeimagen") && toolData(text).fuentes.length > 0 },
    { name: "mcp listar_servicios", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("listar_servicios", {}), status: 200, body: (text) => toolData(text).servicios.length === 4 && toolData(text).servicios.every((s) => s.para && s.url.startsWith("https://coachdeimagen.com/")) && toolData(text).modalidades.length === 3 && !/\$\s?\d|MXN|USD/.test(text) },
    { name: "mcp ciudades_atendidas", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("ciudades_atendidas", {}), status: 200, body: (text) => toolData(text).ciudades.some((c) => c.url === "https://coachdeimagen.com/guadalajara") && toolData(text).ciudades.length >= 10 },
    { name: "mcp request_diagnostic", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("request_diagnostic", { need: "presencia ejecutiva" }), status: 200, body: (text) => toolData(text).whatsapp.startsWith("https://wa.me/523325922500?text=") },
    { name: "mcp unknown method", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(3, "nope"), status: 200, body: (text) => JSON.parse(text).error.code === -32601 },
    { name: "mcp no SSE stream", path: "/mcp", headers: { accept: "text/event-stream" }, status: 405 },
  ];
}

function checks(asset) {
  return [
    { name: "html home", path: "/", status: 200, type: "text/html" },
    { name: "markdown home", path: "/", headers: { accept: "text/markdown" }, status: 200, type: "text/markdown", body: (text) => text.startsWith("#") },
    { name: "markdown article", path: "/imagen-presencia/encuentra-tu-estilo/", headers: { accept: "text/markdown" }, status: 200, type: "text/markdown", body: (text) => text.startsWith("#") },
    { name: "static asset", path: `/assets/optimized/${asset}`, status: 200, type: "image/webp" },
    { name: "bot-auth directory", path: "/.well-known/http-message-signatures-directory", status: 200, type: "application/http-message-signatures-directory+json", body: (text) => Array.isArray(JSON.parse(text).keys) },
    { name: "bot-auth rejects POST", path: "/.well-known/http-message-signatures-directory", method: "POST", status: 405 },
    { name: "fx pricing MXN", path: "/api/fx-pricing?amount=1000&currency=MXN", status: 200, type: "application/json", body: (text) => JSON.parse(text).canonical?.currency === "MXN" },
    { name: "fx pricing needs amount", path: "/api/fx-pricing", status: 400 },
    { name: "conversion event accepted", path: "/api/conversion-event", method: "POST", headers: { "content-type": "application/json", origin: "https://coachdeimagen.com" }, payload: validEvent, status: 202, body: (text) => JSON.parse(text).accepted === true },
    { name: "conversion event bad origin", path: "/api/conversion-event", method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, payload: validEvent, status: 403 },
    { name: "unknown route 404", path: "/no-existe-xyz/", status: 404 },
    ...mcpChecks(),
    { name: "real .md file is markdown", path: "/contacto.md", status: 200, type: "text/markdown", body: (text) => !/<html[\s>]|<!doctype html/i.test(text) && text.trim().length > 0 },
    { name: "missing .md is markdown 404", path: "/no-existe-xyz.md", status: 404, type: "text/markdown", body: (text) => text.startsWith("# ") && !/<html[\s>]|<!doctype html/i.test(text) },
    { name: "real .md revalidation not 404", path: "/contacto.md", headers: { "if-none-match": "*" }, status: [200, 304] },
    { name: "HEAD missing .md is 404", path: "/no-existe-xyz.md", method: "HEAD", status: 404, type: "text/markdown" },
    { name: "legacy redirect", path: "/articulos/aprende-a-resaltar-tus-proporciones", status: 301, location: "/imagen-presencia/aprende-a-resaltar-tus-proporciones" },
  ];
}

async function runCheck(base, check) {
  const res = await fetch(`${base}${check.path}`, {
    method: check.method || "GET",
    headers: check.headers,
    body: check.payload ? JSON.stringify(check.payload) : undefined,
    redirect: "manual",
  });
  const text = await res.text();
  const problems = [];
  const statuses = Array.isArray(check.status) ? check.status : [check.status];
  if (!statuses.includes(res.status)) problems.push(`status ${res.status} != ${check.status}`);
  const type = res.headers.get("content-type") || "";
  if (check.type && !type.startsWith(check.type)) problems.push(`content-type "${type}" !~ ${check.type}`);
  if (check.location && !(res.headers.get("location") || "").includes(check.location)) problems.push(`location "${res.headers.get("location")}"`);
  if (check.body) {
    let ok = false;
    try { ok = check.body(text); } catch { ok = false; }
    if (!ok) problems.push("body assertion failed");
  }
  return problems;
}

const asset = readdirSync(path.join(ROOT, "dist", "assets", "optimized")).find((file) => file.endsWith(".webp"));
if (!asset) throw new Error("No optimized asset in dist; run the build first.");

const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const child = spawn(WRANGLER, ["pages", "dev", "dist", "--port", String(port), "--ip", "127.0.0.1"], {
  cwd: ROOT,
  detached: true,
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
});
let log = "";
child.stdout.on("data", (chunk) => { log += chunk; });
child.stderr.on("data", (chunk) => { log += chunk; });

let failures = 0;
try {
  await waitUntilReady(base, child);
  for (const check of checks(asset)) {
    const problems = await runCheck(base, check);
    if (problems.length) failures += 1;
    console.log(`${problems.length ? "FAIL" : "PASS"}  ${check.name}${problems.length ? ` — ${problems.join("; ")}` : ""}`);
  }
} catch (error) {
  failures += 1;
  console.error(`FAIL  smoke harness — ${error.message}`);
  console.error(log.split("\n").slice(-20).join("\n"));
} finally {
  // Stop the whole process group (npm/wrangler/workerd) and wait for it, so the
  // next verify step never races a server that is still shutting down.
  const exited = child.exitCode !== null ? Promise.resolve() : new Promise((resolve) => child.once("exit", resolve));
  try { process.kill(-child.pid, "SIGTERM"); } catch { /* already gone */ }
  const timedOut = await Promise.race([exited.then(() => false), new Promise((resolve) => setTimeout(() => resolve(true), 10_000))]);
  if (timedOut) {
    try { process.kill(-child.pid, "SIGKILL"); } catch { /* already gone */ }
  }
}

if (failures) {
  console.error(`Functions smoke test: ${failures} failure(s).`);
  process.exit(1);
}
console.log("Functions smoke test passed.");
