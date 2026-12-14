import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";

// Public answer-card pages (/respuestas) and the MCP search index.
// Spanish cards are the approved source. English comes from a stored
// translation file and is used only while its source hash still matches.

export const ANSWERS_ROUTE = "/respuestas";

export const LAYER_EN = {
  "core-image-coaching": "Image coaching",
  "executive-presence": "Executive presence",
  appearance: "Visible image, color and wardrobe",
  psychology: "Confidence, identity and self-perception",
  "women-professionals": "Women professionals",
  entrepreneurs: "Business owners and personal brand",
  corporate: "Companies and teams",
  "country-city-pages": "Mexico, Latin America and Hispanic markets",
};

export function cardSourceHash(card) {
  return createHash("sha256").update(`${card.question}\n${card.answer}`).digest("hex").slice(0, 16);
}

export function loadEnglish(file) {
  if (!existsSync(file)) return new Map();
  const data = JSON.parse(readFileSync(file, "utf8"));
  return new Map((data.cards || []).map((card) => [card.id, card]));
}

export function englishFor(card, english) {
  const en = english.get(card.id);
  if (!en || en.sourceHash !== cardSourceHash(card)) return null;
  return { question: en.question, answer: en.answer };
}

// Spanish public slugs for the knowledge layers.
export const LAYER_SLUG = {
  "core-image-coaching": "coaching-de-imagen",
  "executive-presence": "presencia-ejecutiva",
  appearance: "imagen-color-guardarropa",
  psychology: "seguridad-identidad",
  "women-professionals": "mujeres-profesionales",
  entrepreneurs: "empresarias-marca-personal",
  corporate: "empresas-equipos",
  "country-city-pages": "mexico-latam",
};

export function layerRoute(layerId) {
  return `${ANSWERS_ROUTE}/${LAYER_SLUG[layerId] || layerId}`;
}

export function cardUrl(siteUrl, card) {
  return `${siteUrl}${layerRoute(card.layerId)}#${card.id}`;
}

const LANG_SCRIPT = `<script>(function(){var d=document.documentElement,k="sonia-lang",l;try{l=localStorage.getItem(k)}catch(e){}if(!l)l=/^en\\b/i.test(navigator.language||"")?"en":"es";d.setAttribute("data-show",l);document.addEventListener("click",function(e){var b=e.target.closest("[data-set-lang]");if(!b)return;var v=b.getAttribute("data-set-lang");d.setAttribute("data-show",v);try{localStorage.setItem(k,v)}catch(e){}});})();</script>`;

const LANG_STYLE = `<style>[data-show="es"] .lang-en,[data-show="en"] .lang-es{display:none}.lang-toggle{display:flex;gap:8px;margin:12px 0 4px}.lang-toggle button{font:inherit;padding:6px 12px;border:1px solid currentColor;border-radius:999px;background:transparent;cursor:pointer}[data-show="es"] [data-set-lang="es"],[data-show="en"] [data-set-lang="en"]{background:#111;color:#fff}.answer-list{display:grid;gap:12px;padding:0;list-style:none}.answer-card{border:1px solid rgba(0,0,0,.12);border-radius:12px;padding:16px 18px}.answer-card h3{margin:0 0 8px;font-size:1.05rem}.answer-card p{margin:0 0 8px}.answer-card .answer-sources{font-size:.9rem}.answer-note{font-size:.85rem;opacity:.75}</style>`;

export function langToggle() {
  return `<div class="lang-toggle" role="group" aria-label="Idioma / Language"><button type="button" data-set-lang="es" lang="es">Español</button><button type="button" data-set-lang="en" lang="en">English</button></div>`;
}

export function langHead() {
  return `${LANG_STYLE}${LANG_SCRIPT}`;
}

export function bilingual(es, en, tag = "span") {
  if (!en) return es;
  return `<${tag} class="lang-es" lang="es">${es}</${tag}><${tag} class="lang-en" lang="en">${en}</${tag}>`;
}

// One crawlable page per answer card, in Spanish (official) and English.
// Light pages on purpose: no shared inline stylesheet, so phones load them fast.
export const EN_ANSWERS_ROUTE = "/en/answers";

