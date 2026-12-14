import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";

// Answer-card source files for AI assistants and the MCP search index. No HTML pages.
// Spanish cards are the approved source. English comes from a stored
// translation file and is used only while its source hash still matches.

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

// Each card points to the first page where Sonia explains it.
export function cardUrl(siteUrl, card) {
  const route = card.relatedRoutes?.[0]?.route;
  return route ? `${siteUrl}${route === "/" ? "/" : route}` : `${siteUrl}/api/knowledge/cards/respuestas.txt`;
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
      out.push(`Fuente: ${cardUrl(siteUrl, card)}`, "");
    }
  }
  return out.join("\n");
}
