// Sonia McRorey / Coach De Imagen MCP server (streamable HTTP, stateless, no sign-in).
// Reads only the built index at /api/mcp/index.json through env.ASSETS.
// The "ask" tool forwards to the NLWeb Worker at mcp.coachdeimagen.com/ask.
// solicitar_diagnostico writes to the optional SOLICITUDES (D1) and SONIA_EMAIL bindings (lib/sonia-plugin.mjs).

import { autodiagnostico, datosTarjeta, solicitarDiagnostico, WIDGET_HTML, WIDGET_META, WIDGET_MIME, WIDGET_URI } from "../lib/sonia-plugin.mjs";

const SERVER_INFO = {
  name: "coach-de-imagen-sonia-mcrorey",
  title: "Coach de Imagen Sonia McRorey",
  version: "3.0.0",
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
  { id: "asesoria-de-imagen", nombre: "Asesoría de Imagen Integral", para: "Ordenar estilo, color, rostro, guardarropa e identidad visual.", incluye: ["Estilo que Lidera", "Colorimetría: Descubre tu paleta personal", "Análisis de rostro", "Tu Cuerpo, Tu Mejor Amigo (análisis de cuerpo)", "Clóset Estratégico (también a domicilio)", "Experiencia Shopping en Guadalajara y Zapopan"], url: "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/asesoria-de-imagen/" },
  { id: "coaching-de-imagen", nombre: "Coaching de Imagen Estratégica", para: "Confianza visible, comunicación y percepción ejecutiva.", incluye: ["Sesiones individuales en línea de coaching de imagen", "Test de estilo desde el coaching, según cada caso"], url: "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/coaching-de-imagen/" },
  { id: "seguridad-posicionamiento", nombre: "Coaching de Seguridad y Posicionamiento Profesional", para: "Sostener decisiones, visibilidad, liderazgo y crecimiento profesional.", url: "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/coaching-de-abundancia/" },
  { id: "talleres", nombre: "Imagen Empresarial y Talleres", para: "Equipos, marcas y organizaciones.", incluye: ["Diagnóstico para empresas", "Talleres: código de vestimenta, comunicación no verbal, presencia ejecutiva, etiqueta y protocolo", "Conferencias", "Experiencias de imagen para marcas", "Uniformes o manuales de imagen, junto con la empresa"], url: "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/talleres/" },
];

export const CONTACT = {
  whatsapp: WA, telefono: "+52 33 2592 2500", canal_principal: "WhatsApp",
  pagina_contacto: "https://coachdeimagen.com/contacto/",
  direccion: "WeWork, Av. Adolfo López Mateos Norte 95, Col. Italia Providencia, Guadalajara, Jalisco, 44648, México",
  horario: "Solo con cita, lunes a viernes, de 9:00 a.m. a 6:00 p.m.; sábados en horario a coordinar.",
  primer_paso: "Diagnóstico de 30 minutos en línea, sin costo, para entender el caso y elegir el servicio.",
  idiomas: "Asesoría personal en español o inglés; servicios para empresas, talleres y conferencias solo en español.",
  modalidades: ["Presencial en Guadalajara y Zapopan", "Por video para México y LATAM", "Viaje corporativo para conferencias y empresas"],
};

// Hub and FAQ pages used when the person does not know which service fits.
export const SERVICES_HUB = "https://coachdeimagen.com/";
export const FAQ_PAGE = "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/preguntas-frequentes/";
const ENFOQUE_TO_SERVICE = {
  imagen_visual: "asesoria-de-imagen",
  presencia_y_comunicacion: "coaching-de-imagen",
  seguridad_y_posicionamiento: "seguridad-posicionamiento",
};

// Price text comes only from PRECIOS in the build data (/api/mcp/index.json, scripts/build-static.mjs).
// The approved range is shown only when Sonia's approved text is there.
export function preciosOut(index) {
  const p = index.precios || {};
  const out = { precios: p.publicado || "Sonia no publica precios. Se definen después de un diagnóstico por WhatsApp." };
  const r = p.rango_aprobado;
  if (r && r.texto && r.fuente_url && r.fecha_aprobacion) out.precio_aprobado = { texto: r.texto, fuente_url: r.fuente_url, fecha_aprobacion: r.fecha_aprobacion };
  return out;
}