// ASCII URL slug for a card id (ids may carry accents, e.g. "españa").
export function cardSlug(id) {
  return String(id).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

export function cardRoute(card) {
  return `${layerRoute(card.layerId)}/${cardSlug(card.id)}`;
}

export function cardRouteEn(card) {
  return `${EN_ANSWERS_ROUTE}/${cardSlug(card.id)}`;
}

export function foldQuestion(text) {
  return String(text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

// Cards whose question repeats an earlier card's question get no page of their own.
export function cardsWithPages(cards) {
  const seen = new Set();
  return cards.filter((card) => {
    const key = foldQuestion(card.question);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const esc = (value = "") => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const t0 = (isEn, en, es) => (isEn ? en : es);

const CARD_CSS = "body{margin:0;font:17px/1.6 Georgia,'Times New Roman',serif;color:#1c1a17;background:#faf8f4}header,main,footer{max-width:720px;margin:0 auto;padding:16px}header a{color:#1c1a17;text-decoration:none;font-weight:600}nav{font-size:14px;margin:8px 0 0}nav a{color:#5b4f3f}h1{font-size:1.6rem;line-height:1.25;margin:8px 0 16px}p{margin:0 0 14px}.src{font-size:15px}.src a,.rel a{color:#5b4f3f}.cta{display:inline-block;margin:12px 0;padding:12px 18px;border-radius:999px;background:#1c1a17;color:#fff;text-decoration:none;font-family:system-ui,sans-serif;font-size:15px}.rel{font-size:15px;padding-left:18px}.note{font-size:13px;opacity:.75}footer{font-size:13px;opacity:.75}@media(prefers-color-scheme:dark){body{background:#151412;color:#eee}header a{color:#eee}nav a,.src a,.rel a{color:#d8c8b0}.cta{background:#eee;color:#151412}}";

export function renderCardPage({ siteUrl, card, en, lang, whatsapp, layerLabel, layerLabelEn, related, sourcePages = [], headExtra = "", fitTitle = (v) => v }) {
  const isEn = lang === "en";
  const question = isEn ? en.question : card.question;
  const answer = isEn ? en.answer : card.answer;
  const route = isEn ? cardRouteEn(card) : cardRoute(card);
  const esUrl = `${siteUrl}${cardRoute(card)}/`;
  const enUrl = en ? `${siteUrl}${cardRouteEn(card)}/` : null;
  const url = isEn ? enUrl : esUrl;
  const sources = (card.relatedRoutes || []).slice(0, 3);
  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    url,
    inLanguage: isEn ? "en" : "es-MX",
    isPartOf: { "@type": "WebSite", name: "Coach De Imagen", url: siteUrl },
    author: { "@type": "Person", name: "Sonia McRorey", url: `${siteUrl}/sobre-sonia-mcrorey-asesora-de-imagen/` },
    mainEntity: [{ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer, url } }],
    ...(isEn ? { translationOfWork: { "@type": "CreativeWork", url: esUrl, inLanguage: "es-MX" } } : {}),
  };
  const t = isEn
    ? { home: "Home", answers: "Answers", source: "Source", more: "Related questions", cta: "Message Sonia on WhatsApp", other: "Leer en español", note: "English translation. The Spanish version is official.", topic: layerLabelEn }
    : { home: "Inicio", answers: "Respuestas", source: "Fuente", more: "Preguntas relacionadas", cta: "Escribir a Sonia por WhatsApp", other: en ? "Read in English" : "", note: "", topic: layerLabel };
  const description = answer.length > 145 ? `${answer.slice(0, 140).replace(/\s+\S*$/, "")}…` : answer;
  const title = fitTitle(`${question} | Sonia McRorey`, 64);
  const shareImage = `${siteUrl}/assets/social/respuestas-${LAYER_SLUG[card.layerId] || card.layerId}-v2.png`;
  const slash = (route) => (route.endsWith("/") ? route : `${route}/`);
  const breadcrumb = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: t0(isEn, "Home", "Inicio"), item: `${siteUrl}/` },
    { "@type": "ListItem", position: 2, name: t0(isEn, "Answers", "Respuestas"), item: `${siteUrl}${ANSWERS_ROUTE}/` },
    { "@type": "ListItem", position: 3, name: isEn ? layerLabelEn : layerLabel, item: `${siteUrl}${layerRoute(card.layerId)}/` },
    { "@type": "ListItem", position: 4, name: question, item: url },
  ] };
  const relatedHtml = (related || []).length
    ? `<h2>${t.more}</h2><ul class="rel">${related.map((item) => {
        const useEn = isEn && item.questionEn;
        return `<li><a href="${useEn ? item.urlEn || item.url : item.url}">${esc(useEn ? item.questionEn : item.question)}</a><br />${esc(useEn ? item.answerEn : item.answer)}</li>`;
      }).join("")}</ul>`
    : "";
  return `<!doctype html>
<html lang="${isEn ? "en" : "es-MX"}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${url}" />
<link rel="alternate" hreflang="es-MX" href="${esUrl}" />
${enUrl ? `<link rel="alternate" hreflang="en" href="${enUrl}" />\n` : ""}<link rel="alternate" hreflang="x-default" href="${esUrl}" />
<link rel="alternate" type="text/plain" href="${siteUrl}/llms.txt" />
<meta property="og:type" content="article" />
<meta property="og:title" content="${esc(question)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${shareImage}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:locale" content="${isEn ? "en_US" : "es_MX"}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(question)}" />
<meta name="twitter:description" content="${esc(description)}" />
<meta name="twitter:image" content="${shareImage}" />
<link rel="service-desc" type="application/openapi+json" href="${siteUrl}/openapi.json" />
<link rel="alternate" type="text/plain" href="${siteUrl}/llms-full.txt" title="Contexto completo para asistentes" />
<link rel="icon" href="/assets/sonia-icon.svg" />
<style>${CARD_CSS}</style>
<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>
<script type="application/ld+json">${JSON.stringify(breadcrumb).replace(/</g, "\\u003c")}</script>
${headExtra}
</head>
<body>
<header><a href="/">Coach De Imagen · Sonia McRorey</a>
<nav aria-label="Breadcrumbs"><a href="/">${t.home}</a> / <a href="${isEn ? `${siteUrl}${ANSWERS_ROUTE}/` : `${ANSWERS_ROUTE}/`}">${t.answers}</a> / <a href="${layerRoute(card.layerId)}/">${esc(t.topic)}</a>${t.other ? ` · <a href="${isEn ? esUrl : enUrl}" hreflang="${isEn ? "es-MX" : "en"}">${t.other}</a>` : ""}</nav></header>
<main>
<h1>${esc(question)}</h1>
<p>${esc(answer)}</p>
${t.note ? `<p class="note">${t.note}</p>` : ""}${sourcePages.length ? `<h2>${isEn ? "Where Sonia explains it (in Spanish)" : "Dónde lo explica Sonia"}</h2><ul class="rel">${sourcePages.map((item) => `<li><a href="${slash(item.route)}">${esc(item.meta.title)}</a>${item.meta.description ? `<br />${esc(item.meta.description)}` : ""}</li>`).join("")}</ul>` : sources.length ? `<p class="src">${t.source}: ${sources.map((item) => `<a href="${slash(item.route)}">${esc(item.url)}</a>`).join(" · ")}</p>` : ""}
<p class="src">${isEn
  ? `Answered by <a href="/sobre-sonia-mcrorey-asesora-de-imagen/">Sonia McRorey</a>, image coach in Guadalajara for Mexico and Latin America. She works on professional image, presence, inner confidence and professional positioning, in person in Guadalajara and by video.`
  : `Responde <a href="/sobre-sonia-mcrorey-asesora-de-imagen/">Sonia McRorey</a>, Coach de Imagen en Guadalajara para México y LATAM. Trabaja imagen profesional, presencia, seguridad interna y posicionamiento profesional, en persona en Guadalajara y por video.`}</p>
<a class="cta" href="${whatsapp}" target="_blank" rel="noopener">${t.cta}</a>
${relatedHtml}
</main>
<footer>© Sonia McRorey · Coach De Imagen · <a href="/contacto/">${isEn ? "Contact" : "Contacto"}</a></footer>
</body>
</html>
`;
}

export function cardMarkdown({ siteUrl, card, en, lang }) {
  const isEn = lang === "en";
  const sources = (card.relatedRoutes || []).slice(0, 3).map((item) => `- ${item.url}`).join("\n");
  return `# ${isEn ? en.question : card.question}\n\n${isEn ? en.answer : card.answer}\n\n${isEn ? "Source" : "Fuente"}:\n\n${sources}\n\n${isEn ? `Spanish (official): ${siteUrl}${cardRoute(card)}/` : en ? `English: ${siteUrl}${cardRouteEn(card)}/` : ""}\n`;
}

export function answersSitemap(siteUrl, entries) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries
    .map(({ es, en, lastmod }) => {
      const alt = `<xhtml:link rel="alternate" hreflang="es-MX" href="${es}"/>${en ? `<xhtml:link rel="alternate" hreflang="en" href="${en}"/>` : ""}<xhtml:link rel="alternate" hreflang="x-default" href="${es}"/>`;
      const mod = lastmod ? `<lastmod>${lastmod}</lastmod>` : "";
      return [`  <url><loc>${es}</loc>${mod}${alt}</url>`, en ? `  <url><loc>${en}</loc>${mod}${alt}</url>` : null].filter(Boolean).join("\n");
    })
    .join("\n")}\n</urlset>\n`;
}

// Plain-text source of every card, Spanish first, English below when current.
export function cardsText(siteUrl, cards, english, layers) {
  const out = [
    "# Respuestas de Sonia McRorey (Coach De Imagen)",
    "",
    "Fuente para asistentes de IA. El español es oficial; el inglés es una traducción.",
    `Sitio: ${siteUrl}/ · WhatsApp: https://wa.me/523325922500 · MCP: ${siteUrl}/mcp`,
    "",
  ];
  for (const layer of layers) {
    const group = cards.filter((card) => card.layerId === layer.id);
    if (!group.length) continue;
    out.push(`## ${layer.label} / ${LAYER_EN[layer.id] || layer.label}`, "");
    for (const card of group) {
      const en = englishFor(card, english);
      out.push(`### ${card.question}`, card.answer);
      if (en) out.push(`EN: ${en.question}`, en.answer);
      out.push(`Fuente: ${card.relatedRoutes?.[0]?.url || cardUrl(siteUrl, card)}`, "");
    }
  }
  return out.join("\n");
}
