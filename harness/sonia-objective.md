# Objective: coachdeimagen.com (Sonia McRorey)

Owner of this work: Lonnie, for Sonia McRorey. Version 2026-12-18.

## Goal
Sonia McRorey is a Coach de Imagen in Guadalajara for México and LATAM. Her site and her MCP server are the official, cited source on her work. A person who searches, or asks an AI assistant, finds her, trusts the facts, and books a free 30 minute diagnosis by WhatsApp.

## Outcomes
1. **Search ranking.** Her pages rank for coach de imagen, asesoría de imagen and imagen ejecutiva in Guadalajara and México. Every page has one clear topic, a Spanish title and description, and links to its service page.
2. **AI visibility.** AI assistants cite coachdeimagen.com. llms.txt, the answer cards and the ontology stay current. Search and cited answers are allowed. Model training is not (ai-train=no).
3. **MCP server 3.0.0.** The server at coachdeimagen.com/mcp passes the directory rules: tool descriptions never name other tools or tell the model what to do. Diagnosis requests need the person's confirmation first.
4. **Listings.** Her listings carry the same facts as the site: name, city, services, hours, WhatsApp.
5. **Spanish for Sonia.** Each change Sonia should know about gets a short summary in plain Spanish.

## Facts that never change without Sonia's word
- She studied in 2010 and launched her services in 2011. The business never started in 2010.
- Más de 15 años de experiencia.
- She publishes no prices. Prices come after a diagnosis.
- First step: a free 30 minute online diagnosis.
- Booking is by WhatsApp: +52 33 2592 2500.
- Hours: by appointment, Monday to Friday, 9:00 a.m. to 6:00 p.m.; Saturdays by arrangement.
- No client stories, client quotes or voice percentages.
- Drive files 06 and 11 were never received. Never fill them by guessing.

## Rules
- Nothing goes live without Lonnie's YES. A merge to main publishes the site through Cloudflare Pages.
- No push, deploy, send, or Cloudflare change without Lonnie's YES for that exact action.
- This repo is kept apart from every other project. No outside lessons, data, names or tools.
- `npm run verify` must pass before any change is called done.

## Acceptance
- `npm run verify` passes.
- `python3 -B -m unittest discover -s tests -p "test_*.py"` passes.
- `node --test tests/sonia-ontology.test.mjs` passes.
- RAH (`.claude/harness/rah.py`) reports PASS, or each open item is named.
