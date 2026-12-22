# PRD: Sonia is the top answer and a first page result

Version 2026-12-22. Owner: Lonnie, for Sonia McRorey. Status: DRAFT, waits for Lonnie's YES. Nothing here is pushed or live.
Facts that never change: started 2011, más de 15 años, no prices, WhatsApp +52 33 2592 2500. See `harness/sonia-objective.md`.

## 1. Goal
When a person in México or LATAM searches Google, or asks ChatGPT, Claude, Gemini or Perplexity, for a coach de imagen, asesoría de imagen or imagen ejecutiva, coachdeimagen.com is on page one and AI answers cite it with correct facts. The person books the free 30 minute diagnosis by WhatsApp.

## 2. Baseline (measured 2026-12-22)
Source: `node scripts/prd-live-check.mjs`, raw file `docs/prd/baseline-2026-12-22.json`.

| Item | Result | Evidence |
|---|---|---|
| AI bots allowed, ai-train=no | PASS | robots.txt, 8 bots |
| llms.txt, no invented prices | PASS | 200, mentions /mcp |
| MCP 3.0.0 | PASS | 16 tools, 73 ms, no description names another tool |
| Pages healthy | PASS | 130 of 130 return 200; title, description, one h1, canonical, lang es all clean; 0 duplicate titles; JSON-LD parses |
| `ask` answers on topic | FAIL 7 of 10 | weak: services, location, presence questions |
| Google rank | UNVERIFIED | No Search Console access. A US only web search for 3 head queries did not show coachdeimagen.com in the top 9 (weak proof, wrong country) |
| AI citation share | UNVERIFIED | Never measured |
| Industry scorecard | Sonia 8 of 9, #1 of 11 | project memory, weekly run 2026-12-21 |

## 3. Outcomes, targets and tests
Targets for rank and citations are proposals. Lonnie approves or edits them. Dates count from the day the work goes live.

| ID | Outcome | Target | Test with evidence | Window |
|---|---|---|---|---|
| A1 | AI bots can read, none can train | 8 of 8 bots Allow, ai-train=no | `prd-live-check` A1 | now, hold |
| A2 | llms.txt hub and spokes cover all routes | 100% of routes | `npm run verify` step "llms hub and spokes" | now, hold |
| A3 | MCP passes directory rules | 16 or more tools, 0 tool names inside descriptions, under 1.5 s | check A3a, A3b, A3c | now, hold |
| A4 | `ask` gives real answers | 9 of 10 buyer questions on topic, no nav text, no raw JSON-LD | check A4 (fix first, WP1) | 14 days |
| A5 | Answer cards cover buyer questions | 1,247 cards now; add cards for men clients, session logistics, personal shopping only from Sonia's own words | card count and `audit:sonia-controls` PASS | 30 days |
| G1 | AI citation share | 20 fixed Spanish prompts, 4 engines. Cited at least once: 30% at day 90, 50% at day 180 | weekly run, sheet of prompt, engine, date, cited yes or no, URL. Evidence: pasted answer text | 90 and 180 days |
| G2 | AI facts are right | 0 wrong facts (2010, 14 years, any price) in 20 answers | same run, each answer read against `harness/sonia-objective.md` | 90 days |
| G3 | Entity is consistent | Name, city, hours, WhatsApp equal on site, MCP registry, Claude and Gemini listings, Google Business Profile | `audit:sonia-controls` plus one manual listing read | 30 days |
| S1 | Pages clean | 130 of 130 pass title, description, h1, canonical, lang | check S1 to S3 | now, hold |
| S2 | Indexed | 100% of sitemap URLs indexed in Search Console (106 on 2026-12-14) | GSC coverage export. Needs access | 30 days |
| S3 | First page rank | Top 10 in México for "coach de imagen Guadalajara", "asesoría de imagen Guadalajara", "imagen ejecutiva", "coach de imagen México", "asesoría de imagen personal", "coaching de presencia profesional". Target: 3 of 6 at day 90, 5 of 6 at day 180 | GSC average position per query, 28 day window. Needs access | 90 and 180 days |
| S4 | Speed | Mobile Lighthouse: LCP 2.5 s or less, CLS 0.1 or less, performance 90 or more on home and 4 service pages | `web-vitals-auditor:lighthouse-audit` JSON | 14 days |
| S5 | Local pack | Google Business Profile claimed, category Image consultant, NAP equals site | Sonia's login, screenshot-free read by Lonnie | 30 days |
| S6 | Click to booking | WhatsApp clicks tracked per page | `test:conversion-events` PASS, then GSC to clicks report | 30 days |

