import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONTACT, PERFIL, SERVICES } from "../functions/mcp.js";
import { buildOntology, validateOntology } from "../lib/sonia-ontology.mjs";
import { BUILD_YEAR } from "./build-clock.mjs";

// Loads the approved inputs, builds the ontology and validates it.
// Used by the site build (writes the file) and by the audit (prints the result).
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ONTOLOGY_BATCH = "content/knowledge/approved/2026-12-15-sonia-drive-files-batch.json";
export const ONTOLOGY_ROUTE = "/agent/sonia-ontologia.jsonld";

// The site's rendered hours (scripts/build-static.mjs CONTACT.hours). Read from source so the two cannot drift silently.
function siteHours() {
  const source = readFileSync(path.join(ROOT, "scripts/build-static.mjs"), "utf8");
  const match = source.match(/\n\s*hours:\s*"([^"]+)"/);
  if (!match) throw new Error("build-static.mjs CONTACT.hours not found");
  return match[1];
}

export function soniaOntology() {
  const batch = JSON.parse(readFileSync(path.join(ROOT, ONTOLOGY_BATCH), "utf8"));
  const buildYear = Number(BUILD_YEAR);
  const ontology = buildOntology({ cards: batch.cards, services: SERVICES, contact: CONTACT, perfil: PERFIL, batch, buildYear });
  const result = validateOntology(ontology, { siteHours: siteHours(), buildYear });
  return { ontology, ...result };
}