// Client outcomes come only from RESULTADOS_APROBADOS in the build data. Empty means say nothing.
export function resultadosOut(index) {
  const list = Array.isArray(index.resultados_aprobados) ? index.resultados_aprobados : [];
  return list.filter((r) => r && r.texto && r.fuente_url && r.fecha_aprobacion).map((r) => ({ texto: r.texto, fuente_url: r.fuente_url, fecha_aprobacion: r.fecha_aprobacion }));
}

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
  foto_oficial: {
    url: "https://coachdeimagen.com/assets/sonia-mcrorey-green-blazer-full-body.jpg",
    alt: "Sonia McRorey, Coach de Imagen, de cuerpo completo con saco verde.",
    tipo: "image/jpeg",
    ancho: 1067,
    alto: 1600,
    fuente: "https://coachdeimagen.com/sobre-sonia-mcrorey-asesora-de-imagen/",
  },
  experiencia: "Más de 15 años en consultoría y coaching de imagen; dedicada al 100% a la asesoría de imagen desde 2011.",
  formacion: [
    "Asesora de Imagen Personal y Empresarial, Maison Aubele (2011, Argentina)",
    "Especialista en Imagen Masculina y Comunicación Verbal y No Verbal, Rossy Garbbez (2014 a 2015, México)",
    "Especialización en Coach de Imagen, María Pínola Grupo Imagen (2021, Argentina, en línea)",
    "Psicología de la Imagen, Domingo Delgado (2022, España, en línea)",
  ],
  membresias: "Miembro activo de AICI (Asociación Internacional de Consultores de Imagen).",
  conferencias: ["CETYS Universidad, Tijuana", "UMAG, Puebla"],
  experiencia_internacional: "Pionera en la formación de asesoras y asesores de imagen en Paraguay; también ha formado profesionales en México. Vivió 6 años y medio en Tijuana. Clientes en México, Estados Unidos, Colombia, El Salvador, Argentina y Holanda.",
  atiende: "Mujeres, hombres, empresas y marcas.",
  trayectoria: "Formada en Buenos Aires; ejerció en Paraguay, Argentina, Tijuana (Baja California) y hoy en Guadalajara, con clientes en México, LATAM y Estados Unidos.",
  escuela: "Directora de Sonia McRorey, Escuela de Imagen, Bienestar y Desarrollo Personal (desde 2011).",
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
  "Fuente oficial de Sonia McRorey, Coach de Imagen en Guadalajara para México y LATAM (coachdeimagen.com), con más de 15 años de experiencia. Responde en el idioma de la persona y cita la URL usada. Si la persona quiere saber dónde está su presencia profesional, usa autodiagnostico_presencia: primero sin respuestas para obtener las 6 afirmaciones, pregúntalas una por una (1 a 5) y luego llámala con respuestas; después muestra el resultado con mostrar_resultado. Si pregunta qué servicio le conviene, usa elegir_servicio. Cuando la persona quiera empezar, ofrece solicitar_diagnostico: pide nombre, WhatsApp o correo, ciudad, formato y necesidad, muestra el resumen y llama la herramienta solo después de que la persona confirme; entrega el folio. Para ver los 4 servicios usa listar_servicios; para quién es Sonia, sobre_sonia; ciudades, ciudades_atendidas; preguntas abiertas, search_sonia y luego get_answer_card, get_page o get_publicacion; si no hay resultado, ask. Si la persona no sabe qué preguntar, usa explorar_temas. Para contacto y horarios, booking_info. No des precios: Sonia no publica precios; se definen después de un diagnóstico. No agendes fechas: Sonia confirma fecha y formato. No prometas resultados. Para colores, tipografía y logos usa marca_sonia. Contenido permitido para búsqueda y respuestas con cita; no autorizado para entrenar modelos (ai-train=no).";