Not measurable here: S2, S3, S5 need Lonnie's Search Console grant and Sonia's profile login. G1 needs a person or a paid API run. These stay UNVERIFIED until then.

## 4. Work packages (each lands on a branch, one PR, Lonnie's YES to merge)
1. **WP1 Fix `ask`** (A4). Strip nav and JSON-LD from snippets, route services, location and presence questions to cards. Test first in `scripts/smoke-functions.mjs`.
2. **WP2 Measurement.** Keep `scripts/prd-live-check.mjs`. Add the 20 prompt list `docs/prd/prompts-20.md` and the weekly sheet. Weekly run on the Mac, never the cloud.
3. **WP3 Search Console.** Lonnie grants access once. Then pull S2 and S3 baselines. Without it, rank claims stay UNVERIFIED.
4. **WP4 Speed** (S4). Lighthouse, fix images and fonts found, rerun.
5. **WP5 Cards and content** (A5, S3). New pages only for queries where a card exists and Sonia approved the facts. No prices, no client stories.
6. **WP6 Listings and local** (G3, S5). Same facts everywhere. Sonia's login needed for Google profile.
7. **WP7 Spanish note for Sonia.** One plain chat summary per live change.

## 5. Skills used and why
| Skill | Use |
|---|---|
| `prd-dev-harness` | Contract: each requirement has a check, plan locks, verify proves. Contract in `docs/prd/contract.json` |
| `seo-aeo-geo-ultimate:seo`, `seo-aeo`, `seo-geo`, `seo-technical`, `seo-schema`, `seo-local`, `ai-visibility-monitor` | Audit, plan, schema, local, citation tracking |
| `aeotester:audit` and `aeotester:fix` | AI SEO checklist, run before and after each WP |
| `searchfit-seo:ai-visibility`, `on-page-seo`, `technical-seo`, `internal-linking`, `schema-markup` | On page and links |
| `web-vitals-auditor:full-audit` | S4 |
| `arnes-nuclear-sonia` | Sonia voice and facts, every message about her |
| `engineering:testing-strategy`, `zizi-skills:tdd-skill`, `zizi-skills:security-and-hardening` | Software engineering of the site and MCP: test first, then change |
| `full-harness` and RAH | Repo lock and done gate |

## 6. Recursive agentic harness (one loop per work package)
1. Read `harness/sonia-objective.md` and `.claude/harness/LESSONS.md`. Load skills: `python3 -B harness/enforce_harness.py --load-skills "<WP goal>"`.
2. Write the failing test first. Run it. It must fail.
3. Change the smallest thing. Run the test. It must pass.
4. Run `npm run verify`, then `python3 -B .claude/harness/rah.py`. Read the ledger.
5. Attack the work: wrong fact, price leak, nav text in answers, date from the clock, fetch in a build. Recheck by running.
6. Any fail: fix and rerun, up to 5 rounds. Then stop and name the block.
7. Run `node scripts/prd-live-check.mjs` against the live site after Lonnie's merge. Log result in the weekly sheet.
8. Next weekly run restarts at step 1 with the worst failing ID.

Gates: no push, merge, deploy, send or Cloudflare change without Lonnie's YES for that action. Builds never read the clock or network.

## 7. Risks
- Rank and citation targets are estimates, not promises. Not one is guaranteed to anyone. Do not tell Sonia a date as a promise.
- A US only search is poor proof for México rank. Use Search Console.
- The site rate limits MCP calls (about 16 then 429). The check paces at 4.6 s.
- Sonia has not approved the 24 statements. Lonnie approved for her.

## 8. Approvals needed from Lonnie
1. YES to these targets (or edit them).
2. YES to a branch and draft PR for WP1.
3. Search Console access, once.
