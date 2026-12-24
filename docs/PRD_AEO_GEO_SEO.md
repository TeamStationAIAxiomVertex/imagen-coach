# PRD: Sonia is the answer for image coaching in Guadalajara, México and LATAM

Version 2026-12-24. Owner: Lonnie, for Sonia McRorey. Lonnie approved the targets on 2026-12-24. They are goals, not promises.

## 0. Facts that never change without Sonia's word
- Sonia McRorey, Coach de Imagen, Guadalajara. She studied in 2010 and launched her services in 2011. 15 years of experience.
- No prices. First step: free 30 minute online diagnosis. Booking by WhatsApp +52 33 2592 2500.
- Monday to Friday 9:00 to 18:00 by appointment; Saturdays by arrangement.
- In person in Guadalajara and Zapopan. Video for México and LATAM. Travel for company talks.
- No client stories, client quotes or voice percentages. Model training not allowed (ai-train=no).

## 1. Goal
When a Spanish speaking person searches Google, or asks an AI assistant, about image coaching or professional presence, coachdeimagen.com is on page one and AI answers cite it with correct facts. The person asks for the diagnosis by WhatsApp.

## 2. Who asks, and what they ask
| Buyer | Real question | Service | Prompts |
|---|---|---|---|
| Professional or executive woman in Guadalajara or Zapopan | "coach de imagen para ejecutivas" | Coaching de Imagen Estratégica | 4, 9, 17 |
| Person rebuilding style and wardrobe | "asesoría de imagen personal", "color y guardarropa" | Asesoría de Imagen Integral | 2, 7, 16 |
| Person stepping into visibility or a new stage | "seguridad y presencia al hablar en público" | Coaching de Seguridad y Posicionamiento Profesional | 6, 17, 19 |
| Company or HR | "taller de imagen para empresas" | Imagen Empresarial y Talleres | 15 |
| Person choosing a coach, anywhere in LATAM | "¿cómo elegir un coach de imagen?" | All, then diagnosis | 1, 11, 18, 20 |

Men clients (prompt 8): no approved service text yet. Do not write it until Sonia answers question 3 in `docs/sonia-review/preguntas-para-sonia-2026-12-22.md`.

## 3. Baseline, with sources
| Measure | Value | Source and date |
|---|---|---|
| Live checks | 10 pass, 0 fail, 3 not measurable by script | `scripts/prd-live-check.mjs`, 2026-12-24 |
| Google, 12/11 to 12/20 | 5 clicks, 305 impressions, average position 13.1 | Search Console, URL prefix property |
| "coach imagen" / "asesor de imagen" / "asesoria de imagen" | positions 5.5 / 8.2 / 10.0 | same |
| "coaching de imagen" / "consultoria en imagen" | positions 15.1 / 70.6 | same |
| Indexing | 1,463 indexed, 165 not indexed | same |
| ChatGPT, 20 fixed prompts, one run | Sonia named 7, site linked 2, wrong year 0 | run of 2026-12-22 |
| Search proxy (not an AI engine) | page one on 9 of 20 prompts | `docs/prd/citation-proxy-2026-12-22.md` |
| AI bot traffic, 7 days | GPTBot 2,809, Claude-User 2,175 | Cloudflare, 2026-12-22 |
| Claude, Gemini, Perplexity citations | UNVERIFIED | never run |
| Google Business Profile | UNVERIFIED | needs Sonia's sign in |
| MCP server score | 82 of 100, self reported by another thread | 2026-12-24, not rerun here |

Eight answer pages (PR 33) went live after the ChatGPT run. Their effect is UNVERIFIED until the rerun on 2026-12-28.

## 4. Outcomes and tests
| ID | Outcome | Target (90 days) | Test with evidence |
|---|---|---|---|
| S1 | "coach imagen" | position 3 or better | Search Console, 28 day average |
| S2 | "asesor de imagen", "asesoria de imagen" | position 5 or better | same |
| S3 | "coaching de imagen" | position 10 or better | same |
| S4 | Organic clicks | 60 or more in 28 days (now about 14, scaled from 10 days) | same |
| G1 | ChatGPT names Sonia | 12 of 20 | weekly run, pasted answers |
| G2 | ChatGPT links coachdeimagen.com | 6 of 20 | same |
| G3 | Claude, Gemini, Perplexity | baseline first, then +25% | same prompts, each engine |
| G4 | Facts are right | 0 wrong facts in every run | answers read against section 0 |
| A1 | Her MCP answers buyers | `ask` 9 of 10, off topic returns nothing | live check A4, `tests/mcp-offtopic.test.mjs` |
| L1 | Local entity matches | name, city, hours, WhatsApp equal on site, listings and Google profile | listing read, field by field |
| B1 | Buyers reach WhatsApp | clicks counted per service page | `test:conversion-events`, then monthly count |

