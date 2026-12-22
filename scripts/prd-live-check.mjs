#!/usr/bin/env node
// Live outcome checks for docs/PRD_AEO_GEO_SEO.md. Reads the network on purpose, so it is NOT part of
// `npm run verify` (builds must never fetch). Run: node scripts/prd-live-check.mjs [--site https://coachdeimagen.com] [--json out.json]
// Exit 0 when every check passes, 1 when any fails. UNVERIFIED items need a person or Search Console and are listed, never faked.

const args = process.argv.slice(2);
const arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const SITE = arg("--site", "https://coachdeimagen.com").replace(/\/$/, "");
const OUT = arg("--json", "");
const results = [];
const rec = (id, outcome, target, actual, pass, note = "") =>
  results.push({ id, outcome, target, actual, status: pass ? "PASS" : "FAIL", note });

const get = async (url, init) => {
  const t0 = Date.now();
  const r = await fetch(url, { redirect: "follow", ...init });
  const text = await r.text();
  return { status: r.status, text, ms: Date.now() - t0, headers: r.headers, url: r.url };
};
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

// A1 AI crawlers allowed, training refused
{
  const { text } = await get(`${SITE}/robots.txt`);
  const bots = ["GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-User", "PerplexityBot", "Google-Extended", "Cloudflare-AI-Search"];
  const missing = bots.filter((b) => !new RegExp(`User-agent:\\s*${b}\\s*\\n\\s*Allow:\\s*/`, "i").test(text));
  const policy = /Content-Signal:\s*search=yes,\s*ai-input=yes,\s*ai-train=no/i.test(text);
  rec("A1", "AEO", "8 named AI bots allowed and ai-train=no", `missing=[${missing}] policy=${policy}`, !missing.length && policy);
}

// A2 llms.txt
{
  const r = await get(`${SITE}/llms.txt`);
  rec("A2", "AEO", "llms.txt 200, says no invented prices, links /mcp", `status=${r.status} noPrices=${/No inventes precios/i.test(r.text)} mcp=${/\/mcp/.test(r.text)}`,
    r.status === 200 && /No inventes precios/i.test(r.text) && /\/mcp/.test(r.text));
}

// A3 MCP: tool count, read only, directory rule (no description names another tool or instructs the model)
{
  const r = await get(`${SITE}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
  let tools = [];
  try { tools = JSON.parse(r.text.replace(/^data:\s*/m, "").trim()).result.tools; } catch { /* leave empty */ }
  const names = tools.map((t) => t.name);
  const offenders = tools.filter((t) => names.some((n) => n !== t.name && new RegExp(`\\b${n}\\b`).test(t.description || "")));
  rec("A3a", "AEO", "MCP lists >= 16 tools", `${tools.length} tools`, tools.length >= 16);
  rec("A3b", "AEO", "No tool description names another tool", `offenders=[${offenders.map((t) => t.name)}]`, offenders.length === 0);
  rec("A3c", "AEO", "tools/list answers in <= 1500 ms", `${r.ms} ms`, r.ms <= 1500);
}

// A4 answer quality: 10 buyer questions must return on topic text, not navigation or raw JSON-LD
{
  const qs = ["¿Qué es un coach de imagen?", "¿Cuánto cuesta una asesoría de imagen con Sonia?", "¿Cómo agendo el diagnóstico?", "¿Atiende en línea?", "¿Cuántos años de experiencia tiene Sonia?",
    "¿Qué servicios ofrece Sonia McRorey?", "¿Dónde está Sonia?", "¿Qué horario tiene?", "¿Qué es la imagen ejecutiva?", "¿Cómo mejoro mi presencia profesional?"];
  let good = 0; const bad = [];
  for (const q of qs) {
    try {
      const r = await get(`${SITE}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "ask", arguments: { question: q, query: q } } }) });
      const body = r.text;
      const junk = /"@context"|"@type"|Saltar al contenido|Skip to content|Menú principal/i.test(body);
      if (body.length > 200 && !junk && !/error/i.test(body.slice(0, 80))) good++; else bad.push(q);
    } catch { bad.push(q); }
    await new Promise((s) => setTimeout(s, Number(process.env.PRD_PACE_MS ?? 4600))); // site rate limit: ~16 calls then 429
  }
  rec("A4", "AEO", ">= 9 of 10 buyer questions answered on topic (no nav text, no raw JSON-LD)", `${good}/10`, good >= 9, bad.length ? `weak: ${bad.join(" | ")}` : "");
}

