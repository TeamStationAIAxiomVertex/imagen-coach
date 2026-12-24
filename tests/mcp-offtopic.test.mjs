// Off-topic check for search_sonia. Run: node --test tests/mcp-offtopic.test.mjs
// Bad sample: "receta de pozole" matched a post on the word "receta" (2026-12-24, live: 3 publicaciones).
// Good sample: a real topic still returns its page.
import assert from "node:assert/strict";
import { test } from "node:test";
import { searchIndex } from "../functions/mcp.js";

const index = {
  cards: [],
  concepts: [],
  llms: [],
  pages: [{ title: "Asesoría de imagen personal", description: "Imagen personal y presencia profesional", route: "/imagen-personal/", keywords: "imagen personal" }],
  posts: [{ id: "p1", title: "Receta de la semana para la familia", excerpt: "Una receta sencilla de cocina casera.", keywords: "receta cocina", url: "https://coachdeimagen.com/blog/receta/", date: "2025-01-01" }],
};

test("off-topic question about a recipe returns nothing from Sonia's pages", () => {
  assert.deepEqual(searchIndex(index, "Dame una receta de pozole", "es", 8), []);
});

test("on-topic question still returns Sonia's page", () => {
  const found = searchIndex(index, "imagen personal", "es", 8);
  assert.ok(found.some((r) => r.url.includes("/imagen-personal/")));
});

test("a question with one word the site never uses still finds the on-topic page", () => {
  const found = searchIndex(index, "asesoría de imagen personal pozole", "es", 8);
  assert.ok(found.some((r) => r.url.includes("/imagen-personal/")));
});

test("a question made only of words the site never uses returns nothing", () => {
  assert.deepEqual(searchIndex(index, "pozole menudo birria", "es", 8), []);
});
