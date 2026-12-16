import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ONTOLOGY_ROUTE, soniaOntology } from "./sonia-ontology-data.mjs";

// Fails on any ontology error, prints warnings for review, and checks that the
// built file matches a fresh build of the graph.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { ontology, errors, warnings, counts } = soniaOntology();

console.log(`Sonia ontology: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}`);
for (const warning of warnings) console.log(`WARN  ${warning}`);
for (const error of errors) console.log(`ERROR ${error}`);

const built = path.join(ROOT, "dist", ONTOLOGY_ROUTE);
if (existsSync(built) && readFileSync(built, "utf8") !== `${JSON.stringify(ontology, null, 2)}\n`) {
  console.log(`ERROR dist${ONTOLOGY_ROUTE} differs from a fresh build`);
  process.exit(1);
}
if (errors.length) process.exit(1);

// The validator must catch each kind of bad fact. Break one thing at a time and expect an error.
const broken = [
  ["dangling link", (g) => { g["@graph"].find((n) => n["@type"] === "Pregunta").responde_a = { "@id": "sonia:tema/no-existe" }; }],
  ["orphan", (g) => { g["@graph"].push({ "@id": "sonia:tema/suelto", "@type": "Tema", nombre: "Suelto" }); }],
  ["price", (g) => { g["@graph"].find((n) => n["@type"] === "Pregunta").respuesta += " Cuesta $2,500 MXN."; }],
  ["percentage", (g) => { g["@graph"].find((n) => n["@type"] === "Pregunta").respuesta += " El 38% es voz."; }],
  ["client quote", (g) => { g["@graph"].find((n) => n["@type"] === "Pregunta").respuesta += " Una de mis clientas me dijo que cambió."; }],
  ["wrong start year", (g) => { g["@graph"].find((n) => n["@type"] === "Persona").experiencia = "Dedicada desde 2009."; }],
  ["wrong diagnosis length", (g) => { g["@graph"].find((n) => n["@type"] === "Pregunta").respuesta += " Un diagnóstico gratuito de 45 minutos."; }],
  ["wrong hours", (g) => { g["@graph"].find((n) => n["@type"] === "Pregunta").respuesta += " Atiende de 10:00 a 19:00."; }],
  ["duplicate id", (g) => { g["@graph"].push({ ...g["@graph"][0] }); }],
];
const { validateOntology } = await import("../lib/sonia-ontology.mjs");
const { BUILD_YEAR } = await import("./build-clock.mjs");
const missed = broken.filter(([, breakIt]) => {
  const copy = JSON.parse(JSON.stringify(ontology));
  breakIt(copy);
  return validateOntology(copy, { siteHours: "lunes a viernes, de 9:00 a.m. a 6:00 p.m.; sábados en horario a coordinar", buildYear: Number(BUILD_YEAR) }).errors.length === 0;
}).map(([name]) => name);
if (missed.length) {
  console.log(`ERROR validator missed: ${missed.join(", ")}`);
  process.exit(1);
}
console.log(`Validator caught all ${broken.length} broken cases.`);
console.log("Sonia ontology passed.");
