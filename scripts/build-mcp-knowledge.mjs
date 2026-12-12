// Builds mcp/knowledge.json from the published Markdown in dist/.
// Pure function of the commit: run after `npm run build`. No clock, no network.
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const DIST = join(ROOT, "dist");
const SITE = "https://coachdeimagen.com";

function walk(dir) {
  return readdirSync(dir).sort().flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".md") ? [p] : [];
  });
}

const pages = walk(DIST)
  .filter((p) => !relative(DIST, p).startsWith("."))
  .map((p) => {
    const rel = relative(DIST, p).replace(/\\/g, "/");
    const md = readFileSync(p, "utf8");
    const title = (md.match(/^#\s+(.+)$/m) || [, rel])[1].trim();
    const canon = (md.match(/^URL can[oó]nica:\s*(\S+)/m) || [])[1];
    const route = rel === "index.md" ? "/" : "/" + rel.replace(/\.md$/, "/");
    const summary = (md.match(/## Resumen\s+([\s\S]*?)(\n## |$)/) || [, ""])[1].trim();
    const kind = rel.startsWith("aeo/cards/") ? "respuesta"
      : rel.startsWith("imagen-presencia/") ? "articulo"
      : rel.startsWith("servicios-") ? "servicio"
      : rel.startsWith("comparaciones") ? "comparacion" : "pagina";
    return { route, url: canon || SITE + route, title, kind, summary, markdown: md };
  });

const program = JSON.parse(readFileSync(join(ROOT, "raiz/program.json"), "utf8"));

mkdirSync(join(ROOT, "mcp"), { recursive: true });
writeFileSync(join(ROOT, "mcp/knowledge.json"), JSON.stringify({
  site: SITE,
  page_count: pages.length,
  program: { name: program.name, url: program.canonicalUrl, duration: program.durationLabel, audience: program.audience, description: program.description },
  pages,
}) + "\n");
console.log(`mcp/knowledge.json: ${pages.length} pages`);
