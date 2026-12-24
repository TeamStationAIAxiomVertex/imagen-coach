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
    { name: "mcp descriptions name no other tool", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(2, "tools/list"), status: 200, body: (text) => { const tools = JSON.parse(text).result.tools; const names = tools.map((t) => t.name); return tools.length === 16 && tools.every((t) => { const texts = [t.description, ...Object.values(t.inputSchema?.properties || {}).map((p) => p.description || "")].join(" "); return names.every((other) => other === t.name || !new RegExp(`\\b${other}\\b`).test(texts)) && t.annotations?.title === t.title; }); } },
    { name: "mcp tools/list", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(2, "tools/list"), status: 200, body: (text) => ["elegir_servicio", "search_sonia", "get_answer_card", "get_page", "booking_info", "sobre_sonia", "listar_servicios", "ciudades_atendidas", "request_diagnostic", "ask", "marca_sonia", "get_publicacion", "explorar_temas"].every((name) => JSON.parse(text).result.tools.some((tool) => tool.name === name && tool.annotations?.readOnlyHint === true && tool.annotations?.destructiveHint === false)) },
    { name: "mcp listing png icon", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(4, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "1" } }), status: 200, body: (text) => { const i = JSON.parse(text).result.serverInfo.icons; return i.length === 2 && i[1].src.endsWith("/assets/sonia-icon-512.png") && i[1].mimeType === "image/png" && i[1].sizes[0] === "512x512"; } },
    { name: "mcp listing serverInfo", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(4, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "1" } }), status: 200, body: (text) => { const r = JSON.parse(text).result; return r.serverInfo.title === "Coach de Imagen Sonia McRorey" && r.serverInfo.websiteUrl === "https://coachdeimagen.com/" && r.serverInfo.icons[0].src.endsWith("/assets/sonia-icon.svg") && /autodiagnostico_presencia/.test(r.instructions) && /elegir_servicio/.test(r.instructions) && /solicitar_diagnostico/.test(r.instructions) && /confirme/.test(r.instructions) && /No agendes fechas/.test(r.instructions) && /idioma de la persona/.test(r.instructions) && /No prometas resultados/.test(r.instructions) && !/\$\s?\d|MXN|USD/.test(r.instructions); } },
    { name: "mcp v3 version and resources capability", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(4, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "1" } }), status: 200, body: (text) => { const r = JSON.parse(text).result; return r.serverInfo.version === "3.0.0" && r.capabilities.resources; } },
    { name: "mcp autodiagnostico questions", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("autodiagnostico_presencia", {}), status: 200, body: (text) => toolData(text).paso === "preguntas" && toolData(text).preguntas.length === 24 },
    { name: "mcp autodiagnostico result", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("autodiagnostico_presencia", { respuestas: { p1: 4, p2: 4, p3: 4, p4: 4, p5: 4, p6: 4, p7: 4, p8: 4, p9: 2, p10: 2, p11: 2, p12: 2, p13: 2, p14: 2, p15: 2, p16: 2, p17: 4, p18: 4, p19: 4, p20: 4, p21: 4, p22: 4, p23: 4, p24: 4 }, situacion: "hablar frente al consejo" }), status: 200, body: (text) => { const d = toolData(text); return d.paso === "resultado" && d.area_prioritaria.area === "presencia_y_comunicacion" && d.servicio.id === "coaching-de-imagen" && d.puntajes.length === 3 && d.primeros_pasos.length === 3 && d.primeros_pasos.every((p) => p.url.startsWith("https://coachdeimagen.com/")) && !/\$\s?\d|MXN|USD/.test(text); } },
    { name: "mcp autodiagnostico team", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("autodiagnostico_presencia", { respuestas: { p1: 3, p2: 3, p3: 3, p4: 3, p5: 3, p6: 3, p7: 3, p8: 3, p9: 3, p10: 3, p11: 3, p12: 3, p13: 3, p14: 3, p15: 3, p16: 3, p17: 3, p18: 3, p19: 3, p20: 3, p21: 3, p22: 3, p23: 3, p24: 3 }, para: "equipo" }), status: 200, body: (text) => toolData(text).servicio.id === "talleres" },
    { name: "mcp solicitar_diagnostico needs confirmation", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("solicitar_diagnostico", { nombre: "Ana", contacto: "ana@example.com", necesidad: "presentar al consejo" }), status: 200, body: (text) => JSON.parse(text).result.isError === true && /confirm/.test(text) },
    { name: "mcp solicitar_diagnostico without bindings falls back to WhatsApp", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("solicitar_diagnostico", { nombre: "Ana", contacto: "ana@example.com", necesidad: "presentar al consejo", confirmado: true }), status: 200, body: (text) => { const d = toolData(text); return d.enviado === false && d.whatsapp.startsWith("https://wa.me/523325922500?text=") && !d.folio; } },
    { name: "mcp solicitar_diagnostico annotations", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(2, "tools/list"), status: 200, body: (text) => { const t = JSON.parse(text).result.tools.find((x) => x.name === "solicitar_diagnostico"); return t.annotations.readOnlyHint === false && t.annotations.destructiveHint === false && t.annotations.openWorldHint === true && t.inputSchema.required.includes("confirmado"); } },
    { name: "mcp mostrar_resultado links widget", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("mostrar_resultado", { servicio: "Coaching de Imagen Estratégica", servicio_url: "https://evil.example/", whatsapp: "javascript:alert(1)", puntajes: [{ nombre: "Presencia", porcentaje: 140 }] }), status: 200, body: (text) => { const r = JSON.parse(text).result; return r._meta.ui.resourceUri === "ui://widget/sonia-resultado-v1.html" && r.structuredContent.servicio_url === "https://coachdeimagen.com/" && r.structuredContent.whatsapp.startsWith("https://wa.me/") && r.structuredContent.puntajes[0].porcentaje === 100; } },
    { name: "mcp widget resource", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(5, "resources/read", { uri: "ui://widget/sonia-resultado-v1.html" }), status: 200, body: (text) => { const c = JSON.parse(text).result.contents[0]; return c.mimeType === "text/html;profile=mcp-app" && c._meta.ui.domain === "https://coachdeimagen.com" && /ui\/initialize/.test(c.text) && !/<script[^>]+src=/.test(c.text); } },
    { name: "mcp marca_sonia", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("marca_sonia", {}), status: 200, body: (text) => toolData(text).colores.some((c) => c.hex === "#8c4799") && toolData(text).logos.length === 4 && /Georgia/.test(toolData(text).tipografia.titulos.familia) },
    { name: "mcp sobre_sonia 15 years", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("sobre_sonia", {}), status: 200, body: (text) => /Más de 15 años/.test(toolData(text).experiencia) },
    { name: "mcp search_sonia", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("search_sonia", { query: "presencia ejecutiva" }), status: 200, body: (text) => toolData(text).results.length > 0 },
    { name: "mcp search_sonia ontology expansion", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("search_sonia", { query: "qué ponerme para una fiesta" }), status: 200, body: (text) => (toolData(text).results[0]?.url || "").includes("como-vestirte-durante-los-festejos") },
    { name: "mcp search_sonia finds archive posts", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("search_sonia", { query: "vestir para una fiesta", limit: 10 }), status: 200, body: (text) => toolData(text).results.some((r) => r.type === "publicacion" && /^p\d+$/.test(r.id)) },
    { name: "mcp get_publicacion", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("get_publicacion", { id: "p12137" }), status: 200, body: (text) => toolData(text).text.length > 200 && toolData(text).url.includes("soniamcrorey.com") },
    { name: "mcp get_page llms-full.txt", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("get_page", { url: "https://coachdeimagen.com/llms-full.txt" }), status: 200, body: (text) => toolData(text).markdown.length > 1000 && toolData(text).url.endsWith("/llms-full.txt") },
    { name: "mcp lists ontology resource", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(30, "resources/list", {}), status: 200, body: (text) => { const r = JSON.parse(text).result.resources; return r.length === 2 && r.some((x) => x.uri === "https://coachdeimagen.com/agent/sonia-ontologia.jsonld" && x.mimeType === "application/ld+json" && !/_sonia|search_|get_|booking_|elegir_|listar_|usa /i.test(x.description)); } },
    { name: "mcp reads ontology resource", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(31, "resources/read", { uri: "https://coachdeimagen.com/agent/sonia-ontologia.jsonld" }), status: 200, body: (text) => { const g = JSON.parse(JSON.parse(text).result.contents[0].text)["@graph"]; const n = (t) => g.filter((x) => x["@type"] === t).length; return n("Persona") === 1 && n("Servicio") === 4 && n("Pregunta") === 37 && g.every((x) => /^sonia:[a-z]+\/[a-z0-9-]+$/.test(x["@id"])); } },
    { name: "mcp index carries llms docs", path: "/api/mcp/index.json", status: 200, body: (text) => { const d = JSON.parse(text).llms; return d.length >= 10 && d.some((x) => x.route === "/llms.txt") && d.some((x) => x.route === "/llms-full.txt") && d.some((x) => x.route === "/llms/servicios.txt"); } },
    { name: "mcp search_sonia answers an off-topic question with nothing", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("search_sonia", { query: "receta de pozole" }), status: 200, body: (text) => toolData(text).results.length === 0 },
    { name: "mcp search_sonia finds llms docs", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("search_sonia", { query: "resumen para asistentes", limit: 20 }), status: 200, body: (text) => toolData(text).results.some((r) => r.type === "llms") },
    { name: "mcp archive posts carry no prices", path: "/api/mcp/posts.json", status: 200, body: (text) => Object.values(JSON.parse(text).posts).every((p) => !/(MXN|USD|Gs\.?)\s*\$?\s*\d|\$\s?\d{2,}|\d{3,}\s*pesos/i.test(p.text)) },
    { name: "mcp explorar_temas list", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("explorar_temas", {}), status: 200, body: (text) => toolData(text).situaciones.length >= 10 },
    { name: "mcp explorar_temas situation", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("explorar_temas", { situacion: "evento_o_festejo" }), status: 200, body: (text) => toolData(text).publicaciones.length > 0 && toolData(text).paginas.length > 0 },
    { name: "mcp get_answer_card en", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("get_answer_card", { id: "que-es-coaching-de-imagen", lang: "en" }), status: 200, body: (text) => toolData(text).language === "en" && toolData(text).url.includes("/respuestas/") },
    { name: "mcp get_page", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("get_page", { url: "https://coachdeimagen.com/presencia-ejecutiva/" }), status: 200, body: (text) => toolData(text).markdown.startsWith("#") },
    { name: "mcp get_page other host", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("get_page", { url: "https://example.com/" }), status: 200, body: (text) => JSON.parse(text).result.isError === true },
    { name: "mcp booking_info", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("booking_info", {}), status: 200, body: (text) => toolData(text).whatsappNumber === "523325922500" && /no publica precios/.test(toolData(text).prices) },
    { name: "mcp booking_info has CONTACT", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("booking_info", {}), status: 200, body: (text) => toolData(text).telefono === "+52 33 2592 2500" && /WeWork/.test(toolData(text).direccion) && toolData(text).modalidades.length === 3 && /no publica precios/.test(toolData(text).precios) },
    { name: "mcp sobre_sonia", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("sobre_sonia", {}), status: 200, body: (text) => /AICI/.test(toolData(text).rol_actual) && toolData(text).formacion.length === 4 && /AICI/.test(toolData(text).membresias) && toolData(text).conferencias.length === 2 &&toolData(text).perfiles.linkedin.includes("smcasesoradeimagen") && toolData(text).fuentes.length > 0 },
    { name: "mcp listar_servicios", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("listar_servicios", {}), status: 200, body: (text) => toolData(text).servicios.length === 4 && toolData(text).servicios.every((s) => s.para && s.url.startsWith("https://coachdeimagen.com/")) && toolData(text).servicios.filter((s) => Array.isArray(s.incluye) && s.incluye.length).length >= 3 && toolData(text).modalidades.length === 3 && !/\$\s?\d|MXN|USD/.test(text) },
    { name: "mcp ciudades_atendidas", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("ciudades_atendidas", {}), status: 200, body: (text) => toolData(text).ciudades.some((c) => c.url === "https://coachdeimagen.com/guadalajara") && toolData(text).ciudades.length >= 10 },
    { name: "mcp request_diagnostic", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("request_diagnostic", { need: "presencia ejecutiva" }), status: 200, body: (text) => toolData(text).whatsapp.startsWith("https://wa.me/523325922500?text=") },
    { name: "mcp descriptions Spanish first, EN line, no ordering", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: rpc(2, "tools/list"), status: 200, body: (text) => JSON.parse(text).result.tools.every((t) => { const d = t.description; const i = d.indexOf(" EN: "); return i > 40 && d.length - i < 220 && !/\b(first|primero|primera|siempre|always|never|nunca|before|after|antes de|después de|instead|en lugar de|en vez de|then|luego)\b/i.test(d) && (t.annotations?.readOnlyHint === true || t.name === "solicitar_diagnostico") && /[áéíóúñ¿]|\b(de|la|el|los|con|para)\b/.test(d.slice(0, i)); }) },
    { name: "mcp elegir_servicio persona", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("elegir_servicio", { situacion: "Acabo de subir a un puesto directivo", para: "persona", enfoque: "presencia_y_comunicacion" }), status: 200, body: (text) => { const d = toolData(text); return d.recomendacion.id === "coaching-de-imagen" && d.recomendacion.url === "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/coaching-de-imagen/" && /confianza visible/.test(d.recomendacion.razon) && d.recomendacion.fuente_razon === d.recomendacion.url && d.whatsapp.startsWith("https://wa.me/523325922500?text=") && /Coaching%20de%20Imagen%20Estrat%C3%A9gica/.test(d.whatsapp) && /no publica precios/.test(d.precios) && d.precio_aprobado === undefined; } },
    { name: "mcp elegir_servicio imagen_visual", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("elegir_servicio", { situacion: "Quiero ordenar mi guardarropa", enfoque: "imagen_visual" }), status: 200, body: (text) => toolData(text).recomendacion.id === "asesoria-de-imagen" && /guardarropa/.test(toolData(text).recomendacion.razon) },
    { name: "mcp elegir_servicio seguridad", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("elegir_servicio", { situacion: "Quiero sostener mis decisiones", para: "persona", enfoque: "seguridad_y_posicionamiento" }), status: 200, body: (text) => toolData(text).recomendacion.id === "seguridad-posicionamiento" && /decisiones/.test(toolData(text).recomendacion.razon) },
    { name: "mcp elegir_servicio equipo always talleres", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("elegir_servicio", { situacion: "Taller para mi equipo de ventas", para: "equipo", enfoque: "imagen_visual" }), status: 200, body: (text) => { const d = toolData(text); return d.recomendacion.id === "talleres" && d.recomendacion.url.endsWith("/talleres/") && /equipos/.test(d.recomendacion.razon) && /Formato preferido: empresa/.test(d.message); } },
    { name: "mcp elegir_servicio equipo no_se", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("elegir_servicio", { situacion: "Algo para la empresa", para: "equipo", enfoque: "no_se" }), status: 200, body: (text) => toolData(text).recomendacion.id === "talleres" },
    { name: "mcp elegir_servicio no_se", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("elegir_servicio", { situacion: "No sé por dónde empezar", para: "persona", enfoque: "no_se" }), status: 200, body: (text) => { const d = toolData(text); return d.recomendacion === null && d.paginas.length === 2 && d.paginas[0].url === "https://coachdeimagen.com/" && d.paginas[1].url === "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/preguntas-frequentes/" && d.paginas.every((p) => p.razon) && d.whatsapp.startsWith("https://wa.me/523325922500?text="); } },
    { name: "mcp elegir_servicio needs situacion", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("elegir_servicio", { para: "persona" }), status: 200, body: (text) => JSON.parse(text).result.isError === true },
    { name: "mcp sobre_sonia foto_oficial, no results when empty", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("sobre_sonia", {}), status: 200, body: (text) => { const d = toolData(text); return d.foto_oficial.url === "https://coachdeimagen.com/assets/sonia-mcrorey-green-blazer-full-body.jpg" && d.foto_oficial.alt.length > 20 && !("resultados_aprobados" in d) && !/testimonio|resultado/i.test(text); } },
    { name: "mcp foto_oficial asset is jpeg", path: "/assets/sonia-mcrorey-green-blazer-full-body.jpg", status: 200, type: "image/jpeg" },
    { name: "mcp listar_servicios PRECIOS", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("listar_servicios", {}), status: 200, body: (text) => toolData(text).precios === "Sonia no publica precios. Se definen después de un diagnóstico por WhatsApp." && toolData(text).precio_aprobado === undefined },
    { name: "mcp booking_info PRECIOS", path: "/mcp", method: "POST", headers: MCP_HEADERS, payload: call("booking_info", {}), status: 200, body: (text) => toolData(text).precios === toolData(text).prices && /diagnóstico por WhatsApp/.test(toolData(text).precios) && toolData(text).precio_aprobado === undefined },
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
    { name: "conectar html", path: "/conectar/", status: 200, type: "text/html", body: (text) => text.includes("https://coachdeimagen.com/mcp") && text.includes("elegir_servicio") && text.includes("/privacidad/") && text.includes("wa.me/523325922500") },
    { name: "conectar markdown", path: "/conectar.md", status: 200, type: "text/markdown", body: (text) => text.startsWith("#") && text.includes("https://coachdeimagen.com/mcp") },
    { name: "legacy redirect", path: "/articulos/aprende-a-resaltar-tus-proporciones", status: 301, location: "/imagen-presencia/aprende-a-resaltar-tus-proporciones/" },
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
