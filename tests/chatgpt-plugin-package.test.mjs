// Tests for scripts/chatgpt-plugin-checks.mjs. Run: node --test tests/chatgpt-plugin-package.test.mjs
// Each check has a bad sample (must FAIL) and a good sample (must PASS).
// Bad samples come from the 2026-12-24 OpenAI review: subtitle 36 characters, limit 30.
import assert from "node:assert/strict";
import { test } from "node:test";
import { missingTools, subtitleProblem, zipMatchesSource } from "../scripts/chatgpt-plugin-checks.mjs";

test("P1 subtitle over 30 characters fails", () => {
  assert.match(subtitleProblem("Presence check and requests to Sonia"), /36 characters/);
});

test("P1 subtitle of 30 characters or fewer passes", () => {
  assert.equal(subtitleProblem("Presence check with Sonia"), "");
  assert.equal(subtitleProblem("x".repeat(30)), "");
});

test("P1 missing subtitle fails", () => {
  assert.match(subtitleProblem(undefined), /missing/);
});

test("P2 skill that omits a server tool fails and names it", () => {
  assert.deepEqual(missingTools("uses search_sonia and get_page", ["search_sonia", "get_page", "ask"]), ["ask"]);
});

test("P2 skill that names every server tool passes", () => {
  assert.deepEqual(missingTools("search_sonia get_page ask", ["search_sonia", "get_page", "ask"]), []);
});

test("P3 zip with a different subtitle than source fails", () => {
  const src = { shortDescription: "Presence check with Sonia" };
  const zipped = { shortDescription: "Presence check and requests to Sonia" };
  assert.match(zipMatchesSource(src, zipped), /differs/);
});

test("P3 zip identical to source passes", () => {
  const src = { shortDescription: "Presence check with Sonia" };
  assert.equal(zipMatchesSource(src, { ...src }), "");
});
