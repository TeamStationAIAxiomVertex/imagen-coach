// Plugin v3 tools for Sonia McRorey's MCP server:
// - autodiagnostico_presencia: Sonia's 6-question presence check, scored by her three areas.
// - solicitar_diagnostico: a confirmed diagnostic request that reaches Sonia with a folio.
// - mostrar_resultado: renders the result card (MCP Apps UI resource).
//
// Bindings (all optional; without them the request tool falls back to WhatsApp and says so):
//   SOLICITUDES   D1 database with table solicitudes (see migrations/0001_solicitudes.sql); required for sending
//   SONIA_EMAIL   service binding to the Worker coachdeimagen-avisos (entrypoint Avisos). Pages has no
//                 send_email binding, so that Worker holds it, with the inbox and sender fixed there.

export const SITE = "https://coachdeimagen.com";

// DRAFT questions written from Sonia's published service pages. Sonia must approve the wording before release.
export const PREGUNTAS = [
  { id: "p1", area: "imagen_visual", texto: "Mi ropa y arreglo personal reflejan el puesto que tengo hoy.", textoEn: "My clothes and grooming reflect the role I hold today." },
  { id: "p2", area: "imagen_visual", texto: "Sé qué colores me favorecen y los uso a diario.", textoEn: "I know which colors suit me and I wear them every day." },
  { id: "p3", area: "imagen_visual", texto: "Mi guardarropa tiene prendas que uso con frecuencia y que combinan entre sí.", textoEn: "My wardrobe has pieces I wear often that work together." },
  { id: "p4", area: "imagen_visual", texto: "Sé qué prendas soltar de otra etapa sin sentir que niego mi historia.", textoEn: "I know which pieces from an earlier stage to let go without denying my story." },
  { id: "p5", area: "imagen_visual", texto: "Mi estilo personal se ve profesional en mi industria.", textoEn: "My personal style looks professional in my industry." },
  { id: "p6", area: "imagen_visual", texto: "Compro ropa con un plan y uso casi todo lo que tengo.", textoEn: "I buy clothes with a plan and I wear almost everything I own." },
  { id: "p7", area: "imagen_visual", texto: "Los colores que visto proyectan la autoridad que quiero.", textoEn: "The colors I wear project the authority I want." },
  { id: "p8", area: "imagen_visual", texto: "Cuando me arreglo para una reunión importante, me siento lista para ella.", textoEn: "When I dress for an important meeting, I feel ready for it." },
  { id: "p9", area: "presencia_y_comunicacion", texto: "Cuando hablo en una junta, la gente me escucha y me toma en serio.", textoEn: "When I speak in a meeting, people listen and take me seriously." },
  { id: "p10", area: "presencia_y_comunicacion", texto: "Mi voz, postura y gestos transmiten seguridad frente a un grupo.", textoEn: "My voice, posture and gestures show confidence in front of a group." },
  { id: "p11", area: "presencia_y_comunicacion", texto: "Proyecto liderazgo sin verme dura ni inaccesible.", textoEn: "I project leadership without seeming harsh or unapproachable." },
  { id: "p12", area: "presencia_y_comunicacion", texto: "Me preparo bien para entrevistas, conferencias o presentaciones públicas.", textoEn: "I prepare well for interviews, talks or public presentations." },
  { id: "p13", area: "presencia_y_comunicacion", texto: "Me siento cómodo o cómoda presentándome en eventos y networking.", textoEn: "I feel comfortable introducing myself at events and networking." },
  { id: "p14", area: "presencia_y_comunicacion", texto: "Mi forma de hablar transmite lo que sé hacer.", textoEn: "The way I speak shows what I know how to do." },
  { id: "p15", area: "presencia_y_comunicacion", texto: "Mi presencia se nota también en negociaciones y decisiones difíciles.", textoEn: "My presence shows up in negotiations and hard decisions too." },
  { id: "p16", area: "presencia_y_comunicacion", texto: "Mi liderazgo se percibe en mi equipo y en mi entorno, no solo en mi estrategia.", textoEn: "My leadership is visible to my team and my circle, not only in my strategy." },
  { id: "p17", area: "seguridad_y_posicionamiento", texto: "Me siento cómodo o cómoda mostrando mis logros y mi valor profesional.", textoEn: "I feel comfortable showing my achievements and professional value." },
  { id: "p18", area: "seguridad_y_posicionamiento", texto: "Mi imagen en redes y en persona cuenta la misma historia.", textoEn: "My image online and in person tells the same story." },
  { id: "p19", area: "seguridad_y_posicionamiento", texto: "Me siento suficiente cuando tengo que ser más visible.", textoEn: "I feel enough when I have to be more visible." },
  { id: "p20", area: "seguridad_y_posicionamiento", texto: "Puedo sentir duda y aun así mostrarme con seguridad.", textoEn: "I can feel doubt and still show up with confidence." },
  { id: "p21", area: "seguridad_y_posicionamiento", texto: "Pongo límites sin perder mi imagen profesional.", textoEn: "I set limits without losing my professional image." },
  { id: "p22", area: "seguridad_y_posicionamiento", texto: "Cobro con confianza lo que valen mi experiencia y mi trabajo.", textoEn: "I charge with confidence for what my experience and work are worth." },
  { id: "p23", area: "seguridad_y_posicionamiento", texto: "Mi seguridad se ve auténtica, no fingida.", textoEn: "My confidence looks authentic, not forced." },
  { id: "p24", area: "seguridad_y_posicionamiento", texto: "Tengo un plan para ser más visible en mi industria.", textoEn: "I have a plan to be more visible in my industry." },
];

