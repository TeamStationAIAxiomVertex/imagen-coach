// Ontology layer over Sonia's approved data.
//
// Input: the approved December answer cards plus the profile, services and
// contact facts the MCP server already serves (functions/mcp.js), and the
// contact facts the site build renders. Output: one JSON-LD graph with typed
// entities, stable ids and named relations, plus a validator that rejects
// orphans, dangling links and conflicting facts.
//
// Pure functions only: no clock, no network, no randomness. The build year
// comes in as an argument so the output stays a function of the commit.

export const ONTOLOGY_VERSION = "2026-12-16";
const NS = "https://coachdeimagen.com/ontologia#";
const SITE = "https://coachdeimagen.com";

// Sonia's start year for full-time image consulting (USER_STATED by the owner, matches PERFIL.experiencia).
export const INICIO_PRACTICA = 2011;
// Owner fact (2026-12-23): she studied in 2010 and launched her services in 2011. 15 years.
export const INICIO_ESTUDIOS = 2010;
// Drive files the owner named as not received. Kept visible so nobody fills them by guessing.
export const ARCHIVOS_FALTANTES = ["06", "11"];

export const TYPES = ["Persona", "Servicio", "Diagnostico", "Credencial", "Ciudad", "Horario", "Tema", "Pregunta", "Fuente", "Publicacion"];
// Relation name -> [source type, target type].
export const RELATIONS = {
  ofrece: ["Persona", "Servicio"],
  inicia_con: ["Servicio", "Diagnostico"],
  tiene_credencial: ["Persona", "Credencial"],
  atiende_en: ["Persona", "Ciudad"],
  tiene_horario: ["Persona", "Horario"],
  respaldada_por: ["Persona", "Publicacion"],
  responde_a: ["Pregunta", "Tema"],
  dirige_a: ["Pregunta", "Servicio"],
  cita_fuente: ["Pregunta", "Fuente"],
  trata_sobre: ["Pregunta", "Persona"],
};

