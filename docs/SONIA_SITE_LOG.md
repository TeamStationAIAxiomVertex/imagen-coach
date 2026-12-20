# Sonia site log: plan, skills and daily record

Repo: `imagen-coach` (coachdeimagen.com). Owner: Lonnie, for Sonia McRorey.
Objective source: `harness/sonia-objective.md`. Skill map: `harness/skills-index.json`.

## How the site was built (source trail)

1. Source preservation: Weblium crawl in `archive/imagencoach/` (manifest, raw HTML, text, images).
2. Content normalization: `content/clean/` (see `docs/SKILLS.md` for the phase list).
3. Semantic authority: `docs/MASTER_SEMANTIC_AUTHORITY_ARCHITECTURE.md`, `ontology/`, `docs/wiki.llm`.
4. Sonia knowledge layer: `content/sonia-knowledge/` (quote banks, teaching route map). Public quotes must trace to a source snippet.
5. Build and deploy: `docs/DEPLOYMENT_PIPELINE.md`. Cloudflare Pages. `npm run verify` is the done gate.

## Skills to load on this repo

| Skill | When | Source |
| --- | --- | --- |
| full-harness | Before any change | `.claude/skills/full-harness/SKILL.md` |
| site_content | Pages, cards, copy, ontology | `harness/skills-index.json` |
| mcp_server | Sonia's MCP server at /mcp | `harness/skills-index.json` |

## Built, fixed, planned (as of 2026-12-20)

- Built: RAH installed on main (PRs 27 and 28). Root check, receipt and self-test PASS on 2026-12-20 (`.claude/harness/rah.py`).
- Blocked: done gate FAIL on "skills used". No lock record exists because this session did not start inside this folder, so hooks did not record skill loads.
- Planned: PRD section for RAH enforcement (`docs/LLMS_HUB_AND_SPOKE_PRD.md`), then the SEO, GEO and AEO audit of duplicate-looking country pages.

## Objectives

From `harness/sonia-objective.md`: search ranking for coach de imagen in Guadalajara and México, AI citation with ai-train=no, MCP server 3.0.0 passing directory rules, matching listings, and Spanish summaries for Sonia.

## Log

- 2026-12-20: RAH gates run. Plan written in `.harness-plans/`. Skills-used gate still FAIL (no lock record). Draft PR not opened: push waits on Lonnie's YES.