export const ESCALA = { 1: "Nada de acuerdo", 2: "Poco de acuerdo", 3: "Más o menos", 4: "De acuerdo", 5: "Totalmente de acuerdo" };

export const AREAS = {
  imagen_visual: { nombre: "Imagen visual", nombreEn: "Visual image", servicio: "asesoria-de-imagen", capa: "Imagen visible, color y guardarropa" },
  presencia_y_comunicacion: { nombre: "Presencia y comunicación", nombreEn: "Presence and communication", servicio: "coaching-de-imagen", capa: "Presencia Ejecutiva" },
  seguridad_y_posicionamiento: { nombre: "Seguridad y posicionamiento", nombreEn: "Confidence and positioning", servicio: "seguridad-posicionamiento", capa: "Seguridad, identidad y autopercepción" },
};
const CAPA_EQUIPO = "Empresas y equipos";
// Tie order: presence first, then visual image, then confidence.
const ORDEN_EMPATE = ["presencia_y_comunicacion", "imagen_visual", "seguridad_y_posicionamiento"];

function primerosPasos(index, capa, situacion, searchIndex) {
  // Client-facing cards only: skip cards about Sonia herself or how to describe her.
  const enCapa = (index.cards || []).filter((c) => c.layer === capa && !/sonia|mcrorey/i.test(c.q));
  let ids = [];
  if (situacion) {
    const hits = searchIndex({ ...index, cards: enCapa, pages: [], llms: [], posts: [] }, situacion, "es", 3);
    ids = hits.map((h) => h.id);
  }
  for (const c of enCapa) if (ids.length < 3 && !ids.includes(c.id)) ids.push(c.id);
  return ids.slice(0, 3).map((id) => {
    const c = enCapa.find((x) => x.id === id);
    return { id: c.id, pregunta: c.q, respuesta: c.a, url: c.url };
  });
}

