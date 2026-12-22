// Tests for the "ask" tool in functions/mcp.js. Run: node --test tests/
// The search backend is faked with the junk the live one returns: page navigation, source labels, front matter, raw JSON-LD.
import assert from "node:assert/strict";
import { test } from "node:test";
import { callTool } from "../functions/mcp.js";

const junk = [
  { title: "https://coachdeimagen.com/respuestas/presencia-ejecutiva/", url: "https://coachdeimagen.com/respuestas/presencia-ejecutiva/", snippet: " Ver todos los temasSee all topics · Escribir a Sonia por WhatsAppMessage Sonia on WhatsApp " },
  { title: "https://coachdeimagen.com/x/", url: "https://coachdeimagen.com/x/", snippet: " --- description: Algo --- title: Algo" },
  { title: "https://coachdeimagen.com/y/", url: "https://coachdeimagen.com/y/", snippet: '{"@context":"https://schema.org","@type":"Person","name":"Sonia"}' },
  { title: "Presencia ejecutiva", url: "https://coachdeimagen.com/respuestas/presencia-ejecutiva/", snippet: "La presencia ejecutiva se construye con voz, postura y decisiones visibles. Fuente:Source:  ·  · Más texto útil de Sonia sobre cómo sostener una reunión importante." },
];
const ctx = (ask) => ({ index: async () => ({}), ask: ask || (async () => junk) });
const text = async (q, c = ctx()) => {
  const out = await callTool("ask", { query: q }, c);
  return JSON.stringify(out.structuredContent || out.content);
};

test("services question lists the 4 real services", async () => {
  const t = await text("¿Qué servicios ofrece Sonia McRorey?");
  for (const s of ["Asesoría de Imagen Integral", "Coaching de Imagen Estratégica", "Coaching de Seguridad y Posicionamiento Profesional", "Imagen Empresarial y Talleres"]) assert.match(t, new RegExp(s));
});

test("location question gives Guadalajara, Zapopan and video for LATAM", async () => {
  const t = await text("¿Dónde está Sonia?");
  assert.match(t, /Guadalajara/);
  assert.match(t, /Zapopan/);
  assert.match(t, /video/i);
});

test("presence question names the coaching service and no price", async () => {
  const t = await text("¿Cómo mejoro mi presencia profesional?");
  assert.match(t, /Coaching de Imagen Estratégica/);
  assert.doesNotMatch(t, /\$|MXN|USD|pesos/i);
});

test("junk snippets are removed and useful text stays", async () => {
  const t = await text("presencia ejecutiva reunión");
  assert.doesNotMatch(t, /Ver todos los temas|See all topics|Fuente:Source|"@context"|--- description/);
  assert.match(t, /voz, postura y decisiones visibles/);
});

test("a services answer still works when the search backend is down", async () => {
  const t = await text("¿Qué servicios ofrece Sonia?", ctx(async () => { throw new Error("down"); }));
  assert.match(t, /Asesoría de Imagen Integral/);
});

test("an unknown question with the backend down still returns the error", async () => {
  const out = await callTool("ask", { query: "pozole receta" }, ctx(async () => { throw new Error("down"); }));
  assert.equal(out.isError, true);
});
