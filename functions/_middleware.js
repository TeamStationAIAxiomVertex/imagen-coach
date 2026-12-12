const MARKDOWN_CONTENT_TYPE = "text/markdown; charset=utf-8";

function wantsMarkdown(request) {
  const accept = request.headers.get("accept") || "";
  return /\btext\/markdown\b|\btext\/x-markdown\b/i.test(accept);
}

function isPageRequest(url) {
  if (url.pathname.startsWith("/api/")) return false;
  if (url.pathname.startsWith("/assets/")) return false;
  if (url.pathname.includes(".")) return false;
  return true;
}

// A request for a .md file. Pages has no file for a missing one: the main
// site answers its HTML 404 page and raiz answers its HTML home page with 200.
// Both arrive as text/markdown through _headers, so agents get HTML as markdown.
function isMarkdownFileRequest(url) {
  return url.pathname.toLowerCase().endsWith(".md") && !url.pathname.startsWith("/assets/");
}

function looksLikeHtml(text) {
  return /^\s*(<!doctype html|<html[\s>])/i.test(text);
}

function markdownNotFound(request) {
  const text = "# No encontrado\n\nEste archivo markdown no existe. Índice para agentes: /llms.txt\n";
  return new Response(request.method === "HEAD" ? null : text, {
    status: 404,
    headers: {
      "content-type": MARKDOWN_CONTENT_TYPE,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

async function serveMarkdownFile(context) {
  const { request } = context;
  const response = await context.next(new Request(request.url, { method: "GET", headers: request.headers }));
  if (response.status === 304) return response;
  if (!response.ok) return markdownNotFound(request);
  const text = await response.text();
  if (looksLikeHtml(text)) return markdownNotFound(request);
  return new Response(request.method === "HEAD" ? null : text, {
    status: response.status,
    headers: response.headers,
  });
}

function markdownPath(pathname) {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  return cleanPath === "/" ? "/index.md" : `${cleanPath}.md`;
}

function markdownHeaders(text) {
  return {
    "content-type": MARKDOWN_CONTENT_TYPE,
    "cache-control": "public, max-age=300, stale-while-revalidate=86400",
    "x-content-type-options": "nosniff",
    "x-markdown-tokens": String(Math.max(1, Math.ceil(text.trim().split(/\s+/).filter(Boolean).length * 1.3))),
    vary: "Accept",
  };
}

function htmlToMarkdown(html) {
  const title = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "Coach De Imagen";
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n### $1\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, "\n$1\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return body.startsWith("#") ? `${body}\n` : `# ${title.replace(/<[^>]+>/g, " ").trim()}\n\n${body}\n`;
}

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);

  if (["GET", "HEAD"].includes(request.method) && isMarkdownFileRequest(url)) {
    return serveMarkdownFile(context);
  }

  if (!["GET", "HEAD"].includes(request.method) || !wantsMarkdown(request) || !isPageRequest(url)) {
    return context.next();
  }

  // Read the sibling .md file through the Pages asset binding, not a public
  // subrequest: no second trip through the zone (bot challenges, WAF) and no
  // cross-deployment reads on preview URLs.
  const markdownUrl = new URL(markdownPath(url.pathname), url.origin);
  const markdownResponse = await context.env.ASSETS.fetch(markdownUrl);

  if (markdownResponse.ok) {
    const text = await markdownResponse.text();
    if (!/<!doctype html|<html[\s>]/i.test(text)) {
      return new Response(request.method === "HEAD" ? null : text, {
        status: 200,
        headers: markdownHeaders(text),
      });
    }
  }

  const htmlResponse = await context.next();
  const html = await htmlResponse.text();
  const markdown = htmlToMarkdown(html);
  return new Response(request.method === "HEAD" ? null : markdown, {
    status: htmlResponse.status,
    headers: markdownHeaders(markdown),
  });
}
