# Add Sonia's server to ChatGPT or Gemini

Server URL: `https://coachdeimagen.com/mcp` (after the answer-cards release).
Until then: `https://mcp.coachdeimagen.com/mcp`.

Most people will not do this. They reach Sonia through normal search inside the assistant:
Gemini uses Google Search and ChatGPT search uses Bing. The answer cards are source files for AI only
(no pages): `api/knowledge/cards/*.json` and `api/knowledge/cards/respuestas.txt`, Spanish with English.

## ChatGPT (custom connector, developer mode)

1. Open ChatGPT on the web. Go to Settings, then Apps (or Apps & Connectors), then Advanced settings.
2. Turn on Developer mode. On Business and Enterprise plans an admin must allow it.
3. Choose Create app or Create connector. Name: Coach de Imagen Sonia McRorey. URL: the server URL above. Authentication: none.
4. Scan the tools, then create. In a new chat, pick the app from the tools menu and ask a question.

Source: https://help.openai.com/en/articles/12584461 (menu names change; check the page).

## Gemini (custom connected app)

1. Open gemini.google.com on the web. Go to Settings, then Connected Apps (Apps).
2. Add a custom app and paste the server URL. It must be a public HTTPS URL ending in `/mcp`.
3. Once added on the web, it also works in the Gemini phone app.
4. Google notes: custom apps need Keep Activity on, and the feature is listed as English-only for now.

Source: https://support.google.com/gemini/answer/17209137 and https://developers.google.com/connected-apps/mcp/dev-mode/usage

## Claude

Settings, then Connectors, then Add custom connector, and paste the server URL.
