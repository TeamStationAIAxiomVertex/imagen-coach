// Tests for scripts/prd-live-check.mjs against a fake local site. Run: node --test tests/
// Expected values are literals. One good site must pass every automatic check; each bad site breaks one fact.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { test } from "node:test";

const BOTS = ["GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-User", "PerplexityBot", "Google-Extended", "Cloudflare-AI-Search"];
const page = (n) => `<html lang="es"><head><title>Coach de Imagen ${n} | Sonia</title><meta name="description" content="${"Descripción clara de la página de Sonia McRorey, coach de imagen en Guadalajara. ".repeat(1)}"><link rel="canonical" href="x"><script type="application/ld+json">{"@type":"Person"}</script></head><body><h1>Uno</h1></body></html>`;

function site({ robots, mcpTools, askText }) {
  const srv = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const send = (s, t, ct = "text/plain") => { res.writeHead(s, { "content-type": ct }); res.end(t); };
      if (req.url === "/robots.txt") return send(200, robots);
      if (req.url === "/llms.txt") return send(200, "No inventes precios. Servidor /mcp");
      if (req.url === "/sitemap.xml") return send(200, `<urlset><url><loc>http://${req.headers.host}/</loc></url><url><loc>http://${req.headers.host}/a/</loc></url></urlset>`);
      if (req.url === "/mcp") {
        const m = JSON.parse(body);
        if (m.method === "tools/list") return send(200, JSON.stringify({ result: { tools: mcpTools } }), "application/json");
        return send(200, JSON.stringify({ result: { content: [{ text: askText }] } }), "application/json");
      }
      return send(200, page(req.url), "text/html");
    });
  });
  return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok(srv)));
}

const goodRobots = BOTS.map((b) => `User-agent: ${b}\nAllow: /\n`).join("\n") + "Content-Signal: search=yes, ai-input=yes, ai-train=no\n";
const tools = Array.from({ length: 16 }, (_, i) => ({ name: `herramienta_${i}`, description: "Devuelve datos públicos de Sonia." }));
const onTopic = "Sonia McRorey es coach de imagen en Guadalajara. ".repeat(10);

async function run(opts) {
  const srv = await site(opts);
  const { port } = srv.address();
  const r = await new Promise((ok) =>
    execFile("node", ["scripts/prd-live-check.mjs", "--site", `http://127.0.0.1:${port}`], { env: { ...process.env, PRD_PACE_MS: "0" } },
      (err, stdout) => ok({ status: err ? err.code : 0, stdout })));
  srv.close();
  return r;
}

test("a good site passes every automatic check", async () => {
  const r = await run({ robots: goodRobots, mcpTools: tools, askText: onTopic });
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /SUMMARY pass=\d+ fail=0 unverified=3/);
});

test("a missing AI bot fails A1", async () => {
  const r = await run({ robots: goodRobots.replace("GPTBot", "OtherBot"), mcpTools: tools, askText: onTopic });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL\s+A1/);
});

test("a tool description that names another tool fails A3b", async () => {
  const bad = tools.map((t, i) => (i === 0 ? { ...t, description: "Primero llama herramienta_1." } : t));
  const r = await run({ robots: goodRobots, mcpTools: bad, askText: onTopic });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL\s+A3b/);
});

test("navigation text in answers fails A4", async () => {
  const r = await run({ robots: goodRobots, mcpTools: tools, askText: "Saltar al contenido ".repeat(20) });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL\s+A4/);
});
