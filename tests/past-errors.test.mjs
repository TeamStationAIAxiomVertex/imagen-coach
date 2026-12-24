// Tests for scripts/past-errors.mjs. Run: node --test tests/past-errors.test.mjs
// Each error has a bad sample taken from a real thread (2026-12-19 to 2026-12-23) that must FAIL, and a good sample that must PASS.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { coAuthorLines, gateConfigProblem, handsAsks, hookEvidence, hooksRegistered, mergeBlockers, workdirProblem, wrongFacts } from "../scripts/past-errors.mjs";

const SCRIPT = path.resolve("scripts/past-errors.mjs");
// node --test sets NODE_TEST_CONTEXT, which makes a child node swallow its exit code. Drop it for child runs.
const ENV = { ...process.env };
delete ENV.NODE_TEST_CONTEXT;

test("E1 co-author line in a commit message", () => {
  const bad = "Add 8 approved answer cards (#33)\n\nCovers session length.\n\nCo-authored-by: Claude Sonnet 5.5 <noreply@anthropic.com>\n";
  assert.equal(coAuthorLines(bad).length, 1);
  assert.equal(coAuthorLines("Add 8 approved answer cards\n\nText comes only from approved pages.\n").length, 0);
});

test("E2 merge while a check failed (PR 33 Harness gate)", () => {
  const bad = [
    { name: "Harness gate", status: "completed", conclusion: "failure" },
    { name: "verify", status: "completed", conclusion: "success" },
  ];
  assert.deepEqual(mergeBlockers(bad), ["Harness gate: failure"]);
  assert.deepEqual(mergeBlockers([{ name: "verify", status: "in_progress", conclusion: null }]), ["verify: in_progress"]);
  assert.deepEqual(mergeBlockers([{ name: "verify", status: "completed", conclusion: "success" }, { name: "x", status: "completed", conclusion: "skipped" }]), []);
});

test("E2 merge-ready command exits 1 on a failed check and 0 on all green", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "pe-"));
  const badFile = path.join(dir, "bad.json");
  const goodFile = path.join(dir, "good.json");
  writeFileSync(badFile, JSON.stringify({ check_runs: [{ name: "Harness gate", status: "completed", conclusion: "failure" }] }));
  writeFileSync(goodFile, JSON.stringify({ check_runs: [{ name: "Harness gate", status: "completed", conclusion: "success" }] }));
  assert.equal(spawnSync("node", [SCRIPT, "merge-ready", badFile], { env: ENV }).status, 1);
  assert.equal(spawnSync("node", [SCRIPT, "merge-ready", goodFile], { env: ENV }).status, 0);
});

test("E3 wrong facts: 2010 and 14 years", () => {
  assert.equal(wrongFacts("Asesora de imagen desde el 2010 en Guadalajara").length, 1);
  assert.equal(wrongFacts("Sonia has 14 years of experience").length, 1);
  assert.equal(wrongFacts("Sonia tiene 14 años de experiencia").length, 1);
  assert.equal(wrongFacts("Soy consultora de imagen desde el 2010").length, 1);
  assert.equal(wrongFacts("te comparto mi experiencia trabajando con clientes desde hace 14 años").length, 1);
  assert.equal(wrongFacts("Después de 14 años trabajando en el mundo de la imagen").length, 1);
  assert.deepEqual(wrongFacts("aprender a convivir de nuevo despues de 14 años y esta vez en medio de una pandemia"), []);
  assert.deepEqual(wrongFacts("Estudió en 2010 y desde 2011 ofrece sus servicios. Más de 15 años de experiencia. Empezó en 2011. Hace más de 14 años, un curso en Buenos Aires."), []);
});

test("E4 asking Lonnie to use his hands", () => {
  const bad = [
    "Can you sign in to ChatGPT or Perplexity in the browser pane, so I can run the real test?",
    "Press Allow or Deny on the prompt in the thread.",
    "To send it up as a draft PR, allow the permission prompt on your Mac, then tell me to retry the push.",
    "When you are back at the Mac, one tap on New session, then Sonia's folder, gets it running.",
    "At the Mac: New session, pick Sonia's folder. I take it from there.",
  ];
  for (const t of bad) assert.ok(handsAsks(t).length > 0, t);
  const good = [
    "I clicked Allow with computer use. Say YES.",
    "The app refused to start the session. Say YES and I will retry once.",
    "Merging publishes the site. Say YES.",
  ];
  for (const t of good) assert.deepEqual(handsAsks(t), [], t);
});

