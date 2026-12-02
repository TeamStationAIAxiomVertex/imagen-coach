# Sonia OKF Google Docs MCP

Date: 2026-10-12.

This is the governed context retrieval layer for Sonia McRorey's Coach De Imagen site. It connects the public static authority site, the reviewed Sonia-only Drive inventory, and the OKF ontology layer without storing Google credentials or raw private document text in the repository.

## What OKF means here

OKF means Ontology Knowledge Framework. For Sonia, it is the retrieval map that tells an agent which source layer to use first, what can be public, what must stay private, and which machine-readable file answers each kind of question.

## Access result

Read-only Google Drive metadata access was tested on 2026-10-12 with the query `Sonia McRorey Coach Imagen`. The connector returned Sonia brand, service, Cloudflare corpus, presentation, PDF, document and Word-file metadata. Raw document text was not copied into this repo receipt.

## MCP server

Local stdio server:

```bash
node mcp/sonia-okf-google-docs-server.mjs
```

Static discovery card after build:

```text
https://coachdeimagen.com/.well-known/mcp/okf-google-docs-server-card.json
```

Primary public resource after build:

```text
https://coachdeimagen.com/agent/okf-google-docs-context.json
```

The server exposes resources only. It does not expose write tools, Google OAuth credentials, Drive raw content, email, contact submission, Commerce, or secret handling.

## Retrieval order

1. `/agent/okf-google-docs-context.json`
2. `/agent/pillar-ontology.json`
3. `/agent/sonia-source-corpus.json`
4. `/agent/sonia-verbatim-route-evidence.json`
5. `/agent/aeo-authority-map.json`
6. `/aeo/cards/index.md`
7. `/llms-full.txt`

## Guardrails

- Use Sonia-only sources for Sonia answers.
- Prefer approved route evidence and teaching maps before raw Drive reads.
- Do not expose Drive filenames, raw private text, payment data, bank details, old prices, logistics or credentials in public copy.
- If exact approved source text is missing, record a source gap instead of inventing Sonia language.
- Contact remains WhatsApp-only unless the user explicitly changes site strategy.
- Ranking, indexing, lead growth and AI citation claims require external evidence.

## Validation

Run:

```bash
npm run build
npm run validate
node scripts/test-sonia-okf-mcp.mjs
```
