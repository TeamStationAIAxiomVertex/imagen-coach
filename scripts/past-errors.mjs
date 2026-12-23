#!/usr/bin/env node
// Automatic checks built from real mistakes of 2026-12-19 to 2026-12-23. Each check names the error it stops.
// Run: node scripts/past-errors.mjs repo | session | reply-lint <file|-> | merge-ready <check-runs.json>
// Exit 0 PASS. Exit 1 FAIL. A check that cannot run says UNVERIFIED and never counts as a pass.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// E1. A commit carried a Claude Co-Authored-By line. Repo rule forbids it (owner rule 2026-11-04).
export function coAuthorLines(messages) {
  return messages.split("\n").filter((l) => /^\s*co-authored-by:/i.test(l));
}

// E2. A pull request was merged while a required check had failed. Input is the GitHub check-runs list.
export function mergeBlockers(checkRuns) {
  const okResults = new Set(["success", "skipped", "neutral"]);
  return (checkRuns || [])
    .filter((c) => c.status !== "completed" || !okResults.has(c.conclusion))
    .map((c) => `${c.name}: ${c.status === "completed" ? c.conclusion : c.status}`);
}

// E3. Wrong facts. Owner fact 2026-12-23: she studied in 2010, launched services in 2011, has 15 years. Never services since 2010, never 14 years of experience.
import { CORRECTION, WRONG_FACTS } from "../lib/sonia-facts.mjs";
export function wrongFacts(text) {
  return WRONG_FACTS.filter(([re]) => re.test(text)).map(([, why]) => why);
}

// E4. Asking Lonnie to click, tap, type or sign in. He cannot use his hands. He answers a spoken YES.
const HANDS = [
  /\b(please|can you|could you|you (can|need to|must|should|have to)|when you are back[^.\n]{0,30}|at the mac:?)\s+[^.\n]{0,60}\b(click|tap|press|type|sign in|log in|paste|drag|approve|allow|open|run)\b/i,
  /^\s*[-*\d.)\s]*(click|tap|press|type|paste|drag|open|run)\b/im,
  /\bat the mac\b|\bone tap\b|\bpress (allow|deny|approve)\b|\ballow the (permission )?prompt\b|\bapprove the prompt\b/i,
  /\b(haz|hace|da|presiona|escribe|pega|abre|ejecuta)\s+(clic|click|tap|el|la|este|esto)\b/i,
];
export function handsAsks(text) {
  return HANDS.filter((re) => re.test(text)).map((re) => re.source.slice(0, 40));
}

// E5. Work ran in the Codex folder, where the sandbox blocked verify. Sonia's folder is the only place.
export function workdirProblem(top) {
  const p = top.replace(/\\/g, "/");
  if (/\/Documents\/Codex(\/|$)/.test(p)) return `inside Documents/Codex: ${p}`;
  if (!/\/(Documents|mnt)\/Sonia\//.test(p + "/")) return `not inside Documents/Sonia: ${p}`;
  return "";
}

// E6. Hooks did not load in a thread session, so rules never ran. A lock file proves the hook ran in a session.
export function hookEvidence(files, nowMs, maxHours = 24) {
  return files.some((f) => /(^|\/)lock-[^/]+\.json$/.test(f.name) && nowMs - f.mtimeMs < maxHours * 3600e3) ? "" : `no lock-*.json from the last ${maxHours} h, hooks did not load`;
}
export function hooksRegistered(settings) {
  const need = ["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop"];
  return need.filter((n) => !JSON.stringify(settings?.hooks?.[n] ?? "").includes("hook.sh"));
}

// E7. The done gate ran with no project test, so it ended PARTIAL on 2026-12-22. check_rules.py reads project_test.
export function gateConfigProblem(cfg) {
  return cfg && typeof cfg.project_test === "string" && cfg.project_test.trim() ? "" : "done_gate.json has no project_test, so the gate ends PARTIAL";
}

function git(args) {
  const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  return { ok: r.status === 0, out: r.stdout || "" };
}
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) {
    const f = path.join(dir, n);
    statSync(f).isDirectory() ? walk(f, out) : out.push(f);
  }
  return out;
}

const readJson = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };

