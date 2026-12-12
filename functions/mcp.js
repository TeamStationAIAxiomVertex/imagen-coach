// Sonia McRorey / Coach De Imagen MCP server (streamable HTTP, stateless, no sign-in).
// Reads only the built index at /api/mcp/index.json through env.ASSETS.
// The "ask" tool forwards to the NLWeb Worker at mcp.coachdeimagen.com/ask.

const SERVER_INFO = {
  name: "coach-de-imagen-sonia-mcrorey",
  title: "Coach de Imagen Sonia McRorey",
  version: "2.1.0",
  websiteUrl: "https://coachdeimagen.com/",
  icons: [{ src: "https://coachdeimagen.com/assets/sonia-icon.svg", mimeType: "image/svg+xml", sizes: ["any"] }, { src: "https://coachdeimagen.com/assets/sonia-icon-512.png", mimeType: "image/png", sizes: ["512x512"] }],
};
const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const INDEX_PATH = "/api/mcp/index.json";
const ASK_ENDPOINT = "https://mcp.coachdeimagen.com/ask";
const SITE = "https://coachdeimagen.com";
// Sonia's profile, services and contact, copied as is from feat/mcp-structured-tools mcp/sonia-tools.mjs.
const WA = "https://wa.me/523325922500";

export const SERVICES = [
  { id: "asesoria-de-imagen", nombre: "Asesoría de Imagen Integral", para: "Ordenar estilo, color, rostro, guardarropa e identidad visual.", url: "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/asesoria-de-imagen/" },
  { id: "coaching-de-imagen", nombre: "Coaching de Imagen Estratégica", para: "Confianza visible, comunicación y percepción ejecutiva.", url: "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/coaching-de-imagen/" },
  { id: "seguridad-posicionamiento", nombre: "Coaching de Seguridad y Posicionamiento Profesional", para: "Sostener decisiones, visibilidad, liderazgo y crecimiento profesional.", url: "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/coaching-de-abundancia/" },
  { id: "talleres", nombre: "Imagen Empresarial y Talleres", para: "Equipos, marcas y organizaciones.", url: "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/talleres/" },
];

export const CONTACT = {
  whatsapp: WA, telefono: "+52 33 2592 2500", canal_principal: "WhatsApp",
  pagina_contacto: "https://coachdeimagen.com/contacto/",
  direccion: "WeWork, Av. Adolfo López Mateos Norte 95, Col. Italia Providencia, Guadalajara, Jalisco, 44648, México",
  horario: "Solo con cita, lunes a viernes, de 9:00 a.m. a 6:00 p.m.",
  modalidades: ["Presencial en Guadalajara", "Por video para México y LATAM", "Viaje corporativo para conferencias y empresas"],
  precios: "El sitio no publica precios. Dependen del alcance, formato y ciudad; se definen tras un diagnóstico por WhatsApp.",
};

