import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The single definition of done for this repo. Runs every gate in order and
// stops at the first failure. CI runs exactly this; agents run it before
// claiming any change is complete.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUTS = ["dist", "dist-raiz"];
const ledger = [];

function run(command, args, env = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: "inherit", env: { ...process.env, ...env } });
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} exited ${result.status ?? result.signal}`);
}

function git(args) {
  const result = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout;
}

function listFiles(dir, base = dir) {
  return readdirSync(dir).sort().flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, base) : [path.relative(base, full)];
  });
}

function treeHashes(dir) {
  return new Map(listFiles(dir).map((file) => [file, createHash("sha256").update(readFileSync(path.join(dir, file))).digest("hex")]));
}

function treeDigest(hashes) {
  const hash = createHash("sha256");
  for (const [file, digest] of hashes) hash.update(`${file}\0${digest}\n`);
  return hash.digest("hex").slice(0, 16);
}

function step(name, fn) {
  const started = Date.now();
  try {
    const note = fn();
    ledger.push({ name, status: "PASS", seconds: (Date.now() - started) / 1000, note: note || "" });
  } catch (error) {
    ledger.push({ name, status: "FAIL", seconds: (Date.now() - started) / 1000, note: error.message });
    report();
    process.exit(1);
  }
}

function report() {
  console.log("\nVerify ledger");
  for (const row of ledger) {
    console.log(`${row.status}  ${row.name.padEnd(34)} ${row.seconds.toFixed(1).padStart(6)} s  ${row.note}`);
  }
}

const sourceStatusBefore = git(["status", "--porcelain"]);

// Every tracked browser and build script must parse. The build copies
// script.js as is, so a syntax error there would otherwise ship unnoticed.
step("scripts parse (node --check)", () => {
  const files = git(["ls-files", "*.js", "*.mjs"]).split("\n").filter(Boolean);
  const broken = files.filter((file) => spawnSync(process.execPath, ["--check", file], { cwd: ROOT }).status !== 0);
  if (broken.length) throw new Error(`syntax error in ${broken.join(", ")}`);
  return `${files.length} files`;
});

step("build main site", () => run("node", ["scripts/build-static.mjs"]));
step("validate main site", () => run("node", ["scripts/validate-build.mjs"]));
step("past-error checks", () => run("node", ["scripts/past-errors.mjs", "repo"]));
step("build La Raíz", () => run("node", ["scripts/build-raiz.mjs"]));
step("validate La Raíz", () => run("node", ["scripts/validate-raiz.mjs"]));
step("test conversion events", () => run("node", ["scripts/test-conversion-events.mjs"]));
step("test La Raíz FX pricing", () => run("node", ["scripts/test-raiz-fx.mjs"]));
step("Pages routes present", () => {
  for (const output of OUTPUTS) {
    const routes = JSON.parse(readFileSync(path.join(ROOT, output, "_routes.json"), "utf8"));
    if (routes.version !== 1 || !routes.include?.length) throw new Error(`${output}/_routes.json is invalid`);
  }
  return OUTPUTS.map((output) => `${output}/_routes.json`).join(", ");
});
step("only the current phone number", () => {
  // Sonia's old WhatsApp number (+52 664 610 5348) must not reach either site.
  const legacy = /6646105348|664\s?610\s?5348/;
  const hits = OUTPUTS.flatMap((output) => listFiles(path.join(ROOT, output))
    .filter((file) => /\.(html|md|txt|json|xml|js)$/.test(file))
    .filter((file) => legacy.test(readFileSync(path.join(ROOT, output, file), "utf8")))
    .map((file) => `${output}/${file}`));
  if (hits.length) throw new Error(`old phone number in ${hits.length} file(s), e.g. ${hits.slice(0, 5).join(", ")}`);
  const current = readFileSync(path.join(ROOT, "dist", "contacto", "index.html"), "utf8");
  if (!current.includes("523325922500")) throw new Error("dist/contacto is missing the current number");
  return "+52 33 2592 2500 only";
});
step("agent guide complete", () => {
  // llms.txt and llms-full.txt must point agents to the MCP server and the current WhatsApp.
  const required = ["https://coachdeimagen.com/mcp", "wa.me/523325922500"];
  for (const file of ["llms.txt", "llms-full.txt"]) {
    const text = readFileSync(path.join(ROOT, "dist", file), "utf8");
    const missing = required.filter((needle) => !text.includes(needle));
    if (missing.length) throw new Error(`dist/${file} is missing ${missing.join(", ")}`);
  }
  return "llms.txt, llms-full.txt";
});
step("llms hub and spokes", () => {
  // docs/LLMS_HUB_AND_SPOKE_PRD.md: hub links every spoke, spokes link the hub,
  // every link resolves, every canonical route is reachable, no route sits in two spokes.
  const dist = path.join(ROOT, "dist");
  const site = "https://coachdeimagen.com";
  const hub = readFileSync(path.join(dist, "llms.txt"), "utf8");
  if (Buffer.byteLength(hub) > 6 * 1024) throw new Error("llms.txt hub is over 6 KB");
  const spokes = readdirSync(path.join(dist, "llms")).filter((file) => file.endsWith(".txt")).sort();
  if (spokes.length !== 8) throw new Error(`expected 8 spokes, found ${spokes.length}`);
  const routeOf = (url) => url.replace(site, "").replace(/\/index\.md$/, "/").replace(/\.md$/, "").replace(/(.)\/$/, "$1");
  const links = (text) => [...text.matchAll(/\((https:\/\/coachdeimagen\.com\/[^)\s]*)\)/g)].map((match) => match[1]);
  const seen = new Map();
  for (const url of links(hub)) seen.set(routeOf(url), "hub");
  for (const file of spokes) {
    const text = readFileSync(path.join(dist, "llms", file), "utf8");
    if (!hub.includes(`${site}/llms/${file}`)) throw new Error(`hub does not link llms/${file}`);
    if (!text.includes(`${site}/llms.txt`)) throw new Error(`llms/${file} does not link the hub`);
    if (Buffer.byteLength(text) > 12 * 1024) throw new Error(`llms/${file} is over 12 KB`);
    for (const url of links(text)) {
      const local = url.replace(site, "");
      if (!existsSync(path.join(dist, local))) throw new Error(`llms/${file} links missing ${local}`);
      const route = routeOf(url);
      if (seen.get(route) && seen.get(route) !== "hub" && seen.get(route) !== file) throw new Error(`${route} is in both ${seen.get(route)} and ${file}`);
      if (!seen.has(route) || seen.get(route) === "hub") seen.set(route, file);
    }
  }
  const sitemap = readFileSync(path.join(dist, "sitemap.xml"), "utf8");
  const canonical = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => routeOf(match[1]));
  const unreached = canonical.filter((route) => !seen.has(route));
  if (unreached.length) throw new Error(`${unreached.length} routes not in hub or spokes, e.g. ${unreached.slice(0, 5).join(", ")}`);
  return `hub + ${spokes.length} spokes cover ${canonical.length} routes`;
});
step("Sonia ontology", () => run("node", ["scripts/audit-sonia-ontology.mjs"]));
step("Sonia ontology tests", () => run("node", ["--test", "tests/sonia-ontology.test.mjs"]));
step("MCP ask tests", () => run("node", ["--test", "tests/mcp-ask.test.mjs"]));
step("MCP off-topic test", () => run("node", ["--test", "tests/mcp-offtopic.test.mjs"]));
step("past-error check tests", () => run("node", ["--test", "tests/past-errors.test.mjs"]));
step("PRD skill load tests", () => run("node", ["--test", "tests/prd-skills.test.mjs"]));
step("Sonia harness tests", () => run("python3", ["-B", "-m", "unittest", "discover", "-s", "tests", "-p", "test_*.py"]));
step("functions smoke test", () => run("node", ["scripts/smoke-functions.mjs"]));

step("determinism (rebuild, compare)", () => {
  const first = new Map(OUTPUTS.map((output) => [output, treeHashes(path.join(ROOT, output))]));
  const snapshot = mkdtempSync(path.join(os.tmpdir(), "verify-"));
  try {
    for (const output of OUTPUTS) cpSync(path.join(ROOT, output), path.join(snapshot, output), { recursive: true });
    // Rebuild under a far-off timezone so timezone-dependent output also fails here.
    const otherZone = { TZ: "Pacific/Kiritimati" };
    run("node", ["scripts/build-static.mjs"], otherZone);
    run("node", ["scripts/build-raiz.mjs"], otherZone);
    const notes = [];
    for (const output of OUTPUTS) {
      const before = first.get(output);
      const after = treeHashes(path.join(ROOT, output));
      const changed = [...new Set([...before.keys(), ...after.keys()])].filter((file) => before.get(file) !== after.get(file));
      if (changed.length) throw new Error(`${output}: ${changed.length} file(s) differ between builds, e.g. ${changed.slice(0, 5).join(", ")}`);
      notes.push(`${output} ${treeDigest(after)}`);
    }
    return notes.join(", ");
  } finally {
    if (existsSync(snapshot)) rmSync(snapshot, { recursive: true, force: true });
  }
});

step("build leaves source untouched", () => {
  const after = git(["status", "--porcelain"]);
  if (after !== sourceStatusBefore) throw new Error(`git status changed during verify:\n${after}`);
});

report();
console.log("\nVerify passed.");
