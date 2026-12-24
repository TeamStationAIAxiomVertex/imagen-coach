// The PRD must name the right skills per work package, for Sonia's domain. Run: node --test tests/
// Expected values are literals. docs/prd/skills.json is the load list; the PRD must say the same thing.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const prd = readFileSync("docs/PRD_AEO_GEO_SEO.md", "utf8");
const load = JSON.parse(readFileSync("docs/prd/skills.json", "utf8"));
const sections = prd.split(/^### /m).slice(1).filter((s) => /^WP\d+ /.test(s));

test("every work package in the PRD has the same skills as the load list, and a test", () => {
  assert.deepEqual(sections.map((s) => s.split(" ")[0]), load.packages.map((p) => p.id));
  for (const [i, s] of sections.entries()) {
    const named = [...(s.match(/^Skills: (.*)$/m)?.[1] || "").matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    assert.ok(named.length > 0, `${load.packages[i].id} names no skill`);
    assert.deepEqual(named, load.packages[i].skills, load.packages[i].id);
    assert.match(s, /^Test: \S/m, `${load.packages[i].id} has no test`);
  }
});

test("every package loads the Sonia rules skill, at most 4 skills", () => {
  for (const p of load.packages) {
    assert.ok(p.skills.includes("anthropic-skills:arnes-nuclear-sonia"), p.id);
    assert.ok(p.skills.length <= 4, `${p.id} loads ${p.skills.length}`);
  }
});

test("only Sonnet 5.6 and Haiku 5.5 are allowed", () => {
  assert.deepEqual(load.models, { top: "claude-sonnet-5-6", menial: "claude-haiku-5-5" });
  for (const p of load.packages) assert.ok(Object.values(load.models).includes(p.model), `${p.id} uses ${p.model}`);
});

test("the PRD is about Sonia's domain: 4 services, her market, her facts", () => {
  for (const s of ["Asesoría de Imagen Integral", "Coaching de Imagen Estratégica", "Coaching de Seguridad y Posicionamiento Profesional", "Imagen Empresarial y Talleres", "Guadalajara", "Zapopan", "LATAM", "WhatsApp"]) assert.ok(prd.includes(s), s);
  assert.match(prd, /studied in 2010/);
  assert.match(prd, /launched her services in 2011/);
  assert.doesNotMatch(prd, /\b14 años\b(?!")|trained[^.\n]*in 2011|has not approved the 24/);
});