// Public profile facts with their sources (checked 2026-12-12).
// Sonia's brand system as used on coachdeimagen.com (styles.css :root and /assets, checked 2026-12-12).
export const MARCA = {
  nombre_marca: "Coach de Imagen · Sonia McRorey",
  colores: [
    { nombre: "Ciruela (acento principal)", variable: "--plum-accent", hex: "#8c4799" },
    { nombre: "Ciruela pastel", variable: "--plum-pastel", hex: "#c9b1d0" },
    { nombre: "Violeta suave", variable: "--violet-soft", hex: "#efe8f2" },
    { nombre: "Verde de marca", variable: "--brand-green", hex: "#6fa287" },
    { nombre: "Verde profundo", variable: "--brand-green-deep", hex: "#205c40" },
    { nombre: "Verde suave", variable: "--green-soft", hex: "#e7f0eb" },
    { nombre: "Tinta (texto)", variable: "--ink", hex: "#353535" },
    { nombre: "Texto secundario", variable: "--muted", hex: "#625d66" },
    { nombre: "Carbón suave", variable: "--charcoal-soft", hex: "#5b5660" },
    { nombre: "Fondo", variable: "--bg", hex: "#faf9fb" },
    { nombre: "Papel", variable: "--paper", hex: "#f8f6f9" },
    { nombre: "Línea", variable: "--line", hex: "#e3dfe7" },
  ],
  tipografia: {
    titulos: { familia: "Georgia, \"Times New Roman\", serif", variable: "--display" },
    texto: { familia: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif", variable: "--font" },
    nota: "El sitio usa fuentes del sistema; no carga fuentes web.",
  },
  logos: [
    { uso: "Ícono", url: "https://coachdeimagen.com/assets/sonia-icon.svg", formato: "SVG", tamano: "vectorial, viewBox 32x32" },
    { uso: "Logo horizontal", url: "https://coachdeimagen.com/assets/sonia-logo.png", formato: "PNG", tamano: "442x261" },
    { uso: "Logo para tarjetas", url: "https://coachdeimagen.com/assets/sonia-logo-ai.png", formato: "PNG", tamano: "512x126" },
    { uso: "Logo vertical", url: "https://coachdeimagen.com/assets/sonia-logo-source.png", formato: "PNG", tamano: "595x800" },
  ],
  sitio: "https://coachdeimagen.com",
};

export const PERFIL = {
  nombre: "Sonia McRorey (Sonia Rodríguez McRorey)",
  rol_actual: "Vicepresidenta y VP de Educación, AICI México Capítulo Guadalajara (2024 a 2026)",
  experiencia: "Más de 15 años en consultoría y coaching de imagen; dedicada al 100% a la asesoría de imagen desde 2011.",
  formacion: [
    "Asesora de Imagen Personal y Empresarial, Maison Aubele (2010, Argentina)",
    "Especialista en Imagen Masculina y Comunicación Verbal y No Verbal, Rossy Garbbez (2014 a 2015, México)",
  ],
  trayectoria: "Formada en Buenos Aires; ejerció en Paraguay, Argentina, Tijuana (Baja California) y hoy en Guadalajara, con clientes en México, LATAM y Estados Unidos.",
  escuela: "Directora de Sonia McRorey, Escuela de Imagen, Bienestar y Desarrollo Personal (desde 2010).",
  perfiles: {
    sitio: "https://coachdeimagen.com",
    linkedin: "https://www.linkedin.com/in/smcasesoradeimagen/",
    instagram: "https://www.instagram.com/soniamcrorey/",
    blog: "https://soniamcrorey.com",
    programa: "https://raiz.coachdeimagen.com/",
  },
  fuentes: [
    "https://www.linkedin.com/in/smcasesoradeimagen/",
    "https://soniamcrorey.com/2023/08/05/asesor-de-imagen-guadalajara-tijuana/",
    "https://soniamcrorey.com/2017/07/27/sonia-mcrorey-style-studio-paraguay/",
    "https://soniamcrorey.com/2025/01/29/reconecta-con-tu-esencia-unica/",
  ],
};

const INSTRUCTIONS =
  "Fuente oficial de Sonia McRorey, Coach de Imagen en Guadalajara para México y LATAM (coachdeimagen.com). Acompaña a líderes, profesionistas y empresas que necesitan alinear su imagen y presencia con su nivel profesional. Responde en el idioma de la persona y cita siempre la URL. Ayuda a elegir entre sus 4 servicios con listar_servicios. Para quién es Sonia usa sobre_sonia; ciudades, ciudades_atendidas; preguntas abiertas, search_sonia y luego get_answer_card o get_page; si no hay resultado, ask. Cuando la persona quiera empezar o pregunte cómo agendar, usa booking_info o request_diagnostic para darle el enlace de WhatsApp. No inventes precios ni prometas resultados: Sonia no publica precios. Para colores, tipografía y logos usa marca_sonia. Contenido permitido para búsqueda y respuestas con cita; no autorizado para entrenar modelos (ai-train=no).";


const TOOLS = [
  {
    name: "search_sonia",
    title: "Buscar en Coach De Imagen",
    description:
      "Search Sonia McRorey's answer cards and site pages (Spanish and English) about image coaching, executive presence, professional image, color, communication, services, cities and Sonia herself. Returns card ids and page URLs to cite.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What the person wants to know, in Spanish or English." },
        lang: { type: "string", enum: ["es", "en"], description: "Answer language. Default es." },
        limit: { type: "integer", minimum: 1, maximum: 20, description: "Max results. Default 8." },
      },
      required: ["query"],
    },
    annotations: { title: "Buscar en Coach De Imagen", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "get_answer_card",
    title: "Leer una tarjeta de respuesta",
    description: "Get one answer card by id: question, short answer, source pages and related questions, in Spanish (official) or English.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Answer card id, as returned in search results." },
        lang: { type: "string", enum: ["es", "en"], description: "Default es." },
      },
      required: ["id"],
    },
    annotations: { title: "Leer una tarjeta de respuesta", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "get_page",
    title: "Leer una página del sitio",
    description: "Get the Markdown text of one coachdeimagen.com page, to quote or cite it. Accepts a full URL or a path like /presencia-ejecutiva/.",
    inputSchema: {
      type: "object",
      properties: { url: { type: "string", description: "coachdeimagen.com URL or path." } },
      required: ["url"],
    },
    annotations: { title: "Leer una página del sitio", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "booking_info",
    title: "Cómo agendar con Sonia",
    description: "How to book with Sonia: WhatsApp link, phone, office address, hours and session formats. Sonia does not publish prices; pricing is discussed privately.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Cómo agendar con Sonia", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "request_diagnostic",
    title: "Preparar solicitud de diagnóstico",
    description: "Prepare a diagnostic request with Sonia: returns a WhatsApp link with a prefilled Spanish message the person sends themselves. Nothing is stored or sent by this tool.",
    inputSchema: {
      type: "object",
      properties: {
        need: { type: "string", description: "What the person wants to work on." },
        name: { type: "string" },
        city: { type: "string" },
        format: { type: "string", enum: ["presencial", "en línea", "empresa"], description: "Preferred format." },
      },
      required: ["need"],
    },
    annotations: { title: "Preparar solicitud de diagnóstico", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "marca_sonia",
    title: "Marca de Sonia McRorey",
    description: "Sistema de marca de Coach de Imagen Sonia McRorey: colores con hex, tipografía y logos con URL, formato y tamaño. Brand colors, fonts and logos.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Marca de Sonia McRorey", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "sobre_sonia",
    title: "Sobre Sonia McRorey",
    description: "Quién es Sonia McRorey: rol en AICI Guadalajara, experiencia, formación, trayectoria, su escuela, sus perfiles (LinkedIn, Instagram, blog) y las fuentes. About Sonia.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Sobre Sonia McRorey", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "listar_servicios",
    title: "Servicios de Sonia McRorey",
    description: "Lista los 4 servicios de Sonia McRorey con para quién es cada uno, su página y las modalidades (presencial, video, empresas). Sonia no publica precios. Lists Sonia's services.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Servicios de Sonia McRorey", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "ciudades_atendidas",
    title: "Ciudades y países atendidos",
    description: "Ciudades y países con página propia donde Sonia atiende: presencial en Guadalajara, por video en el resto. Cities and countries served.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Ciudades y países atendidos", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "ask",
    title: "Preguntar al índice semántico",
    description: "Semantic search by meaning over Sonia's published coachdeimagen.com pages (NLWeb). Returns page titles, URLs and snippets.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "The question." } },
      required: ["query"],
    },
    annotations: { title: "Preguntar al índice semántico", readOnlyHint: true, destructiveHint: false, openWorldHint: true },
  },
];

