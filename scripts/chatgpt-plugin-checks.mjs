#!/usr/bin/env node
// Checks for the ChatGPT plugin package. Each check names the failure it stops.
// Run: node scripts/chatgpt-plugin-checks.mjs <plugin-dir> <zip-manifest-json>
// Exit 0 PASS. Exit 1 FAIL.

export const SUBTITLE_LIMIT = 30;

// P1. OpenAI blocked the 2026-12-24 upload: subtitle was 36 characters, limit 30.
export function subtitleProblem(subtitle) {
  if (typeof subtitle !== "string" || subtitle.length === 0) return "subtitle missing";
  if (subtitle.length > SUBTITLE_LIMIT) return `subtitle is ${subtitle.length} characters, limit ${SUBTITLE_LIMIT}`;
  return "";
}

// P2. The skill must name every server tool, so ChatGPT knows when to call each one.
export function missingTools(skillText, toolNames) {
  return toolNames.filter((t) => !skillText.includes(t));
}

// P3. The zip must carry the same subtitle as the source manifest. A stale zip was uploaded once.
export function zipMatchesSource(source, zipped) {
  if (source.shortDescription !== zipped.shortDescription) {
    return `zip subtitle differs from source: "${zipped.shortDescription}" vs "${source.shortDescription}"`;
  }
  return "";
}

// CLI: node scripts/chatgpt-plugin-checks.mjs <plugin-dir> <zip-manifest-json> <tools-source>
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [dir, zipJson, toolsSrc] = process.argv.slice(2);
  if (!dir || !zipJson || !toolsSrc) {
    console.log("UNVERIFIED usage: <plugin-dir> <zip-manifest-json> <tools-source>");
    process.exit(1);
  }
  const src = JSON.parse(readFileSync(`${dir}/plugin.json`, "utf8"));
  const zipped = JSON.parse(zipJson);
  const subtitle = (m) => m?.extensions?.["com.openai"]?.interface?.shortDescription;
  const skill = readFileSync(`${dir}/skills/coach-de-imagen-sonia-mcrorey/SKILL.md`, "utf8");
  const tools = [...new Set([...readFileSync(toolsSrc, "utf8").matchAll(/name: "([a-z_]+)"/g)].map((m) => m[1]))];
  const gaps = missingTools(skill, tools);
  const results = [
    ["P1 subtitle within limit", subtitleProblem(subtitle(src))],
    ["P2 skill names every tool", gaps.length ? `missing: ${gaps.join(", ")}` : ""],
    ["P3 zip matches source", zipMatchesSource({ shortDescription: subtitle(src) }, { shortDescription: subtitle(zipped) })],
  ];
  let fail = false;
  for (const [name, problem] of results) {
    console.log(`${problem ? "FAIL" : "PASS"}  ${name}${problem ? `  ${problem}` : ""}`);
    if (problem) fail = true;
  }
  process.exit(fail ? 1 : 0);
}
