// Tests for lib/sonia-ontology.mjs. Run: node --test tests/
// The good graph comes from the real approved data. Each bad case breaks one fact
// and must be caught. Expected values are literals, not recomputed from the code.
import assert from "node:assert/strict";
import { test } from "node:test";
import { validateOntology, timesIn, slug } from "../lib/sonia-ontology.mjs";
import { soniaOntology } from "../scripts/sonia-ontology-data.mjs";

const SITE_HOURS = "Solo con Citas: Lunes a viernes, de 9:00 a.m. a 6:00 p.m.; sábados en horario a coordinar.";
const { ontology } = soniaOntology();
const buildYear = 2026;
const check = (graph) => validateOntology(graph, { siteHours: SITE_HOURS, buildYear });
const copy = () => JSON.parse(JSON.stringify(ontology));
const first = (g, type) => g["@graph"].find((n) => n["@type"] === type);

test("the approved data passes with the expected counts", () => {
  const { errors, counts } = check(copy());
  assert.deepEqual(errors, []);
  assert.equal(counts.Persona, 1);
  assert.equal(counts.Servicio, 4);
  assert.equal(counts.Pregunta, 37);
  assert.equal(counts.Fuente, 4);
});

test("times read as minutes after midnight", () => {
  assert.deepEqual(timesIn("de 9:00 a.m. a 6:00 p.m."), [540, 1080]);
  assert.deepEqual(timesIn("de 9:00 a 18:00"), [540, 1080]);
});

test("ids are stable slugs", () => {
  assert.equal(slug("Colorimetría"), "colorimetria");
  assert.equal(slug("Coach de Imagen en Guadalajara"), "coach-de-imagen-en-guadalajara");
});

const broken = {
  "a dangling link": (g) => { first(g, "Pregunta").responde_a = { "@id": "sonia:tema/no-existe" }; },
  "an orphan entity": (g) => { g["@graph"].push({ "@id": "sonia:tema/suelto", "@type": "Tema", nombre: "Suelto" }); },
  "a duplicate id": (g) => { g["@graph"].push({ ...g["@graph"][0] }); },
  "a price": (g) => { first(g, "Pregunta").respuesta += " Cuesta $2,500 MXN."; },
  "a percentage": (g) => { first(g, "Pregunta").respuesta += " El 38% es voz."; },
  "a client quote": (g) => { first(g, "Pregunta").respuesta += " Una de mis clientas me dijo que cambió."; },
  "a start year other than 2011": (g) => { first(g, "Persona").experiencia = "Dedicada desde 2009."; },
  "a school year of 2010": (g) => { first(g, "Persona").escuela = "Directora de su escuela (desde 2010)."; },
  "a credential year of 2010": (g) => { first(g, "Credencial").anios = [2010]; },
  "a 45 minute diagnosis": (g) => { first(g, "Pregunta").respuesta += " Un diagnóstico gratuito de 45 minutos."; },
  "hours that differ from the MCP": (g) => { first(g, "Pregunta").respuesta += " Atiende de 10:00 a 19:00."; },
};

for (const [name, breakIt] of Object.entries(broken)) {
  test(`the checker catches ${name}`, () => {
    const g = copy();
    breakIt(g);
    assert.ok(check(g).errors.length > 0, `no error for ${name}`);
  });
}