// S1..S4 page level checks over every sitemap URL
{
  const idx = await get(`${SITE}/sitemap.xml`);
  const urls = [...new Set(locs(idx.text))].filter((u) => !u.endsWith(".xml"));
  const bad = { title: [], desc: [], h1: [], canon: [], lang: [], ld: [], status: [] };
  const titles = new Map();
  let n = 0;
  for (const u of urls) {
    let r; try { r = await get(u); } catch { bad.status.push(u); continue; }
    n++;
    if (r.status !== 200) { bad.status.push(`${u} ${r.status}`); continue; }
    const h = r.text;
    const title = (h.match(/<title>([^<]*)<\/title>/i) || [])[1] || "";
    const desc = (h.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i) || [])[1] || "";
    if (!title || title.length > 70) bad.title.push(u);
    titles.set(title, [...(titles.get(title) || []), u]);
    if (desc.length < 70 || desc.length > 170) bad.desc.push(u);
    if ((h.match(/<h1[\s>]/gi) || []).length !== 1) bad.h1.push(u);
    if (!/<link[^>]+rel="canonical"/i.test(h)) bad.canon.push(u);
    if (!/<html[^>]+lang="es/i.test(h)) bad.lang.push(u);
    for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) { try { JSON.parse(m[1]); } catch { bad.ld.push(u); } }
  }
  const dupes = [...titles.entries()].filter(([, v]) => v.length > 1).length;
  rec("S1", "SEO", "every sitemap page is 200", `${n}/${urls.length} fetched, non-200=${bad.status.length}`, bad.status.length === 0, bad.status.slice(0, 5).join("; "));
  rec("S2", "SEO", "every page: title 1..70 chars, description 70..170, one h1, canonical, lang es", `title=${bad.title.length} desc=${bad.desc.length} h1=${bad.h1.length} canon=${bad.canon.length} lang=${bad.lang.length}`,
    !bad.title.length && !bad.desc.length && !bad.h1.length && !bad.canon.length && !bad.lang.length, [...bad.title, ...bad.desc, ...bad.h1].slice(0, 5).join("; "));
  rec("S3", "SEO", "no duplicate titles; all JSON-LD parses", `duplicateTitles=${dupes} badJsonLd=${bad.ld.length}`, dupes === 0 && bad.ld.length === 0);
}

// S4 speed (server response). Core Web Vitals need Lighthouse (see PRD test S5).
{
  const r = await get(`${SITE}/`);
  rec("S4", "SEO", "home HTML in <= 800 ms", `${r.ms} ms`, r.ms <= 800);
}

// Things no script here can prove
for (const [id, what] of [["R1", "Google top 10 for 6 head queries in Mexico (needs Search Console, Lonnie's grant)"], ["R2", "Share of 20 fixed prompts that cite coachdeimagen.com in ChatGPT, Claude, Perplexity, Gemini (needs a person or API run)"], ["R3", "Google Business Profile claimed and matches site NAP (needs Sonia's login)"]])
  results.push({ id, outcome: "MANUAL", target: what, actual: "not measured", status: "UNVERIFIED", note: "" });

const fail = results.filter((r) => r.status === "FAIL").length;
for (const r of results) console.log(`${r.status.padEnd(10)} ${r.id.padEnd(4)} ${r.target}\n           actual: ${r.actual}${r.note ? `\n           note: ${r.note}` : ""}`);
console.log(`\nSUMMARY pass=${results.filter((r) => r.status === "PASS").length} fail=${fail} unverified=${results.filter((r) => r.status === "UNVERIFIED").length}`);
if (OUT) (await import("node:fs")).writeFileSync(OUT, JSON.stringify({ site: SITE, results }, null, 2));
process.exit(fail ? 1 : 0);