function repoChecks() {
  const rows = [];
  const base = git(["merge-base", "HEAD", "origin/main"]);
  if (!base.ok) rows.push(["E1 no co-author lines", "UNVERIFIED", "origin/main not found, fetch it first"]);
  else {
    // The pushed branch can differ from the local one, and the pushed one is what GitHub merges (PR 33).
    const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]).out.trim();
    const ranges = [`${base.out.trim()}..HEAD`];
    if (git(["rev-parse", "--verify", "-q", `origin/${branch}`]).ok) ranges.push(`origin/main..origin/${branch}`);
    const hits = ranges.flatMap((r) => coAuthorLines(git(["log", "--format=%B", r]).out));
    rows.push(["E1 no co-author lines", hits.length ? "FAIL" : "PASS", hits.join(" | ") || `checked ${ranges.join(" and ")}`]);
  }
  const scanned = ["dist", "dist-raiz", "functions", "lib", "ontology"].flatMap((d) => walk(path.join(ROOT, d)))
    .concat(["llms.txt", "agent.md", "skill.md"].map((f) => path.join(ROOT, f)).filter(existsSync))
    .filter((f) => /\.(html|md|txt|json|js|mjs|xml)$/.test(f) && !f.endsWith(path.join("lib", "sonia-facts.mjs"))); // that file holds the patterns themselves
  // Old blog posts keep Sonia's words but the feed must put the current fact first. A post with a wrong fact and no correction fails.
  const POSTS = "dist/api/mcp/posts.json";
  const bad = [], fixed = [];
  for (const f of scanned) {
    const rel = path.relative(ROOT, f), text = readFileSync(f, "utf8");
    if (rel === POSTS) {
      for (const [id, p] of Object.entries(readJson(f)?.posts ?? {})) (wrongFacts(p.text).length ? (p.text.startsWith(CORRECTION) ? fixed : bad) : []).push(`${rel}: ${id}`);
    } else for (const why of wrongFacts(text)) bad.push(`${rel}: ${why}`);
  }
  rows.push(["E3 no wrong facts (2010, 14 years)", bad.length ? "FAIL" : scanned.length ? "PASS" : "UNVERIFIED", bad.slice(0, 5).join(" | ") || `${scanned.length} files`]);
  if (fixed.length) rows.push(["E3 old blog posts carry the current fact", "KNOWN", `${fixed.length} posts have the correction first`]);
  const miss = hooksRegistered(readJson(path.join(ROOT, ".claude/settings.json")));
  rows.push(["E6 hooks registered", miss.length ? "FAIL" : "PASS", miss.join(", ")]);
  return rows;
}

function sessionChecks() {
  const rows = [];
  const top = git(["rev-parse", "--show-toplevel"]).out.trim() || ROOT;
  const wd = workdirProblem(top);
  rows.push(["E5 work is in Sonia's folder", wd ? "FAIL" : "PASS", wd]);
  const dirs = [path.join(ROOT, ".claude/harness/logs"), path.join(os.homedir(), ".claude/harness/logs")];
  const files = dirs.flatMap((d) => (existsSync(d) ? readdirSync(d).map((n) => ({ name: n, mtimeMs: statSync(path.join(d, n)).mtimeMs })) : []));
  const ev = hookEvidence(files, Date.now());
  rows.push(["E6 hooks ran in this session", ev ? "FAIL" : "PASS", ev]);
  const gc = gateConfigProblem(readJson(path.join(ROOT, ".claude/done_gate.json")));
  rows.push(["E7 done gate has a project test", gc ? "FAIL" : "PASS", gc]);
  return rows;
}

function print(rows) {
  for (const [n, s, w] of rows) console.log(`${s.padEnd(10)} ${n}${w ? "  " + w : ""}`);
  const failed = rows.some(([, s]) => s === "FAIL");
  console.log(failed ? "FAIL" : rows.some(([, s]) => s === "UNVERIFIED") ? "PASS (with UNVERIFIED rows)" : "PASS");
  return failed ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [cmd, arg] = process.argv.slice(2);
  let code = 2;
  if (cmd === "repo") code = print(repoChecks());
  else if (cmd === "session") code = print(sessionChecks());
  else if (cmd === "reply-lint") {
    const text = readFileSync(arg === "-" || !arg ? 0 : arg, "utf8");
    const hits = handsAsks(text);
    const endsOk = /\bSay (YES|NEXT)\s*[.!]?\s*$/i.test(text.trim());
    code = print([["E4 asks no hand actions", hits.length ? "FAIL" : "PASS", hits.join(" | ")], ["E4 ends with Say YES or Say NEXT", endsOk ? "PASS" : "FAIL", ""]]);
  } else if (cmd === "merge-ready") {
    const data = readJson(arg);
    const runs = Array.isArray(data) ? data : data?.check_runs;
    const b = runs ? mergeBlockers(runs) : ["cannot read check runs"];
    code = print([["E2 every check passed before merge", b.length ? "FAIL" : "PASS", b.join(" | ")]]);
  } else console.log("usage: past-errors.mjs repo | session | reply-lint <file|-> | merge-ready <check-runs.json>");
  process.exit(code);
}
