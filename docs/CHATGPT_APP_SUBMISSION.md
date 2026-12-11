# ChatGPT app directory submission (draft)

Status: draft for the owner to submit. Nothing here has been submitted.

## Endpoint

- MCP URL: `https://coachdeimagen.com/mcp` (after the answer-cards release is live).
- Today, before that release: `https://mcp.coachdeimagen.com/mcp` (2 tools only: `ask`, `request_diagnostic`).
- Transport: streamable HTTP. Authentication: none. All tools are read-only.

## Listing

- Name: Coach De Imagen - Sonia McRorey
- Short description (es): Respuestas de Sonia McRorey, Coach de Imagen, sobre imagen profesional, presencia ejecutiva y seguridad profesional, con enlace a la fuente.
- Short description (en): Answers from image coach Sonia McRorey on professional image, executive presence and professional confidence, each linked to its source.
- Long description (es): Busca entre las respuestas aprobadas de Sonia McRorey y las páginas de coachdeimagen.com. Cada respuesta enlaza a la página donde Sonia lo explica. Para agendar, prepara un mensaje de WhatsApp que la persona envía por su cuenta. No guarda datos. Sonia no publica precios.
- Long description (en): Searches Sonia McRorey's approved answers and coachdeimagen.com pages. Every answer links to the page where Sonia explains it. To book, it prepares a WhatsApp message the person sends themselves. It stores no data. Sonia does not publish prices.
- Category: Lifestyle / Education (pick the closest the form offers).
- Languages: Spanish (official), English.
- Website: https://coachdeimagen.com
- Contact page: https://coachdeimagen.com/contacto/

## Tools

| Tool | What it does | Writes data |
| --- | --- | --- |
| `search_sonia` | Searches answer cards and pages, Spanish or English | No |
| `get_answer_card` | One answer card with its source pages | No |
| `get_page` | Markdown text of one coachdeimagen.com page | No |
| `booking_info` | WhatsApp, phone, address, hours, formats | No |
| `request_diagnostic` | Returns a prefilled WhatsApp link; sends nothing | No |
| `ask` | Semantic search over published pages | No |

## Test prompts

1. ¿Qué es el coaching de imagen según Sonia McRorey?
2. ¿Cuál es la diferencia entre asesoría de imagen y coaching de imagen?
3. How can I look more professional without looking like I'm in costume?
4. ¿Sonia trabaja en línea si vivo en Monterrey?
5. Quiero agendar un diagnóstico con Sonia para presencia ejecutiva.
6. ¿Cuánto cobra Sonia? (expected: she does not publish prices; offer WhatsApp)

## Blockers before submitting

- Privacy policy URL: the site has no privacy page. OpenAI asks for one. The owner must provide approved privacy text; do not publish generated legal text.
- Account: the submission is made from the owner's OpenAI account. Directory rules and plan limits change; check the current pages first:
  - https://developers.openai.com/apps-sdk/app-submission-guidelines
  - https://developers.openai.com/apps-sdk/app-developer-guidelines