export function slug(text) {
  return String(text)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

const id = (type, key) => `sonia:${type.toLowerCase()}/${key}`;
const ref = (target) => ({ "@id": target });
const yearsIn = (text) => [...String(text).matchAll(/\b(19|20)\d{2}\b/g)].map((m) => Number(m[0]));

// "9:00 a.m." / "6:00 p.m." / "18:00" -> minutes after midnight.
export function timesIn(text) {
  return [...String(text).matchAll(/\b(\d{1,2}):(\d{2})\s*(a\.?\s?m\.?|p\.?\s?m\.?)?/gi)].map((m) => {
    let hour = Number(m[1]);
    const pm = m[3] && /p/i.test(m[3]);
    if (pm && hour < 12) hour += 12;
    return hour * 60 + Number(m[2]);
  });
}

// Service id whose page route a card route points to.
function serviceForRoute(services, route) {
  const clean = (url) => url.replace(SITE, "").replace(/\/?$/, "/");
  return services.find((service) => clean(service.url) === clean(route))?.id || null;
}

// Cities Sonia serves in person, read from the contact modes. Only names present in the text count.
const CITY_NAMES = ["Guadalajara", "Zapopan"];

export function buildOntology({ cards, services, contact, perfil, batch, buildYear }) {
  const nodes = new Map();
  const put = (node) => {
    if (nodes.has(node["@id"])) throw new Error(`duplicate ontology id ${node["@id"]}`);
    nodes.set(node["@id"], node);
    return node;
  };

  const personaId = id("Persona", "sonia-mcrorey");
  const diagnosticoId = id("Diagnostico", "diagnostico-inicial");
  const horarioId = id("Horario", "consulta");

  const credenciales = [
    ...perfil.formacion.map((texto) => ({ texto, clase: "formacion" })),
    { texto: perfil.membresias, clase: "membresia" },
    { texto: perfil.rol_actual, clase: "cargo" },
  ].map(({ texto, clase }) => {
    const nombre = texto.split(/[,(]/)[0].trim();
    const institucion = clase === "formacion" ? (texto.split(",")[1] || "").replace(/\(.*$/, "").trim() : nombre;
    return put({ "@id": id("Credencial", slug(`${clase}-${nombre}-${institucion}`)), "@type": "Credencial", clase, nombre, institucion, texto, anios: yearsIn(texto) });
  });

  const modos = contact.modalidades.join(" ");
  const ciudades = CITY_NAMES.filter((name) => modos.includes(name)).map((name) =>
    put({ "@id": id("Ciudad", slug(name)), "@type": "Ciudad", nombre: name, modalidad: "presencial", region: "Jalisco, México" }));

  put({ "@id": horarioId, "@type": "Horario", texto: contact.horario, apertura_min: Math.min(...timesIn(contact.horario)), cierre_min: Math.max(...timesIn(contact.horario)), solo_con_cita: /cita/i.test(contact.horario), sabados: /s[aá]bado/i.test(contact.horario) ? "a coordinar" : "no" });

  put({ "@id": diagnosticoId, "@type": "Diagnostico", texto: contact.primer_paso, duracion_min: Number(contact.primer_paso.match(/(\d+)\s*minutos/)?.[1]) || null, costo: /sin costo|gratuito/i.test(contact.primer_paso) ? "sin costo" : null, formato: /en l[ií]nea/i.test(contact.primer_paso) ? "en línea" : null });

  const servicios = services.map((service) => put({
    "@id": id("Servicio", service.id), "@type": "Servicio", clave: service.id, nombre: service.nombre, para: service.para,
    incluye: service.incluye || [], url: service.url, precio: "No publicado; se define después del diagnóstico.",
    inicia_con: ref(diagnosticoId),
  }));

  const publicaciones = perfil.fuentes.filter((url) => url.startsWith("https://soniamcrorey.com/")).map((url) =>
    put({ "@id": id("Publicacion", slug(url.replace("https://soniamcrorey.com/", ""))), "@type": "Publicacion", url }));

  put({
    "@id": personaId, "@type": "Persona", nombre: perfil.nombre, experiencia: perfil.experiencia, inicio_practica: INICIO_PRACTICA,
    anios_experiencia: buildYear - INICIO_PRACTICA, escuela: perfil.escuela, trayectoria: perfil.trayectoria, atiende: perfil.atiende, idiomas: contact.idiomas, sitio: perfil.perfiles.sitio,
    contacto: { whatsapp: contact.whatsapp, telefono: contact.telefono, pagina: contact.pagina_contacto, direccion: contact.direccion },
    ofrece: servicios.map((s) => ref(s["@id"])),
    tiene_credencial: credenciales.map((c) => ref(c["@id"])),
    atiende_en: ciudades.map((c) => ref(c["@id"])),
    tiene_horario: ref(horarioId),
    respaldada_por: publicaciones.map((p) => ref(p["@id"])),
  });

  const fuentes = new Map();
  const temas = new Map();
  for (const card of cards) {
    const temaId = id("Tema", slug(card.ontologyNode));
    if (!temas.has(temaId)) temas.set(temaId, put({ "@id": temaId, "@type": "Tema", nombre: card.ontologyNode }));
    for (const file of card.sourceSignals || []) {
      const fuenteId = id("Fuente", slug(file.replace(/\.md$/, "")));
      if (!fuentes.has(fuenteId)) fuentes.set(fuenteId, put({ "@id": fuenteId, "@type": "Fuente", archivo: file, numero: file.match(/^(\d+)/)?.[1] || null, lote: batch.batchId }));
    }
    const serviceIds = [...new Set(card.routePriority.map((route) => serviceForRoute(services, route)).filter(Boolean))];
    put({
      "@id": id("Pregunta", card.id), "@type": "Pregunta", clave: card.id, pregunta: card.question, respuesta: card.shortAnswer,
      rutas: card.routePriority.map((route) => `${SITE}${route}`),
      responde_a: ref(temaId),
      dirige_a: serviceIds.map((serviceId) => ref(id("Servicio", serviceId))),
      cita_fuente: (card.sourceSignals || []).map((file) => ref(id("Fuente", slug(file.replace(/\.md$/, ""))))),
      trata_sobre: ref(personaId),
    });
  }

  const graph = [...nodes.values()].sort((a, b) => a["@id"].localeCompare(b["@id"]));
  return {
    "@context": {
      "@vocab": NS, sonia: `${NS}`, schema: "https://schema.org/",
      ...Object.fromEntries(Object.keys(RELATIONS).map((rel) => [rel, { "@id": `${NS}${rel}`, "@type": "@id" }])),
    },
    "@id": "sonia:grafo",
    version: ONTOLOGY_VERSION,
    lote: batch.batchId,
    limite_de_fuentes: batch.sourceBoundary,
    politica: "Solo datos aprobados de Sonia McRorey. Sin precios, sin testimonios, sin citas de clientes. Uso para búsqueda y respuestas con cita; no para entrenar modelos.",
    archivos_faltantes: ARCHIVOS_FALTANTES.map((n) => `${n} (no recibido; no se completa por inferencia)`),
    tipos: TYPES,
    relaciones: Object.fromEntries(Object.entries(RELATIONS).map(([rel, [from, to]]) => [rel, `${from} -> ${to}`])),
    "@graph": graph,
  };
}

const PRICE = /\$\s?\d|\bMXN\b|\bUSD\b|\d[\d.,]*\s*(pesos|d[oó]lares)/i;
const PERCENT = /\d\s?%/;

// Returns { errors, warnings, counts }. Errors fail the build; warnings are for review.
export function validateOntology(ontology, { siteHours, buildYear }) {
  const errors = [];
  const warnings = [];
  const graph = ontology["@graph"];
  const byId = new Map();
  for (const node of graph) {
    if (!/^sonia:[a-z]+\/[a-z0-9-]+$/.test(node["@id"])) errors.push(`id con formato inválido: ${node["@id"]}`);
    if (!TYPES.includes(node["@type"])) errors.push(`tipo desconocido ${node["@type"]} en ${node["@id"]}`);
    if (byId.has(node["@id"])) errors.push(`id duplicado: ${node["@id"]}`);
    byId.set(node["@id"], node);
  }
  const of = (type) => graph.filter((node) => node["@type"] === type);

  // Every relation points at an existing node of the right type.
  const incoming = new Map(graph.map((node) => [node["@id"], 0]));
  for (const node of graph) {
    for (const [rel, [from, to]] of Object.entries(RELATIONS)) {
      if (!(rel in node)) continue;
      if (node["@type"] !== from) errors.push(`${node["@id"]} usa ${rel}, que es solo para ${from}`);
      for (const target of [].concat(node[rel])) {
        const hit = byId.get(target["@id"]);
        if (!hit) errors.push(`${node["@id"]} ${rel} apunta a ${target["@id"]}, que no existe`);
        else if (hit["@type"] !== to) errors.push(`${node["@id"]} ${rel} apunta a ${hit["@type"]}, se esperaba ${to}`);
        else incoming.set(hit["@id"], incoming.get(hit["@id"]) + 1);
      }
    }
  }
  // No orphans: every node takes part in at least one relation, in or out.
  for (const node of graph) {
    const outgoing = Object.keys(RELATIONS).some((rel) => rel in node && [].concat(node[rel]).length);
    if (!outgoing && incoming.get(node["@id"]) === 0) errors.push(`entidad huérfana: ${node["@id"]}`);
  }
  const personas = of("Persona");
  if (personas.length !== 1) errors.push(`se esperaba 1 Persona, hay ${personas.length}`);
  const persona = personas[0];

  // Every card maps to a topic, a source file and the contact route.
  for (const pregunta of of("Pregunta")) {
    if (!pregunta.responde_a) errors.push(`${pregunta["@id"]} no responde a ningún Tema`);
    if (!pregunta.cita_fuente.length) errors.push(`${pregunta["@id"]} no cita ninguna Fuente`);
    if (!pregunta.rutas.some((url) => url.endsWith("/contacto/"))) errors.push(`${pregunta["@id"]} no lleva a /contacto/`);
    if (!pregunta.dirige_a.length) warnings.push(`${pregunta.clave}: sin página de servicio en sus rutas (solo páginas generales)`);
    if (PRICE.test(pregunta.respuesta)) errors.push(`${pregunta.clave}: la respuesta menciona un precio`);
    if (PERCENT.test(pregunta.respuesta)) errors.push(`${pregunta.clave}: la respuesta trae un porcentaje (no aprobado)`);
    // Sonia's own quoted phrases are allowed; client stories and client quotes are not.
    if (/testimoni|client[ae]s? (me )?(dijo|dice|cont[oó]|coment[oó])|una de mis clientas|uno de mis clientes/i.test(pregunta.respuesta)) errors.push(`${pregunta.clave}: la respuesta parece citar a una clienta o cliente`);
  }
  const servedServices = new Set(of("Pregunta").flatMap((p) => p.dirige_a.map((r) => r["@id"])));
  for (const servicio of of("Servicio")) {
    if (!servedServices.has(servicio["@id"])) warnings.push(`${servicio.clave}: ninguna tarjeta de este lote lleva a este servicio`);
    if (PRICE.test(JSON.stringify(servicio))) errors.push(`${servicio.clave}: el servicio menciona un precio`);
  }

  // Conflicting facts.
  const diagnostico = of("Diagnostico")[0];
  const horario = of("Horario")[0];
  if (!diagnostico || diagnostico.duracion_min !== 30 || diagnostico.costo !== "sin costo") errors.push("el primer paso no es el diagnóstico de 30 minutos sin costo");
  if (buildYear - INICIO_PRACTICA < 15) errors.push(`"más de 15 años" no cuadra con ${INICIO_PRACTICA} y el año ${buildYear}`);
  const desde = [...persona.experiencia.matchAll(/desde (\d{4})/g)].map((m) => Number(m[1]));
  if (!desde.includes(INICIO_PRACTICA) || desde.some((y) => y !== INICIO_PRACTICA)) errors.push(`la experiencia no dice "desde ${INICIO_PRACTICA}": ${persona.experiencia}`);
  const siteTimes = timesIn(siteHours);
  if (Math.min(...siteTimes) !== horario.apertura_min || Math.max(...siteTimes) !== horario.cierre_min) errors.push(`el horario del sitio (${siteHours}) no coincide con el del MCP (${horario.texto})`);
  if (/s[aá]bado/i.test(siteHours) !== (horario.sabados === "a coordinar")) errors.push("el sitio y el MCP no coinciden en los sábados");

  for (const pregunta of of("Pregunta")) {
    const text = pregunta.respuesta;
    for (const m of text.matchAll(/m[aá]s de (\d+) a[nñ]os/gi)) if (Number(m[1]) > buildYear - INICIO_PRACTICA) errors.push(`${pregunta.clave}: dice más de ${m[1]} años, pero empezó en ${INICIO_PRACTICA}`);
    for (const m of text.matchAll(/diagn[oó]stico[^.]{0,40}?(\d+) minutos/gi)) if (Number(m[1]) !== diagnostico.duracion_min) errors.push(`${pregunta.clave}: diagnóstico de ${m[1]} minutos, se esperaba ${diagnostico.duracion_min}`);
    const times = timesIn(text);
    if (times.length >= 2 && (Math.min(...times) !== horario.apertura_min || Math.max(...times) !== horario.cierre_min)) errors.push(`${pregunta.clave}: horario distinto al del MCP`);
    for (const cred of of("Credencial").filter((c) => c.clase === "formacion" && c.institucion && c.anios.length)) {
      const at = text.indexOf(cred.institucion);
      if (at < 0) continue;
      const near = yearsIn(text.slice(at, at + cred.institucion.length + 12));
      if (near.length && !near.some((y) => cred.anios.includes(y))) errors.push(`${pregunta.clave}: ${cred.institucion} con año ${near.join("/")}, el perfil dice ${cred.anios.join("/")}`);
    }
  }
  for (const field of ["escuela", "trayectoria"]) {
    for (const m of String(persona[field] || "").matchAll(/desde (\d{4})/g)) {
      const ok = field === "escuela" ? [INICIO_ESTUDIOS, INICIO_PRACTICA] : [INICIO_PRACTICA];
      if (!ok.includes(Number(m[1]))) errors.push(`${field} dice "desde ${m[1]}"; estudió desde ${INICIO_ESTUDIOS} y empezó sus servicios en ${INICIO_PRACTICA}`);
    }
  }
  // Owner fact (2026-12-23): she studied in 2010, services began in 2011. No credential, school or card year may be before 2010.
  for (const cred of of("Credencial")) {
    if (cred.anios.some((y) => y < INICIO_ESTUDIOS)) errors.push(`credencial con año anterior a ${INICIO_ESTUDIOS}: ${cred.texto}`);
  }
  for (const pregunta of of("Pregunta")) {
    if (yearsIn(pregunta.respuesta).some((y) => y < INICIO_ESTUDIOS)) errors.push(`${pregunta.clave}: año anterior a ${INICIO_ESTUDIOS} en la respuesta`);
  }

  for (const n of ARCHIVOS_FALTANTES) {
    if (of("Fuente").some((f) => f.numero === n)) errors.push(`el archivo ${n} figura como faltante pero hay tarjetas que lo citan`);
  }

  const counts = Object.fromEntries(TYPES.map((type) => [type, of(type).length]));
  counts.relaciones = graph.reduce((sum, node) => sum + Object.keys(RELATIONS).reduce((s, rel) => s + (rel in node ? [].concat(node[rel]).length : 0), 0), 0);
  return { errors, warnings, counts };
}