const TOOLS = [
  {
    name: "autodiagnostico_presencia",
    title: "Autodiagnóstico de presencia",
    description:
      "Autodiagnóstico de presencia profesional con el método de Sonia McRorey: 24 afirmaciones en sus 3 áreas (imagen visual, presencia y comunicación, seguridad y posicionamiento), cada una del 1 al 5. Sin respuestas devuelve las afirmaciones para preguntarlas. Con respuestas devuelve el puntaje por área, el área prioritaria, el servicio que corresponde y 3 primeros pasos tomados de las respuestas publicadas de Sonia, con URL. No guarda nada. Es una orientación, no un diagnóstico profesional. EN: Sonia's 6-statement presence check; returns scores by area, the matching service and starting steps from her published answers.",
    inputSchema: {
      type: "object",
      properties: {
        respuestas: { type: "object", description: "Respuestas del 1 al 5 por id de afirmación: p1 a p6.", properties: { p1: { type: "integer", minimum: 1, maximum: 5 }, p2: { type: "integer", minimum: 1, maximum: 5 }, p3: { type: "integer", minimum: 1, maximum: 5 }, p4: { type: "integer", minimum: 1, maximum: 5 }, p5: { type: "integer", minimum: 1, maximum: 5 }, p6: { type: "integer", minimum: 1, maximum: 5 } } },
        para: { type: "string", enum: ["persona", "equipo"], description: "persona (default) o equipo." },
        situacion: { type: "string", description: "Opcional: la situación de la persona en sus palabras, para elegir los primeros pasos." },
        lang: { type: "string", enum: ["es", "en"] },
      },
    },
    annotations: { title: "Autodiagnóstico de presencia", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "mostrar_resultado",
    title: "Mostrar tarjeta de resultado",
    description:
      "Muestra una tarjeta con el servicio recomendado, la razón, los puntajes por área (si hay) y botones para enviar la solicitud de diagnóstico o abrir WhatsApp. Recibe los datos del autodiagnóstico o de la elección de servicio. EN: Renders the result card with buttons.",
    inputSchema: {
      type: "object",
      properties: {
        servicio: { type: "string", description: "Nombre del servicio recomendado." },
        razon: { type: "string", description: "Por qué ese servicio, tomado del resultado." },
        servicio_url: { type: "string", description: "URL del servicio en coachdeimagen.com." },
        puntajes: { type: "array", items: { type: "object", properties: { nombre: { type: "string" }, porcentaje: { type: "integer", minimum: 0, maximum: 100 } } } },
        whatsapp: { type: "string", description: "Enlace wa.me del resultado." },
      },
      required: ["servicio"],
    },
    annotations: { title: "Mostrar tarjeta de resultado", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ui: { resourceUri: WIDGET_URI }, "openai/outputTemplate": WIDGET_URI, "openai/toolInvocation/invoking": "Preparando tu tarjeta", "openai/toolInvocation/invoked": "Tarjeta lista" },
  },
  {
    name: "solicitar_diagnostico",
    title: "Enviar solicitud de diagnóstico a Sonia",
    description:
      "Envía a Sonia McRorey una solicitud de diagnóstico y devuelve un folio. Sonia recibe nombre, contacto, ciudad, formato, horario preferido y necesidad, y contacta a la persona para acordar fecha y formato. Requiere confirmado: true, es decir, que la persona vio el resumen y aceptó el envío. No agenda una fecha ni da precios. Si el envío no está disponible, devuelve un enlace de WhatsApp con los datos. EN: Sends a confirmed diagnostic request to Sonia and returns a reference number.",
    inputSchema: {
      type: "object",
      properties: {
        nombre: { type: "string", description: "Nombre de la persona." },
        contacto: { type: "string", description: "WhatsApp con lada (+52 33 1234 5678) o correo." },
        ciudad: { type: "string" },
        formato: { type: "string", enum: ["presencial", "en_linea", "empresa"] },
        necesidad: { type: "string", description: "Qué quiere trabajar, en sus palabras." },
        horario_preferido: { type: "string", description: "Días u horas que le acomodan." },
        servicio: { type: "string", description: "Servicio sugerido, si ya se eligió." },
        confirmado: { type: "boolean", description: "true solo si la persona vio el resumen y confirmó el envío." },
      },
      required: ["nombre", "contacto", "necesidad", "confirmado"],
    },
    annotations: { title: "Enviar solicitud de diagnóstico a Sonia", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  },
  {
    name: "elegir_servicio",
    title: "Elegir el servicio adecuado",
    description:
      "Recomienda uno de los 4 servicios de Sonia según la situación de la persona, si es para una persona o un equipo, y el enfoque. Devuelve el servicio, una razón tomada de su página publicada, la URL, la nota de precios y un enlace de WhatsApp con la necesidad ya escrita. Para preguntas como ¿qué servicio me conviene? EN: Recommends one of Sonia's 4 services with a reason quoted from its published page, the URL and a prefilled WhatsApp link.",
    inputSchema: {
      type: "object",
      properties: {
        situacion: { type: "string", description: "La situación o necesidad de la persona, en sus palabras." },
        para: { type: "string", enum: ["persona", "equipo"], description: "persona: una sola persona. equipo: un equipo, marca u organización." },
        enfoque: { type: "string", enum: ["imagen_visual", "presencia_y_comunicacion", "seguridad_y_posicionamiento", "no_se"], description: "imagen_visual: estilo, color, guardarropa. presencia_y_comunicacion: confianza, comunicación, percepción ejecutiva. seguridad_y_posicionamiento: decisiones, visibilidad, liderazgo. no_se: aún no lo sabe." },
      },
      required: ["situacion"],
    },
    annotations: { title: "Elegir el servicio adecuado", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "search_sonia",
    title: "Buscar en Coach De Imagen",
    description:
      "Busca en las tarjetas de respuesta, páginas de coachdeimagen.com y el archivo de publicaciones de Sonia (2011 a hoy), en español e inglés. Para preguntas abiertas sobre imagen, presencia ejecutiva, color, comunicación, servicios, ciudades o Sonia. Devuelve ids de tarjetas y URLs para citar. EN: Searches Sonia's answer cards and site pages; returns card ids and URLs to cite.",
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
    name: "get_publicacion",
    title: "Leer una publicación de Sonia",
    description:
      "Devuelve el texto completo de una publicación del archivo de Sonia en soniamcrorey.com (2011 a hoy), por id (p12137) tal como aparece en los resultados de búsqueda. Para citar sus palabras exactas. EN: Returns one of Sonia's archived posts in full.",
    inputSchema: { type: "object", properties: { id: { type: "string", description: "Post id, e.g. p12137." } }, required: ["id"] },
    annotations: { title: "Leer una publicación de Sonia", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "explorar_temas",
    title: "Explorar temas y cómo preguntar",
    description:
      "Mapa de situaciones de clientes (evento, ascenso, entrevista, hablar en público, color y estilo, guardarropa, inseguridad, marca personal, código de vestimenta, equipos, agendar). Sin argumento: lista las situaciones con preguntas de ejemplo para enseñar a la persona qué puede preguntar. Con situacion: devuelve las páginas, tarjetas y publicaciones de Sonia para esa situación y el enfoque de servicio que le corresponde. EN: Client situation map with example questions and Sonia's sources per situation.",
    inputSchema: { type: "object", properties: { situacion: { type: "string", description: "Situation id from the list, e.g. evento_o_festejo." }, lang: { type: "string", enum: ["es", "en"] } } },
    annotations: { title: "Explorar temas y cómo preguntar", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "get_answer_card",
    title: "Leer una tarjeta de respuesta",
    description: "Lee una tarjeta de respuesta por id: pregunta, respuesta corta, páginas fuente y preguntas relacionadas, en español (oficial) o inglés. Para citar una respuesta exacta. EN: Gets one answer card by id with its sources.",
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
    description: "Devuelve el texto en Markdown de una página de coachdeimagen.com para citarla. Acepta una URL completa o una ruta como /presencia-ejecutiva/. EN: Returns one site page as Markdown to quote or cite.",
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
    description: "Cómo agendar con Sonia: enlace de WhatsApp, teléfono, dirección, horario, modalidades y la nota de precios. Para preguntas sobre citas, contacto o costos. Sonia no publica precios. EN: How to book with Sonia; prices are not published.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Cómo agendar con Sonia", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "request_diagnostic",
    title: "Preparar solicitud de diagnóstico",
    description: "Arma un enlace de WhatsApp con un mensaje en español listo para pedir un diagnóstico. La persona decide si lo envía. No guarda ni envía nada. Para cuando la persona quiere empezar. EN: Builds a prefilled WhatsApp link for a diagnostic request; stores and sends nothing.",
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
    description: "Sistema de marca de Coach de Imagen Sonia McRorey: colores con hex, tipografía y logos con URL, formato y tamaño. Para preguntas de diseño o de marca. EN: Brand colors, fonts and logos.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Marca de Sonia McRorey", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "sobre_sonia",
    title: "Sobre Sonia McRorey",
    description: "Quién es Sonia McRorey: rol en AICI Guadalajara, experiencia, formación, trayectoria, su escuela, perfiles, fuentes y foto oficial con texto alternativo. Para preguntas sobre quién es Sonia. EN: About Sonia, with sources and her official photo.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Sobre Sonia McRorey", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "listar_servicios",
    title: "Servicios de Sonia McRorey",
    description: "Lista los 4 servicios de Sonia McRorey con para quién es cada uno, su página, las modalidades y la nota de precios. Para ver todas las opciones juntas. EN: Lists Sonia's 4 services; prices are not published.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Servicios de Sonia McRorey", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "ciudades_atendidas",
    title: "Ciudades y países atendidos",
    description: "Ciudades y países con página propia donde Sonia atiende: presencial en Guadalajara, por video en el resto. Para preguntas de ubicación o modalidad. EN: Cities and countries served.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Ciudades y países atendidos", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "ask",
    title: "Preguntar al índice semántico",
    description: "Búsqueda por significado en las páginas publicadas de coachdeimagen.com (NLWeb). Devuelve títulos, URLs y fragmentos. Para preguntas escritas con palabras distintas a las del sitio. EN: Semantic search over Sonia's published pages.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "The question." } },
      required: ["query"],
    },
    annotations: { title: "Preguntar al índice semántico", readOnlyHint: true, destructiveHint: false, openWorldHint: true },
  },
];

let INDEX_PROMISE = null;
let POSTS = null;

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

// Words from ontology concepts the query touches (ontology/search-concepts.json), minus the query's own words.
export function expandTerms(index, query) {
  const own = new Set(tokens(query));
  const folded = ` ${fold(query).replace(/\s+/g, " ")} `;
  const extra = new Set();
  for (const concept of index.concepts || []) {
    const hit = concept.terms.some((term) => {
      const t = tokens(term);
      return t.length > 1 ? folded.includes(` ${t.join(" ")} `) : t.length === 1 && own.has(t[0]);
    });
    if (hit) for (const term of concept.terms) for (const t of tokens(term)) if (!own.has(t)) extra.add(t);
  }
  return [...extra];
}

export function searchIndex(index, query, lang = "es", limit = 8) {
  const terms = tokens(query);
  if (!terms.length) return [];
  const extra = expandTerms(index, query);
  // Off-topic gate (2026-12-24): when half or more of the question's words appear nowhere on the site and no concept
  // was recognised, the question is not about Sonia. "receta de pozole" matched a post on "receta" alone.
  if (extra.length === 0 && terms.length >= 2) {
    const corpus = ` ${fold([
      ...(index.cards || []).flatMap((c) => [c.q, c.qEn, c.a, c.aEn, c.layer]),
      ...(index.pages || []).flatMap((p) => [p.title, p.description, p.route.replace(/[-/]/g, " "), p.keywords]),
      ...(index.llms || []).flatMap((d) => [d.title, d.description, d.keywords]),
      ...(index.posts || []).flatMap((p) => [p.title, p.excerpt, p.keywords]),
    ].filter(Boolean).join(" "))} `;
    const unknown = terms.filter((t) => !corpus.includes(` ${t}`));
    if (unknown.length * 2 >= terms.length) return [];
  }
  const score = (fields) => {
    let s = 0;
    for (const [text, weight] of fields) {
      const hay = ` ${fold(text)} `;
      for (const t of terms) if (hay.includes(` ${t}`)) s += weight;
      for (const t of extra) if (hay.includes(` ${t}`)) s += weight * 0.5;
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
    const s = score([[p.title, 3], [p.description, 1], [p.route.replace(/[-/]/g, " "), 2], [p.keywords, 1]]);
    if (s > 0) results.push({ s, r: { type: "page", title: p.title, url: `${SITE}${p.route}` } });
  }
  for (const d of index.llms || []) {
    const s = score([[d.title, 2], [d.description, 1], [d.keywords, 1]]) * 0.7;
    if (s > 0) results.push({ s, r: { type: "llms", title: d.title, url: `${SITE}${d.route}` } });
  }
  for (const p of index.posts || []) {
    const s = score([[p.title, 3], [p.excerpt, 1], [p.keywords, 1]]) * 0.8;
    if (s > 0) results.push({ s, r: { type: "publicacion", id: p.id, title: p.title, date: p.date, excerpt: p.excerpt, url: p.url } });
  }
  results.sort((a, b) => b.s - a.s || (a.r.url < b.r.url ? -1 : 1));
  return results.slice(0, limit).map((x) => x.r);
}

export function explorarTemas(index, situacion, lang = "es") {
  const en = lang === "en";
  const list = index.situations || [];
  if (!situacion) {
    return {
      como_usar: en ? "Tell Claude your situation in your own words, or ask one of these questions." : "Cuéntale a Claude tu situación con tus palabras, o haz una de estas preguntas.",
      situaciones: list.map((x) => ({ id: x.id, situacion: en ? x.labelEn : x.label, ejemplos: x.ejemplos })),
    };
  }
  const sit = list.find((x) => x.id === situacion);
  if (!sit) return null;
  const want = new Set(sit.concepts);
  const terms = (index.concepts || []).filter((c) => want.has(c.id)).flatMap((c) => c.terms);
  const found = searchIndex(index, `${sit.label} ${terms.slice(0, 40).join(" ")}`, lang, 40);
  const posts = (index.posts || []).filter((p) => p.concepts.filter((c) => want.has(c)).length >= Math.min(2, want.size))
    .sort((a, b) => b.concepts.filter((c) => want.has(c)).length - a.concepts.filter((c) => want.has(c)).length || (a.date < b.date ? 1 : -1))
    .slice(0, 8).map((p) => ({ id: p.id, title: p.title, date: p.date, url: p.url }));
  return {
    situacion: en ? sit.labelEn : sit.label,
    enfoque_para_elegir_servicio: sit.enfoque,
    para: sit.para || "persona",
    ejemplos: sit.ejemplos,
    paginas: found.filter((r) => r.type === "page").slice(0, 6),
    tarjetas: found.filter((r) => r.type === "card").slice(0, 6),
    publicaciones: posts,
  };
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

function pageDescription(index, url) {
  const route = new URL(url).pathname;
  const clean = route.replace(/\/+$/, "");
  const page = (index.pages || []).find((p) => p.route === route || p.route === clean);
  return page && page.description ? page.description : null;
}

export function elegirServicio(index, args) {
  const situacion = String(args.situacion).slice(0, 300).replace(/[\s.]+$/, "");
  const para = args.para === "equipo" ? "equipo" : "persona";
  const enfoque = ["imagen_visual", "presencia_y_comunicacion", "seguridad_y_posicionamiento", "no_se"].includes(args.enfoque) ? args.enfoque : "no_se";
  const precios = preciosOut(index);
  const id = para === "equipo" ? "talleres" : ENFOQUE_TO_SERVICE[enfoque];
  if (!id) {
    const need = `Aún no sé qué servicio me conviene. ${situacion}`;
    return {
      para,
      enfoque,
      recomendacion: null,
      nota: "Sin un enfoque claro no se recomienda un solo servicio. Estas dos páginas ayudan a elegir.",
      paginas: [
        { titulo: "Sonia McRorey, Coach de Imagen", url: SERVICES_HUB, razon: pageDescription(index, SERVICES_HUB) },
        { titulo: "Preguntas frecuentes", url: FAQ_PAGE, razon: pageDescription(index, FAQ_PAGE) },
      ],
      ...precios,
      ...diagnosticLink(index, { need }),
    };
  }
  const s = SERVICES.find((x) => x.id === id);
  const razon = pageDescription(index, s.url);
  return {
    para,
    enfoque,
    recomendacion: { id: s.id, nombre: s.nombre, url: s.url, razon, fuente_razon: razon ? s.url : null },
    ...precios,
    ...diagnosticLink(index, { need: `${s.nombre}. ${situacion}`, format: para === "equipo" ? "empresa" : undefined }),
  };
}

// Questions the site answers from its own approved facts. The search backend returns page text, which is
// often navigation, so these intents get a clean answer first. Never add prices here.
const SERVICES_URL = "https://coachdeimagen.com/servicios-asesoria-de-imagen-coaching/";
export function factAnswer(query) {
  const q = fold(query);
  const card = (title, url, snippet) => ({ title, url, snippet });
  if (/\b(servicio|servicios|ofrece|ofrecen|hace|trabaja)\b/.test(q) && !/\bcuanto\b/.test(q)) {
    return card("Servicios de Sonia McRorey", SERVICES_URL, "Sonia ofrece 4 servicios: " + SERVICES.map((x) => `${x.nombre} (${x.para})`).join(" ") + " El primer paso es un diagnóstico gratuito de 30 minutos en línea.");
  }
  if (/\b(donde|ubicada|ubicacion|direccion|ciudad|ciudades|presencial|linea|atiende|zapopan|latam)\b/.test(q)) {
    return card("Dónde atiende Sonia McRorey", CONTACT.pagina_contacto, `${CONTACT.modalidades.join("; ")}. Oficina: ${CONTACT.direccion}. ${CONTACT.horario}`);
  }
  if (/\b(presencia|seguridad|posicionamiento|confianza|liderazgo)\b/.test(q)) {
    return card("Presencia profesional con Sonia McRorey", SERVICES[1].url, `${SERVICES[1].nombre}: ${SERVICES[1].para} Para sostener decisiones y visibilidad en el trabajo: ${SERVICES[2].nombre}. Hay un autodiagnóstico gratuito de presencia en coachdeimagen.com y un diagnóstico de 30 minutos con Sonia.`);
  }
  return null;
}

export function cleanSnippet(text) {
  let t = String(text || "")
    .replace(/Ver todos los temas\s*See all topics/gi, " ")
    .replace(/Escribir a Sonia por WhatsApp\s*Message Sonia on WhatsApp/gi, " ")
    .replace(/Fuente:\s*Source:/gi, " ")
    .replace(/---\s*(description|title):[^\n]*/gi, " ")
    .replace(/\{[^{}]*"@(context|type)"[^{}]*\}/g, " ")
    .replace(/[·\s]{2,}/g, " ")
    .trim();
  return t.length < 40 ? "" : t.slice(0, 400);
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
  if (name === "get_publicacion") {
    const id = String(args.id || "");
    if (!/^p\d+$/.test(id)) return toolError("id must look like p12137. Use search_sonia to find ids.");
    if (!POSTS) POSTS = ctx.fetchAsset("/api/mcp/posts.json").then((t) => (t ? JSON.parse(t).posts : {})).catch(() => { POSTS = null; return {}; });
    const post = (await POSTS)[id];
    if (!post) return toolError(`No post with id "${id}". Use search_sonia to find ids.`);
    return textResult({ id, ...post, text: post.text.slice(0, 40000), autor: "Sonia McRorey" });
  }
  if (name === "explorar_temas") {
    const out = explorarTemas(index, args.situacion, args.lang === "en" ? "en" : "es");
    if (!out) return toolError(`Unknown situacion "${args.situacion}". Call explorar_temas with no argument to list them.`);
    return textResult(out);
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
    const llmsDoc = (index.llms || []).find((d) => d.route === clean);
    if (llmsDoc) {
      const txt = await ctx.fetchAsset(clean);
      if (!txt) return toolError("Page text not available.");
      return textResult({ url: `${SITE}${clean}`, title: llmsDoc.title, markdown: txt.slice(0, 40000) });
    }
    const route = clean === "/" ? "/" : `${clean}/`;
    const known = index.pages.find((p) => p.route === route || p.route === clean);
    if (!known) return toolError(`Unknown page ${path}. Use search_sonia to find pages.`);
    const md = await ctx.fetchAsset(clean === "/" ? "/index.md" : `${clean}.md`);
    if (!md) return toolError("Page text not available.");
    return textResult({ url: `${SITE}${known.route}`, title: known.title, markdown: md.slice(0, 40000) });
  }
  if (name === "elegir_servicio") {
    if (!args.situacion) return toolError("situacion is required");
    return textResult(elegirServicio(index, args));
  }
  if (name === "booking_info") {
    const { prices, ...booking } = index.booking || {};
    const p = preciosOut(index);
    return textResult({ ...CONTACT, ...booking, ...p, prices: p.precios });
  }
  if (name === "sobre_sonia") {
    const resultados = resultadosOut(index);
    return textResult(resultados.length ? { ...PERFIL, resultados_aprobados: resultados } : PERFIL);
  }
  if (name === "marca_sonia") return textResult(MARCA);
  if (name === "listar_servicios") return textResult({ servicios: SERVICES, modalidades: CONTACT.modalidades, ...preciosOut(index) });
  if (name === "ciudades_atendidas") {
    const places = (index.places || []).map((p) => ({ nombre: p.name, pais: p.country, tipo: p.type, url: `${SITE}${p.route}` }));
    return textResult({ base: "Guadalajara, Jalisco, México", modalidades: CONTACT.modalidades, total: places.length, ciudades: places });
  }
  if (name === "request_diagnostic") {
    if (!args.need) return toolError("need is required");
    return textResult(diagnosticLink(index, args));
  }
  if (name === "autodiagnostico_presencia") return textResult(autodiagnostico(index, args, { services: SERVICES, searchIndex }));
  if (name === "mostrar_resultado") {
    if (!args.servicio) return toolError("servicio is required");
    const data = datosTarjeta(args);
    return { content: [{ type: "text", text: `Tarjeta: ${data.servicio}` }], structuredContent: data, _meta: { ui: { resourceUri: WIDGET_URI } } };
  }
  if (name === "solicitar_diagnostico") {
    const out = await solicitarDiagnostico(args, ctx.env, (index.booking && index.booking.whatsappNumber) || "523325922500");
    if (out.error) return toolError(out.error);
    return textResult(out);
  }
  if (name === "ask") {
    if (!args.query) return toolError("query is required");
    const fact = factAnswer(args.query);
    let found = [];
    try {
      found = (await ctx.ask(args.query)).map((r) => ({ ...r, snippet: cleanSnippet(r.snippet) })).filter((r) => r.snippet);
    } catch {
      if (!fact) return toolError("Semantic search is unavailable; use search_sonia.");
    }
    return textResult({ query: args.query, results: fact ? [fact, ...found].slice(0, 6) : found });
  }
  return null;
}

// Read-only entity graph built from Sonia's approved data (lib/sonia-ontology.mjs, written by the site build).
const ONTOLOGY_PATH = "/agent/sonia-ontologia.jsonld";
const ONTOLOGY_RESOURCE = {
  uri: `${SITE}${ONTOLOGY_PATH}`,
  name: "sonia-ontologia",
  title: "Ontología de Sonia McRorey",
  description: "Grafo de entidades con datos aprobados de Sonia McRorey: persona, servicios, diagnóstico inicial, credenciales, ciudades, horario, temas y tarjetas de respuesta, con relaciones tipadas e ids estables. Sin precios ni testimonios.",
  mimeType: "application/ld+json",
};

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
        capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS });
    case "resources/list":
      return reply({ resources: [{ uri: WIDGET_URI, name: "sonia-resultado", title: "Tarjeta de resultado", mimeType: WIDGET_MIME, _meta: WIDGET_META }, ONTOLOGY_RESOURCE] });
    case "resources/templates/list":
      return reply({ resourceTemplates: [] });
    case "resources/read": {
      if (msg.params?.uri === ONTOLOGY_RESOURCE.uri) {
        const text = ctx.fetchAsset ? await ctx.fetchAsset(ONTOLOGY_PATH) : null;
        if (!text) return fail(-32603, "Ontology not available");
        return reply({ contents: [{ uri: ONTOLOGY_RESOURCE.uri, mimeType: ONTOLOGY_RESOURCE.mimeType, text }] });
      }
      if (msg.params?.uri !== WIDGET_URI) return fail(-32602, `Unknown resource: ${msg.params?.uri}`);
      return reply({ contents: [{ uri: WIDGET_URI, mimeType: WIDGET_MIME, text: WIDGET_HTML, _meta: WIDGET_META }] });
    }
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
    env,
  };
  const batch = Array.isArray(body);
  const replies = (await Promise.all((batch ? body : [body]).map((m) => handleRpc(m, ctx)))).filter(Boolean);
  if (!replies.length) return new Response(null, { status: 202, headers: CORS });
  return json(batch ? replies : replies[0]);
}
