import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

// Hub-and-spoke llms files (docs/LLMS_HUB_AND_SPOKE_PRD.md).
// /llms.txt is the hand-written hub. This module writes the seven spokes under
// /llms/ from what the build already rendered: each page's own <title> and meta
// description. No new copy is written here, so spokes cannot drift from pages.

export const LLMS_SPOKES = [
  { file: "servicios.txt", title: "Servicios", summary: "Los procesos de Sonia McRorey y cómo elegir el correcto.", when: "Úsalo cuando la persona quiere saber qué servicio le conviene, cómo funciona o cómo empezar." },
  { file: "metodo.txt", title: "Método y temas", summary: "Definiciones, método y temas centrales del coaching de imagen de Sonia.", when: "Úsalo para explicar qué es un coach de imagen, el método de Sonia o un concepto como presencia ejecutiva." },
  { file: "publicaciones.txt", title: "Publicaciones", summary: "Artículos de Sonia agrupados por ruta de lectura.", when: "Úsalo para recomendar una lectura sobre estilo, color, presencia, liderazgo o seguridad profesional." },
  { file: "mercados.txt", title: "Ciudades y países", summary: "Dónde trabaja Sonia: presencial en Guadalajara, por video en México, LATAM y comunidades hispanas.", when: "Úsalo cuando la persona pregunta por su ciudad o país." },
  { file: "intenciones.txt", title: "Preguntas frecuentes de búsqueda", summary: "Páginas que responden necesidades concretas, como proyectar autoridad o verse más profesional.", when: "Úsalo cuando la pregunta describe un problema y no un servicio." },
  { file: "comparaciones.txt", title: "Comparaciones", summary: "Cómo se diferencia el coaching de imagen de otros enfoques.", when: "Úsalo cuando la persona compara coaching de imagen con styling, consultoría u otros caminos." },
  { file: "preguntas.txt", title: "Respuestas", summary: "Respuestas aprobadas de Sonia, agrupadas por tema, en español (oficial) y en inglés.", when: "Úsalo para buscar una respuesta corta y aprobada a una pregunta específica. También puedes usar la herramienta MCP search_sonia en https://coachdeimagen.com/mcp." },
  { file: "prensa.txt", title: "Prensa", summary: "Menciones de Sonia McRorey en medios externos, verificadas y con enlace a la fuente.", when: "Úsalo cuando necesites una cita externa sobre Sonia. Cita solo lo que aparece aquí, con su enlace." },
];

const SPOKE_BYTE_LIMIT = 12 * 1024;

function pageMeta(distDir, route) {
  const file = route === "/" ? path.join(distDir, "index.html") : path.join(distDir, route.replace(/^\//, ""), "index.html");
  if (!existsSync(file)) throw new Error(`llms spoke: no built page for ${route}`);
  const html = readFileSync(file, "utf8");
  const decode = (text) => text.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const title = decode(html.match(/<title>([^<]*)<\/title>/)?.[1] || route).replace(/\s*\|\s*Sonia(?: McRorey)?\s*$/, "").trim();
  const description = decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] || "").trim();
  return { title, description };
}

function markdownUrl(siteUrl, route) {
  return route === "/" ? `${siteUrl}/index.md` : `${siteUrl}${route.replace(/\/$/, "")}.md`;
}

function line(distDir, siteUrl, route) {
  const { title, description } = pageMeta(distDir, route);
  return `- [${title}](${markdownUrl(siteUrl, route)})${description ? `: ${description}` : ""}`;
}

function spokeText(spoke, sections, { siteUrl, whatsapp, phone }) {
  return [
    `# Coach De Imagen · ${spoke.title}`,
    "",
    `> ${spoke.summary}`,
    "",
    `Índice principal: ${siteUrl}/llms.txt`,
    "",
    "## Cuándo usar este archivo",
    "",
    spoke.when,
    "",
    ...sections.flatMap(([heading, lines]) => (lines.length ? [`## ${heading}`, "", ...lines, ""] : [])),
    "## Siguiente paso",
    "",
    `- WhatsApp: ${whatsapp} (${phone})`,
    `- Contacto: ${siteUrl}/contacto/`,
    "",
    "Uso del contenido: búsqueda y respuestas con cita, sí. Entrenamiento de modelos, no (ai-train=no).",
    "",
  ].join("\n");
}