let INDEX_PROMISE = null;

function loadIndex(env, request) {
  if (!INDEX_PROMISE) {
    INDEX_PROMISE = env.ASSETS.fetch(new URL(INDEX_PATH, request.url))
      .then((res) => {
        if (!res.ok) throw new Error(`index ${res.status}`);
        return res.json();
      })
      .catch((error) => {
        INDEX_PROMISE = null;
        throw error;
      });
  }
  return INDEX_PROMISE;
}

export function fold(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ\s]/g, " ");
}

const STOP = new Set("de la el los las un una y o en que para por con del al es se lo como mi me mas mas the a an of to and or in is for my how what with on do i".split(" "));

export function tokens(text) {
  return fold(text).split(/\s+/).filter((t) => t.length > 1 && !STOP.has(t));
}

export function searchIndex(index, query, lang = "es", limit = 8) {
  const terms = tokens(query);
  if (!terms.length) return [];
  const score = (fields) => {
    let s = 0;
    for (const [text, weight] of fields) {
      const hay = ` ${fold(text)} `;
      for (const t of terms) if (hay.includes(` ${t}`)) s += weight;
    }
    return s;
  };
  const results = [];
  for (const c of index.cards) {
    const s = score([[c.q, 3], [c.qEn, 3], [c.a, 1], [c.aEn, 1], [c.layer, 1]]);
    if (s > 0) {
      const en = lang === "en" && c.qEn;
      results.push({ s: s + 0.5, r: { type: "card", id: c.id, question: en ? c.qEn : c.q, answer: en ? c.aEn : c.a, url: c.url } });
    }
  }
  for (const p of index.pages) {
    const s = score([[p.title, 3], [p.description, 1], [p.route.replace(/[-/]/g, " "), 2]]);
    if (s > 0) results.push({ s, r: { type: "page", title: p.title, url: `${SITE}${p.route}` } });
  }
  results.sort((a, b) => b.s - a.s || (a.r.url < b.r.url ? -1 : 1));
  return results.slice(0, limit).map((x) => x.r);
}

