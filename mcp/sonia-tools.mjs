// Structured tools for the Sonia McRorey MCP server (mcp.coachdeimagen.com).
// registerSoniaTools(server, z, knowledge) adds read-only Spanish tools
// grounded only in published coachdeimagen.com pages.

const WA = "https://wa.me/523325922500";
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const json = (o) => ({ content: [{ type: "text", text: JSON.stringify(o) }] });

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
export const PERFIL = {
  nombre: "Sonia McRorey (Sonia Rodríguez McRorey)",
  rol_actual: "Vicepresidenta y VP de Educación, AICI México Capítulo Guadalajara (2024 a 2026)",
  experiencia: "Más de 14 años en consultoría y coaching de imagen; dedicada al 100% a la asesoría de imagen desde 2011.",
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

const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const STOP = new Set("de la el en y a los las un una que es por para con como mi tu su se lo al del o no me te le".split(" "));

export function search(knowledge, query, { kind, limit = 5 } = {}) {
  const terms = norm(query).split(/[^a-z0-9ñ]+/).filter((t) => t.length > 2 && !STOP.has(t));
  if (!terms.length) return [];
  return knowledge.pages
    .filter((p) => !kind || p.kind === kind)
    .map((p) => {
      const t = norm(p.title), b = norm(p.markdown);
      let score = 0;
      for (const w of terms) { if (t.includes(w)) score += 5; const m = b.split(w).length - 1; score += Math.min(m, 10); }
      return { p, score, b };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.p.route.localeCompare(b.p.route))
    .slice(0, limit)
    .map(({ p, score, b }) => {
      const i = Math.max(0, b.indexOf(terms.find((w) => b.includes(w))) - 120);
      return { titulo: p.title, url: p.url, tipo: p.kind, relevancia: score, resumen: p.summary || undefined, extracto: p.markdown.slice(i, i + 400).replace(/\s+/g, " ").trim() };
    });
}

export function registerSoniaTools(server, z, knowledge) {
  const byRoute = new Map(knowledge.pages.map((p) => [p.route, p]));
  const cities = knowledge.pages.filter((p) => p.kind === "pagina" && /Área de servicio|Coach de Imagen en /i.test(p.markdown) && /^\/[a-z-]+\/$/.test(p.route));

  server.tool("listar_servicios", "Lista los 4 servicios de Sonia McRorey (Coach de Imagen) con para quién es cada uno y su página. Lists Sonia's services.", {},
    { title: "Servicios de Sonia McRorey", ...RO },
    async () => json({ servicios: SERVICES, precios: CONTACT.precios, modalidades: CONTACT.modalidades, siguiente_paso: "Usa solicitar_diagnostico para agendar por WhatsApp." }));

  server.tool("contacto_ubicacion_horario", "Dirección, horario, modalidades y WhatsApp de Sonia McRorey en Guadalajara. Where she works, hours and how to contact.", {},
    { title: "Contacto, ubicación y horario", ...RO }, async () => json(CONTACT));

  server.tool("sobre_sonia", "Quién es Sonia McRorey: trayectoria, formación, rol en AICI Guadalajara, enfoque, método y sus perfiles (LinkedIn, Instagram, blog). About Sonia.", {},
    { title: "Sobre Sonia McRorey", ...RO },
    async () => json({ perfil: PERFIL, ...["/sobre-sonia-mcrorey-asesora-de-imagen/", "/metodo-sonia-mcrorey/"].map((r) => byRoute.get(r)).filter(Boolean).reduce((o, p) => ({ ...o, [p.route]: { titulo: p.title, url: p.url, resumen: p.summary } }), {}), programa: knowledge.program }));

  server.tool("buscar_contenido", "Busca en todas las páginas, artículos, respuestas y comparaciones publicadas de coachdeimagen.com. Devuelve títulos, URL y extractos para citar.",
    { consulta: z.string().min(2).max(200), tipo: z.enum(["pagina", "articulo", "respuesta", "servicio", "comparacion"]).optional(), limite: z.number().int().min(1).max(10).optional() },
    { title: "Buscar en el sitio de Sonia", ...RO },
    async ({ consulta, tipo, limite }) => json({ consulta, resultados: search(knowledge, consulta, { kind: tipo, limit: limite || 5 }) }));

  server.tool("leer_pagina", "Devuelve el texto completo en Markdown de una página de coachdeimagen.com por su ruta o URL (por ejemplo /contacto/).",
    { ruta: z.string().min(1).max(300) },
    { title: "Leer una página del sitio", ...RO },
    async ({ ruta }) => {
      let r = ruta.replace(/^https?:\/\/(www\.)?coachdeimagen\.com/, "").replace(/\.md$/, "");
      if (!r.startsWith("/")) r = "/" + r; if (!r.endsWith("/")) r += "/";
      const p = byRoute.get(r);
      return p ? json({ titulo: p.title, url: p.url, markdown: p.markdown }) : { content: [{ type: "text", text: JSON.stringify({ error: "Ruta no encontrada", sugerencia: "Usa buscar_contenido o listar_paginas." }) }], isError: true };
    });

  server.tool("listar_paginas", "Índice de todas las páginas publicadas (ruta, título y tipo). Filtra por tipo si quieres.",
    { tipo: z.enum(["pagina", "articulo", "respuesta", "servicio", "comparacion"]).optional() },
    { title: "Índice del sitio", ...RO },
    async ({ tipo }) => json({ total: knowledge.page_count, paginas: knowledge.pages.filter((p) => !tipo || p.kind === tipo).map((p) => ({ ruta: p.route, titulo: p.title, tipo: p.kind })) }));

  server.tool("preguntas_frecuentes", "Respuestas aprobadas de Sonia a preguntas comunes: costo, duración, online, quién es, qué resuelve. Opcionalmente filtra por tema.",
    { tema: z.string().max(120).optional() },
    { title: "Preguntas frecuentes", ...RO },
    async ({ tema }) => {
      const cards = knowledge.pages.filter((p) => p.kind === "respuesta" && p.route !== "/aeo/cards/index/");
      const list = tema ? search(knowledge, tema, { kind: "respuesta", limit: 8 }) : cards.map((p) => ({ pregunta: p.title, url: p.url }));
      return json({ faq: "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/preguntas-frequentes/", respuestas: list });
    });

  server.tool("ciudades_atendidas", "Ciudades y países con página propia donde Sonia atiende (presencial en Guadalajara, por video en el resto).", {},
    { title: "Ciudades y países atendidos", ...RO },
    async () => json({ modalidades: CONTACT.modalidades, ciudades: cities.map((p) => ({ nombre: p.title, url: p.url })) }));
}