test("E4 reply-lint command exits 1 on a hand ask and 0 on a clean reply", () => {
  const bad = spawnSync("node", [SCRIPT, "reply-lint", "-"], { env: ENV, input: "Press Allow on the prompt.\nSay YES" });
  const good = spawnSync("node", [SCRIPT, "reply-lint", "-"], { env: ENV, input: "PR 33 is live. I checked 8 pages.\nSay YES" });
  const noEnd = spawnSync("node", [SCRIPT, "reply-lint", "-"], { env: ENV, input: "PR 33 is live. What next?" });
  assert.equal(bad.status, 1);
  assert.equal(good.status, 0);
  assert.equal(noEnd.status, 1);
});

test("E5 work outside Sonia's folder", () => {
  assert.match(workdirProblem("/Users/lonniemcrorey/Documents/Codex/repos/imagen-coach-6ivyn5"), /Codex/);
  assert.match(workdirProblem("/Users/lonniemcrorey/Projects/imagen-coach"), /not inside/);
  assert.equal(workdirProblem("/Users/lonniemcrorey/Documents/Sonia/imagen-coach"), "");
  assert.equal(workdirProblem("/Users/lonniemcrorey/Documents/Sonia/worktrees/aeo"), "");
});

test("E6 hooks did not load in a session", () => {
  const now = Date.now();
  assert.match(hookEvidence([], now), /hooks did not load/);
  assert.match(hookEvidence([{ name: "lock-abc.json", mtimeMs: now - 3 * 86400e3 }], now), /hooks did not load/);
  assert.equal(hookEvidence([{ name: "lock-abc.json", mtimeMs: now - 3600e3 }], now), "");
  assert.deepEqual(hooksRegistered({ hooks: { SessionStart: [{ hooks: [{ command: "sh x/hook.sh" }] }] } }), ["UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop"]);
  const all = Object.fromEntries(["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop"].map((n) => [n, [{ hooks: [{ command: "sh x/hook.sh" }] }]]));
  assert.deepEqual(hooksRegistered({ hooks: all }), []);
});

test("E7 done gate without a project test ends PARTIAL", () => {
  assert.match(gateConfigProblem({ test: "npm run -s verify", timeout: 900 }), /no project_test/);
  assert.match(gateConfigProblem(null), /no project_test/);
  assert.equal(gateConfigProblem({ test: "x", project_test: "npm run -s verify" }), "");
});

test("a bad commit in a throwaway repo makes the repo command fail", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "pe-repo-"));
  const run = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8" });
  run("init", "-q", "-b", "main");
  run("config", "user.email", "t@example.com");
  run("config", "user.name", "t");
  writeFileSync(path.join(dir, "a.txt"), "a");
  run("add", ".");
  run("commit", "-qm", "base");
  run("update-ref", "refs/remotes/origin/main", "HEAD");
  run("checkout", "-qb", "feature");
  writeFileSync(path.join(dir, "b.txt"), "b");
  run("add", ".");
  run("commit", "-qm", "work\n\nCo-Authored-By: Claude <noreply@anthropic.com>");
  const copy = path.join(dir, "scripts");
  execFileSync("mkdir", ["-p", copy, path.join(dir, ".claude"), path.join(dir, "lib")]);
  execFileSync("cp", [SCRIPT, copy]);
  execFileSync("cp", [path.resolve("lib/sonia-facts.mjs"), path.join(dir, "lib")]);
  writeFileSync(path.join(dir, ".claude/settings.json"), "{}");
  const r = spawnSync("node", [path.join(copy, "past-errors.mjs"), "repo"], { cwd: dir, encoding: "utf8", env: ENV });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL\s+E1 no co-author lines/);
});

test("E1 commit-msg hook blocks a co-author line and allows a clean message", () => {
  const hook = path.resolve("scripts/git-hooks/commit-msg");
  const dir = mkdtempSync(path.join(os.tmpdir(), "pe-hook-"));
  const bad = path.join(dir, "bad"), good = path.join(dir, "good");
  writeFileSync(bad, "work\n\nCo-Authored-By: Claude <noreply@anthropic.com>\n");
  writeFileSync(good, "work\n\nClaude-Session: https://example.com\n");
  assert.equal(spawnSync("sh", [hook, bad]).status, 1);
  assert.equal(spawnSync("sh", [hook, good]).status, 0);
});

test("E3 the MCP feed puts the current fact first on old posts", async () => {
  const { withCorrection, CORRECTION } = await import("../lib/sonia-facts.mjs");
  const old = "Soy consultora de imagen desde el 2010 en estos años me he seguido formando";
  assert.ok(withCorrection(old).startsWith(CORRECTION));
  assert.ok(withCorrection(old).includes(old));
  assert.equal(withCorrection(withCorrection(old)), withCorrection(old));
  assert.equal(withCorrection("Un texto sin datos de años"), "Un texto sin datos de años");
});