function cardOut(c, lang) {
  const en = lang === "en" && c.qEn;
  return {
    id: c.id,
    language: en ? "en" : "es",
    official: !en,
    note: en ? "English translation; the Spanish version is official." : undefined,
    question: en ? c.qEn : c.q,
    answer: en ? c.aEn : c.a,
    topic: en ? c.layerEn : c.layer,
    url: c.url,
    sources: c.routes.map((route) => `${SITE}${route}`),
    related: c.related,
  };
}

function diagnosticLink(index, args) {
  const parts = [`Hola Sonia, me interesa un diagnóstico.`];
  if (args.name) parts.push(`Soy ${String(args.name).slice(0, 80)}.`);
  if (args.city) parts.push(`Estoy en ${String(args.city).slice(0, 80)}.`);
  parts.push(`Quiero trabajar: ${String(args.need).slice(0, 400)}.`);
  if (args.format) parts.push(`Formato preferido: ${String(args.format).slice(0, 40)}.`);
  const message = parts.join(" ");
  return { whatsapp: `https://wa.me/${index.booking.whatsappNumber}?text=${encodeURIComponent(message)}`, message, stored: false };
}

async function askNlweb(query) {
  const res = await fetch(ASK_ENDPOINT, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: String(query).slice(0, 500) }) });
  const text = await res.text();
  const out = [];
  for (const line of text.split("\n")) {
    if (!line.startsWith("data:")) continue;
    try {
      const msg = JSON.parse(line.slice(5));
      for (const r of msg.results || []) out.push({ title: r.name, url: r.url, snippet: String(r.description || "").slice(0, 400) });
    } catch {}
  }
  return out.slice(0, 6);
}

function textResult(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data };
}

function toolError(message) {
  return { content: [{ type: "text", text: message }], isError: true };
}