// routes: { services, authority, semanticHubs, articles, articleHub, clusters, markets, intents, comparisons, knowledgeLayers, hubRoutes, canonical }
export function buildLlmsSpokes(distDir, routes, contact) {
  const { siteUrl } = contact;
  const assigned = new Set(routes.hubRoutes);
  const take = (list) => list.filter((route) => {
    if (assigned.has(route)) return false;
    assigned.add(route);
    return true;
  });
  const lines = (list) => take(list).map((route) => line(distDir, siteUrl, route));

  const clusterSections = routes.clusters.map((cluster) => [cluster.label, lines(cluster.articles.filter((route) => routes.canonical.has(route)))]);
  const publicationSections = [["Archivo", lines([routes.articleHub])], ...clusterSections, ["Otras publicaciones", lines(routes.articles)]];

  const byCountry = new Map();
  for (const market of routes.markets) {
    const country = market.country || market.name;
    if (!byCountry.has(country)) byCountry.set(country, []);
    byCountry.get(country).push(market);
  }
  const marketLines = [...byCountry.entries()].map(([country, markets]) => {
    const kept = markets.filter((market) => take([market.route]).length);
    return kept.length ? `- ${country}: ${kept.map((market) => `[${market.name}](${markdownUrl(siteUrl, market.route)})`).join(", ")}` : null;
  }).filter(Boolean);

  const sections = {
    "servicios.txt": [["Servicios", lines(routes.services)]],
    "metodo.txt": [["Método y definiciones", lines(routes.authority)], ["Temas", lines(routes.semanticHubs)]],
    "publicaciones.txt": publicationSections,
    "mercados.txt": [["Modalidades", ["- Presencial en Guadalajara.", "- Por video para México, LATAM y comunidades hispanas.", "- Viaje corporativo para conferencias y empresas."]], ["Por país", marketLines]],
    "intenciones.txt": [["Necesidades", lines(routes.intents)]],
    "comparaciones.txt": [["Comparaciones", lines(routes.comparisons)]],
    "preguntas.txt": [
      ["Índices", [`- [Preguntas en Markdown](${siteUrl}/api/knowledge/questions.md)`, `- [Respuestas prioritarias](${siteUrl}/aeo/cards/index.md)`]],
      ["Páginas de respuestas", lines(routes.answerPages || [])],
      ["Todas las respuestas en texto (español e inglés)", [`- [respuestas.txt](${siteUrl}/api/knowledge/cards/respuestas.txt)`]],
      ["Grupos de respuestas (JSON, con inglés)", routes.knowledgeLayers.map((layer) => `- [${layer.label}](${siteUrl}/api/knowledge/cards/${layer.id}.json)`)],
    ],
    "prensa.txt": [
      ["Menciones verificadas", (routes.press || []).map((item) => `- ${item.outlet}, ${item.date}: [${item.title}](${item.url})${item.quote ? `. Cita de Sonia: "${item.quote}"` : ""}`)],
      ["Perfil", [`- [Sonia McRorey](${markdownUrl(siteUrl, "/sobre-sonia-mcrorey-asesora-de-imagen")})`, `- [Datos estructurados de prensa](${siteUrl}/agent/press.json)`]],
    ],
  };

  const leftovers = [...routes.canonical].filter((route) => !assigned.has(route)).sort();
  if (leftovers.length) sections["metodo.txt"].push(["Más páginas", lines(leftovers)]);

  const files = new Map();
  for (const spoke of LLMS_SPOKES) {
    const text = spokeText(spoke, sections[spoke.file], contact);
    if (Buffer.byteLength(text) > SPOKE_BYTE_LIMIT) throw new Error(`llms spoke ${spoke.file} is over ${SPOKE_BYTE_LIMIT} bytes`);
    files.set(spoke.file, text);
  }
  return files;
}
