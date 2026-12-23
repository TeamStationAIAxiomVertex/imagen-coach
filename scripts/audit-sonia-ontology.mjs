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

// Owner fact (2026-12-23): she studied in 2010 and launched services in 2011. No rendered page may say her services or business began in 2010.
// api/mcp/posts.json is Sonia's verbatim blog archive and keeps its original words.
const { readdirSync, statSync } = await import("node:fs");
const walk = (dir) => readdirSync(dir).flatMap((name) => { const full = path.join(dir, name); return statSync(full).isDirectory() ? walk(full) : [full]; });
const wrongYear = /(asesora|consultora|coach|negocio|servicios|business|practice|working)[^.\n<]{0,40}(desde (el )?|since )2010/i;
const stale = ["dist", "dist-raiz"].filter((out) => existsSync(path.join(ROOT, out)))
  .flatMap((out) => walk(path.join(ROOT, out)))
  .filter((file) => /\.(html|md|txt|json|jsonld)$/.test(file) && !file.endsWith(path.join("api", "mcp", "posts.json")))
  .filter((file) => wrongYear.test(readFileSync(file, "utf8")))
  .map((file) => path.relative(ROOT, file));
if (stale.length) {
  console.log(`ERROR services-since-2010 still rendered in ${stale.length} file(s): ${stale.slice(0, 5).join(", ")}`);
  process.exit(1);
}

// Owner fact (2026-12-16): the experience claim is "más de 15 años". Migrated articles said 13; no rendered page may.
const wrongExperience = /(?:más|mas) de (\d+) años de experiencia/gi;
const staleExperience = ["dist", "dist-raiz"].filter((out) => existsSync(path.join(ROOT, out)))
  .flatMap((out) => walk(path.join(ROOT, out)))
  .filter((file) => /\.(html|md|txt|json|jsonld)$/.test(file) && !file.endsWith(path.join("api", "mcp", "posts.json")))
  .filter((file) => [...readFileSync(file, "utf8").matchAll(wrongExperience)].some((m) => Number(m[1]) !== 15))
  .map((file) => path.relative(ROOT, file));
if (staleExperience.length) {
  console.log(`ERROR experience is not "más de 15 años" in ${staleExperience.length} file(s): ${staleExperience.slice(0, 5).join(", ")}`);
  process.exit(1);
}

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
  ["trayectoria since 2010", (g) => { g["@graph"].find((n) => n["@type"] === "Persona").trayectoria = "Consultora desde 2010."; }],
  ["credential year 2009", (g) => { const c = g["@graph"].find((n) => n["@type"] === "Credencial"); c.anios = [2009]; }],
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