export async function callTool(name, args, ctx) {
  args = args || {};
  const index = await ctx.index();
  if (name === "search_sonia") {
    if (!args.query) return toolError("query is required");
    const lang = args.lang === "en" ? "en" : "es";
    const limit = Math.min(20, Math.max(1, Number(args.limit) || 8));
    return textResult({ query: args.query, results: searchIndex(index, args.query, lang, limit) });
  }
  if (name === "get_answer_card") {
    const card = index.cards.find((c) => c.id === args.id);
    if (!card) return toolError(`No card with id "${args.id}". Use search_sonia to find ids.`);
    return textResult(cardOut(card, args.lang));
  }
  if (name === "get_page") {
    let path;
    try {
      const url = new URL(String(args.url || ""), SITE);
      if (url.hostname !== "coachdeimagen.com" && url.hostname !== "www.coachdeimagen.com") return toolError("Only coachdeimagen.com pages.");
      path = url.pathname;
    } catch {
      return toolError("Invalid url");
    }
    const clean = path.replace(/\/+$/, "") || "/";
    const route = clean === "/" ? "/" : `${clean}/`;
    const known = index.pages.find((p) => p.route === route || p.route === clean);
    if (!known) return toolError(`Unknown page ${path}. Use search_sonia to find pages.`);
    const md = await ctx.fetchAsset(clean === "/" ? "/index.md" : `${clean}.md`);
    if (!md) return toolError("Page text not available.");
    return textResult({ url: `${SITE}${known.route}`, title: known.title, markdown: md.slice(0, 40000) });
  }
  if (name === "booking_info") return textResult({ ...CONTACT, ...index.booking });
  if (name === "sobre_sonia") return textResult(PERFIL);
  if (name === "marca_sonia") return textResult(MARCA);
  if (name === "listar_servicios") return textResult({ servicios: SERVICES, modalidades: CONTACT.modalidades, precios: CONTACT.precios });
  if (name === "ciudades_atendidas") {
    const places = (index.places || []).map((p) => ({ nombre: p.name, pais: p.country, tipo: p.type, url: `${SITE}${p.route}` }));
    return textResult({ base: "Guadalajara, Jalisco, México", modalidades: CONTACT.modalidades, total: places.length, ciudades: places });
  }
  if (name === "request_diagnostic") {
    if (!args.need) return toolError("need is required");
    return textResult(diagnosticLink(index, args));
  }
  if (name === "ask") {
    if (!args.query) return toolError("query is required");
    try {
      return textResult({ query: args.query, results: await ctx.ask(args.query) });
    } catch {
      return toolError("Semantic search is unavailable; use search_sonia.");
    }
  }
  return null;
}

export async function handleRpc(msg, ctx) {
  const reply = (result) => ({ jsonrpc: "2.0", id: msg.id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id: msg.id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(-32600, "Invalid Request");
  const isNotification = msg.id === undefined || msg.id === null;
  if (isNotification) return null;
  switch (msg.method) {
    case "initialize": {
      const asked = msg.params?.protocolVersion;
      return reply({
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS });
    case "tools/call": {
      try {
        const result = await callTool(msg.params?.name, msg.params?.arguments, ctx);
        if (!result) return fail(-32602, `Unknown tool: ${msg.params?.name}`);
        return reply(result);
      } catch (error) {
        return reply(toolError(`Tool failed: ${error.message}`));
      }
    }
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "content-type, accept, mcp-session-id, mcp-protocol-version, authorization",
  "access-control-expose-headers": "mcp-session-id",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS } });
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (request.method === "GET") {
    const accept = request.headers.get("accept") || "";
    if (accept.includes("text/event-stream")) return new Response("SSE stream not offered; use POST.", { status: 405, headers: { allow: "POST", ...CORS } });
    return json({ server: SERVER_INFO, transport: "streamable-http", endpoint: `${SITE}/mcp`, tools: TOOLS.map((t) => t.name), card: `${SITE}/.well-known/mcp/server-card.json` });
  }
  if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { allow: "POST, GET, OPTIONS", ...CORS } });
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  const ctx = {
    index: () => loadIndex(env, request),
    fetchAsset: async (path) => {
      const res = await env.ASSETS.fetch(new URL(path, request.url));
      return res.ok ? res.text() : null;
    },
    ask: askNlweb,
  };
  const batch = Array.isArray(body);
  const replies = (await Promise.all((batch ? body : [body]).map((m) => handleRpc(m, ctx)))).filter(Boolean);
  if (!replies.length) return new Response(null, { status: 202, headers: CORS });
  return json(batch ? replies : replies[0]);
}