// respuestas: { p1: 1..5, ... }. Missing answers return the questionnaire.
export function autodiagnostico(index, args, ctx) {
  const lang = args.lang === "en" ? "en" : "es";
  const r = args.respuestas && typeof args.respuestas === "object" ? args.respuestas : {};
  const valid = PREGUNTAS.every((p) => Number.isInteger(r[p.id]) && r[p.id] >= 1 && r[p.id] <= 5);
  if (!valid) {
    return {
      paso: "preguntas",
      instrucciones: lang === "en"
        ? "Ask the person these 24 statements one by one. They answer 1 to 5. Then call this tool again with respuestas."
        : "Haz a la persona estas 24 afirmaciones, una por una. Responde del 1 al 5. Después llama otra vez a esta herramienta con respuestas.",
      escala: ESCALA,
      preguntas: PREGUNTAS.map((p) => ({ id: p.id, area: AREAS[p.area].nombre, texto: lang === "en" ? p.textoEn : p.texto })),
    };
  }
  const puntajes = Object.keys(AREAS).map((area) => {
    const qs = PREGUNTAS.filter((p) => p.area === area);
    const promedio = qs.reduce((s, p) => s + r[p.id], 0) / qs.length;
    return { area, nombre: lang === "en" ? AREAS[area].nombreEn : AREAS[area].nombre, promedio, porcentaje: Math.round(((promedio - 1) / 4) * 100) };
  });
  const minimo = Math.min(...puntajes.map((p) => p.promedio));
  const prioridad = ORDEN_EMPATE.find((a) => puntajes.find((p) => p.area === a).promedio === minimo);
  const equipo = args.para === "equipo";
  const servicioId = equipo ? "talleres" : AREAS[prioridad].servicio;
  const servicio = ctx.services.find((s) => s.id === servicioId);
  const situacion = args.situacion ? String(args.situacion).slice(0, 300) : "";
  const pasos = primerosPasos(index, equipo ? CAPA_EQUIPO : AREAS[prioridad].capa, situacion, ctx.searchIndex);
  return {
    paso: "resultado",
    para: equipo ? "equipo" : "persona",
    puntajes,
    area_prioritaria: { area: prioridad, nombre: lang === "en" ? AREAS[prioridad].nombreEn : AREAS[prioridad].nombre },
    servicio: { id: servicio.id, nombre: servicio.nombre, url: servicio.url, para: servicio.para },
    primeros_pasos: pasos,
    nota: "Este autodiagnóstico es una orientación, no un diagnóstico profesional. Sonia confirma el enfoque en el diagnóstico.",
    precios: "Sonia no publica precios. Se definen después de un diagnóstico.",
    siguiente: "Si la persona quiere empezar, ofrece solicitar_diagnostico. Para mostrar el resultado como tarjeta, llama a mostrar_resultado.",
  };
}

const FORMATOS = ["presencial", "en_linea", "empresa"];
// Abuse limits for the public send tool: emails per day overall and per contact.
export const LIMITE_DIARIO = 40;
export const LIMITE_CONTACTO = 3;
const clip = (v, n) => (v == null ? "" : String(v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n));

export function validarSolicitud(args) {
  const s = {
    nombre: clip(args.nombre, 80),
    contacto: clip(args.contacto, 120),
    ciudad: clip(args.ciudad, 80),
    formato: FORMATOS.includes(args.formato) ? args.formato : "",
    necesidad: clip(args.necesidad, 600),
    horario_preferido: clip(args.horario_preferido, 120),
    servicio: clip(args.servicio, 120),
  };
  const errores = [];
  if (args.confirmado !== true) errores.push("confirmado debe ser true: muestra el resumen a la persona y pide su confirmación antes de enviar.");
  if (s.nombre.length < 2) errores.push("nombre es obligatorio.");
  if (!/^\+?[\d\s()-]{8,20}$/.test(s.contacto) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.contacto)) errores.push("contacto debe ser un WhatsApp con lada o un correo.");
  if (s.necesidad.length < 5) errores.push("necesidad es obligatoria.");
  return { solicitud: s, errores };
}

export function nuevoFolio(now = new Date(), rand = crypto.getRandomValues(new Uint32Array(1))[0]) {
  return `SM-${now.getUTCFullYear()}-${(rand % 2176782336).toString(36).toUpperCase().padStart(6, "0")}`;
}

