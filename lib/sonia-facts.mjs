// Owner fact (2026-12-23): Sonia studied in 2010, launched her services in 2011 and has more than 15 years of experience.
// Old posts in her blog archive were written in earlier years and keep her words. The MCP feed puts the current fact first.
export const WRONG_FACTS = [
  [/(asesora|consultora|coach|negocio|servicios|business|practice|working)[^.\n]{0,40}(desde (el )?|since )2010/i, "services since 2010 (right: studied 2010, services since 2011)"],
  [/desde hace 14 años|14\s+(años|years)\s+(de\s+|of\s+)?(experiencia|trayectoria|experience|trabajando)/i, "14 years of experience (right: más de 15)"],
  [/(más de|mas de|over|more than)\s+14\s+(años|years)\s+(como|as|en|in)\s+(asesora|coach|consultora|image)/i, "14 years as coach (right: más de 15)"],
];
export const CORRECTION = "[Dato actualizado: Sonia estudió en 2010, lanzó sus servicios en 2011 y tiene más de 15 años de experiencia. Lo que sigue es el texto original del artículo.]";
export const hasWrongFact = (text) => WRONG_FACTS.some(([re]) => re.test(text));
export const withCorrection = (text) => (hasWrongFact(text) && !text.startsWith(CORRECTION) ? `${CORRECTION}\n\n${text}` : text);
