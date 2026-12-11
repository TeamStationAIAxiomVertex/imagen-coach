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