export function whatsappLink(waNumber, s, folio) {
  const parts = [`Hola Sonia, soy ${s.nombre}.`];
  if (folio) parts.push(`Envié mi solicitud de diagnóstico con folio ${folio}.`);
  if (s.ciudad) parts.push(`Estoy en ${s.ciudad}.`);
  parts.push(`Quiero trabajar: ${s.necesidad}.`);
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(parts.join(" "))}`;
}

export function correoSonia(s, folio) {
  const formato = { presencial: "Presencial en Guadalajara", en_linea: "En línea por video", empresa: "Empresa" }[s.formato] || "Sin preferencia";
  const lineas = [
    `Nueva solicitud de diagnóstico desde ChatGPT. Folio: ${folio}`,
    "",
    `Nombre: ${s.nombre}`,
    `Contacto: ${s.contacto}`,
    `Ciudad: ${s.ciudad || "No indicada"}`,
    `Formato: ${formato}`,
    `Horario preferido: ${s.horario_preferido || "No indicado"}`,
    `Servicio sugerido: ${s.servicio || "No indicado"}`,
    "",
    `Necesidad: ${s.necesidad}`,
    "",
    "La persona confirmó el envío. Responde por WhatsApp o correo.",
  ];
  return { subject: `Solicitud de diagnóstico ${folio}: ${s.nombre}`, text: lineas.join("\n") };
}

export async function solicitarDiagnostico(args, env, waNumber) {
  const { solicitud: s, errores } = validarSolicitud(args);
  if (errores.length) return { error: errores.join(" ") };
  const prueba = /openai review|revisi[oó]n openai/i.test(s.nombre);
  let folio = (prueba ? "SM-TEST-" : "") + nuevoFolio().replace(/^SM-/, prueba ? "" : "SM-");
  let guardado = false;
  let enviado = false;
  const fallas = [];

  // The email goes out only with the database bound, so limits and retention always apply.
  const db = env && env.SOLICITUDES;
  const puedeEnviar = db && env.SONIA_EMAIL;
  if (puedeEnviar) {
    try {
      // Retention: requests older than 12 months are deleted (privacy page).
      await db.prepare("DELETE FROM solicitudes WHERE creado < datetime('now','-12 months')").run();
      const reciente = await db.prepare(
        "SELECT folio FROM solicitudes WHERE contacto = ?1 AND enviado = 1 AND creado > datetime('now','-10 minutes') ORDER BY creado DESC LIMIT 1",
      ).bind(s.contacto).first();
      if (reciente && reciente.folio) {
        return { enviado: true, folio: reciente.folio, duplicada: true, mensaje: "Esta solicitud ya llegó a Sonia hace unos minutos. No se envió otra vez.", whatsapp: whatsappLink(waNumber, s, reciente.folio) };
      }
      const cuenta = await db.prepare(
        "SELECT COUNT(*) AS total, SUM(CASE WHEN contacto = ?1 THEN 1 ELSE 0 END) AS mismo FROM solicitudes WHERE enviado = 1 AND creado > datetime('now','-1 day')",
      ).bind(s.contacto).first();
      if ((cuenta && Number(cuenta.total) >= LIMITE_DIARIO) || (cuenta && Number(cuenta.mismo) >= LIMITE_CONTACTO)) {
        fallas.push("limite");
      } else {
        let ok = false;
        for (let intento = 0; intento < 3 && !ok; intento++) {
          if (intento) folio = (prueba ? "SM-TEST-" : "") + nuevoFolio().replace(/^SM-/, prueba ? "" : "SM-");
          try {
            await db.prepare(
              "INSERT INTO solicitudes (folio, nombre, contacto, ciudad, formato, necesidad, horario_preferido, servicio, prueba, creado) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,datetime('now'))",
            ).bind(folio, s.nombre, s.contacto, s.ciudad, s.formato, s.necesidad, s.horario_preferido, s.servicio, prueba ? 1 : 0).run();
            ok = true;
          } catch (e) {
            if (!/UNIQUE|constraint/i.test(String(e && e.message))) throw e;
          }
        }
        if (!ok) throw new Error("folio");
        guardado = true;
        try {
          const correo = correoSonia(s, folio);
          const replyTo = s.contacto.includes("@") ? s.contacto : undefined;
          await env.SONIA_EMAIL.send({ subject: correo.subject, text: correo.text, ...(replyTo ? { replyTo } : {}) });
          enviado = true;
          await db.prepare("UPDATE solicitudes SET enviado = 1 WHERE folio = ?1").bind(folio).run();
        } catch (e) {
          fallas.push("correo");
          if (!enviado) {
            // Not sent: keep nothing.
            await db.prepare("DELETE FROM solicitudes WHERE folio = ?1").bind(folio).run().catch(() => {});
            guardado = false;
          }
        }
      }
    } catch (e) {
      fallas.push("registro");
    }
  }
  const whatsapp = whatsappLink(waNumber, s, enviado ? folio : null);
  if (!enviado) {
    return {
      enviado: false,
      guardado,
      mensaje: "La solicitud no pudo llegar a Sonia desde aquí. Envíala por WhatsApp con este enlace; ya lleva tus datos.",
      whatsapp,
      fallas,
    };
  }
  return {
    enviado: true,
    guardado,
    folio,
    mensaje: `Listo, ${s.nombre}. Tu solicitud llegó a Sonia McRorey con el folio ${folio}. Sonia o su equipo te contactan para acordar fecha y formato.`,
    whatsapp,
    nota_whatsapp: "Si prefieres escribir tú primero, usa este enlace de WhatsApp.",
    precios: "Sonia no publica precios. Te los comparte después del diagnóstico.",
  };
}

export const WIDGET_URI = "ui://widget/sonia-resultado-v1.html";
export const WIDGET_MIME = "text/html;profile=mcp-app";
export const WIDGET_META = {
  ui: { prefersBorder: true, domain: SITE, csp: { connectDomains: [], resourceDomains: [] } },
  "openai/widgetDomain": SITE,
  "openai/widgetCSP": { connect_domains: [], resource_domains: [], redirect_domains: ["https://wa.me", SITE] },
  "openai/widgetDescription": "Tarjeta con el servicio recomendado por el método de Sonia McRorey, puntajes por área y botones para solicitar el diagnóstico.",
};

export function datosTarjeta(args) {
  const s = args && typeof args === "object" ? args : {};
  const puntajes = Array.isArray(s.puntajes) ? s.puntajes.slice(0, 3).map((p) => ({ nombre: clip(p.nombre, 40), porcentaje: Math.max(0, Math.min(100, Math.round(Number(p.porcentaje) || 0))) })) : [];
  const url = typeof s.servicio_url === "string" && s.servicio_url.startsWith(`${SITE}/`) ? s.servicio_url : `${SITE}/`;
  const wa = typeof s.whatsapp === "string" && s.whatsapp.startsWith("https://wa.me/") ? s.whatsapp : "https://wa.me/523325922500";
  return { servicio: clip(s.servicio, 80), razon: clip(s.razon, 300), servicio_url: url, puntajes, whatsapp: wa };
}

export const WIDGET_HTML = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--plum:#8c4799;--plum-soft:#efe8f2;--ink:#353535;--muted:#625d66;--line:#e3dfe7;--green:#205c40}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:transparent}
.card{padding:16px 18px;border-radius:14px;background:#fff;border:1px solid var(--line)}
.brand{font:13px Georgia,serif;color:var(--plum);letter-spacing:.02em;margin-bottom:6px}
h2{font:600 20px Georgia,serif;margin:0 0 6px}p{margin:0 0 12px;color:var(--muted)}
.bars{display:grid;gap:8px;margin:4px 0 14px}.bar label{display:flex;justify-content:space-between;font-size:13px}
.track{height:8px;border-radius:99px;background:var(--plum-soft);overflow:hidden}.fill{height:100%;background:var(--plum)}
.actions{display:flex;flex-wrap:wrap;gap:8px}button,a.btn{font:inherit;font-weight:600;padding:9px 14px;border-radius:999px;border:1px solid var(--plum);cursor:pointer;text-decoration:none}
.primary{background:var(--plum);color:#fff}.secondary{background:#fff;color:var(--plum)}.small{font-size:12px;margin-top:10px;color:var(--muted)}
@media (prefers-color-scheme:dark){body{color:#eee}.card{background:#1f1b22;border-color:#3a3340}p,.small{color:#bbb}.secondary{background:transparent;color:#d9c3de;border-color:#d9c3de}.track{background:#3a3340}}
</style></head><body>
<div class="card" id="root"><div class="brand">Coach de Imagen · Sonia McRorey</div><h2 id="servicio">Preparando tu resultado…</h2><p id="razon"></p>
<div class="bars" id="bars"></div>
<div class="actions"><button class="primary" id="enviar" type="button">Enviar solicitud a Sonia</button><a class="btn secondary" id="wa" href="https://wa.me/523325922500" target="_blank" rel="noopener">Abrir WhatsApp</a><a class="btn secondary" id="ver" href="https://coachdeimagen.com/" target="_blank" rel="noopener">Ver servicio</a></div>
<div class="small">Sonia no publica precios. Se definen después del diagnóstico.</div></div>
<script>
(function(){
  var data={};var id=0;var pend=new Map();
  function post(m){window.parent.postMessage(m,"*")}
  function req(method,params){return new Promise(function(res,rej){var i=++id;pend.set(i,{res:res,rej:rej});post({jsonrpc:"2.0",id:i,method:method,params:params})})}
  function txt(el,v){document.getElementById(el).textContent=v||""}
  function render(d){if(!d||typeof d!=="object")return;data=d;txt("servicio",d.servicio||"Tu resultado");txt("razon",d.razon);
    var b=document.getElementById("bars");b.innerHTML="";(d.puntajes||[]).forEach(function(p){var w=document.createElement("div");w.className="bar";
      var l=document.createElement("label");var n=document.createElement("span");n.textContent=p.nombre;var v=document.createElement("span");v.textContent=p.porcentaje+"%";l.appendChild(n);l.appendChild(v);
      var t=document.createElement("div");t.className="track";var f=document.createElement("div");f.className="fill";f.style.width=p.porcentaje+"%";t.appendChild(f);w.appendChild(l);w.appendChild(t);b.appendChild(w)});
    if(typeof d.whatsapp==="string"&&d.whatsapp.indexOf("https://wa.me/")===0)document.getElementById("wa").href=d.whatsapp;if(typeof d.servicio_url==="string"&&d.servicio_url.indexOf("https://coachdeimagen.com/")===0)document.getElementById("ver").href=d.servicio_url}
  function open(href,e){if(window.openai&&window.openai.openExternal){e.preventDefault();window.openai.openExternal({href:href})}}
  document.getElementById("wa").addEventListener("click",function(e){open(this.href,e)});
  document.getElementById("ver").addEventListener("click",function(e){open(this.href,e)});
  document.getElementById("enviar").addEventListener("click",function(){
    var text="Quiero enviar mi solicitud de diagnóstico a Sonia"+(data.servicio?" para "+data.servicio:"")+".";
    req("ui/message",{role:"user",content:[{type:"text",text:text}]}).catch(function(){if(window.openai&&window.openai.sendFollowUpMessage)window.openai.sendFollowUpMessage({prompt:text})})});
  window.addEventListener("message",function(ev){if(ev.source!==window.parent)return;var m=ev.data;if(!m||m.jsonrpc!=="2.0")return;
    if(typeof m.id==="number"&&pend.has(m.id)){var p=pend.get(m.id);pend.delete(m.id);m.error?p.rej(m.error):p.res(m.result);return}
    if(m.method==="ui/notifications/tool-result"&&m.params)render(m.params.structuredContent);
    if(m.method==="ui/notifications/tool-input"&&m.params&&!data.servicio)render(m.params.arguments)},{passive:true});
  if(window.openai&&window.openai.toolOutput)render(window.openai.toolOutput);
  req("ui/initialize",{appInfo:{name:"sonia-resultado",version:"1.0.0"},appCapabilities:{},protocolVersion:"2026-01-26"}).then(function(){post({jsonrpc:"2.0",method:"ui/notifications/initialized",params:{}})}).catch(function(){});
})();
</script></body></html>`;