No rank or citation is promised to anyone. If a target is missed, the report says so.

## 5. Work packages
Each package loads only its skills, on Sonnet 5.6, or Haiku 5.5 for simple coding. The list is `docs/prd/skills.json`.
Each follows the loop in section 6. Skill names were checked in the cloud skill list. On the Mac they are UNVERIFIED.

### WP1 Guadalajara and Zapopan local entity
Google Business Profile, listings, LocalBusiness data, one service area truth. No city pages with thin copy.
Skills: `anthropic-skills:arnes-nuclear-sonia`, `seo-aeo-geo-ultimate:seo-local`, `seo-aeo-geo-ultimate:seo-geo`
Test: field by field listing table with 0 mismatches against section 0.

### WP2 Answer pages by service and buyer question
One approved answer per missed prompt (5, 6, 7, 8, 10, 14, 16, 17, 19), mapped to one of the 4 services. Sonia's words only.
Skills: `anthropic-skills:arnes-nuclear-sonia`, `seo-aeo-geo-ultimate:seo-aeo`, `seo-aeo-geo-ultimate:seo-content`, `searchfit-seo:on-page-seo`
Test: `audit:sonia-controls` and `npm run verify` pass; each new page cites its approved source.

### WP3 Weekly citation and rank run
Same 20 prompts in ChatGPT, Claude, Gemini, Perplexity, plus Search Console queries. Runs on the Mac.
Skills: `anthropic-skills:arnes-nuclear-sonia`, `seo-aeo-geo-ultimate:ai-visibility-monitor`
Test: one dated table per run with engine, prompt, named, linked, wrong facts.

### WP4 Technical SEO, links and schema
The 165 not indexed URLs, links from answer pages to service pages, service and FAQ schema.
Skills: `anthropic-skills:arnes-nuclear-sonia`, `seo-aeo-geo-ultimate:seo-technical`, `searchfit-seo:internal-linking`, `seo-aeo-geo-ultimate:seo-schema`
Test: each not indexed URL has a named reason; live checks S1 to S3 still pass.

### WP5 MCP server and AI app listings
Answer quality, discovery files, Claude and ChatGPT listings. Tool text never names another tool.
Skills: `anthropic-skills:arnes-nuclear-sonia`, `aeotester:audit`, `engineering:testing-strategy`
Test: live checks A3 and A4, smoke test, MCP ask and off topic tests.

### WP6 Speed and booking path
Mobile speed on home and the 4 service pages. WhatsApp click counting.
Skills: `anthropic-skills:arnes-nuclear-sonia`, `web-vitals-auditor:lighthouse-audit`
Test: Lighthouse JSON with LCP 2.5 s or less, CLS 0.1 or less, performance 90 or more.

## 6. Recursive agentic harness, one loop per package
1. Read `harness/sonia-objective.md` and `.claude/harness/LESSONS.md`. Load the package's skills.
2. Write the failing check first. See it fail.
3. Make the smallest change. See it pass.
4. Run `npm run verify` (it includes the past error checks) and RAH.
5. Attack the work: wrong year, price leak, client story, navigation text, promise of rank.
6. On failure, fix and rerun, at most 5 rounds, then name the block.
7. After Lonnie's YES and merge, run the live check. The next run starts with the worst failing ID.

Gates: no push, merge, send, submission or Cloudflare change without Lonnie's YES for that action.

## 7. Open items and risks
- `harness/sonia-objective.md`, `harness/skills-index.json` and lesson S03 still say she studied in 2011. They are harness files, so changing them needs Lonnie's YES.
- Sonia approved the 24 presence statements by email on 2026-12-24.
- Her 7 review questions are unanswered; WP2 depth depends on them.
- One ChatGPT run is weak proof. Answers vary. Compare averages of 2 or more runs.
- Search Console shows the URL prefix property only.

## 8. Needs from Lonnie
1. YES to fix the three harness files that say 2011.
2. Sonia's sign in for the Google Business Profile, when WP1 starts.
