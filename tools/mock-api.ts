import type { CreateBlockRequest } from "../src/api/types";

const port = Number(Bun.env.MOCK_API_PORT ?? 19532);
const token = "dev-token";
const submissions: Array<CreateBlockRequest & { id: string }> = [];
const captures: Array<Record<string, unknown>> = [];
const notes: Array<{ block_id: string; note: string }> = [];

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("MOCK_API_PORT must be a port from 1 to 65535");
}

const heaps = [
  { id: "heap-personal", title: "Personal", icon: null, color: "#635bff" },
  { id: "heap-research", title: "Research", icon: null, color: "#0f9f6e" },
];

const blocks = [
  { id: "tag-reading", title: "Reading", icon: null, color: "#635bff", tag_connection_count: 24 },
  { id: "tag-local-first", title: "Local first", icon: null, color: "#0f9f6e", tag_connection_count: 13 },
  { id: "block-research", title: "Research notes", icon: null, color: "#e08b25", tag_connection_count: 4 },
  { id: "block-inspiration", title: "Inspiration", icon: null, color: "#cf4b83", tag_connection_count: 0 },
];

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(value: unknown, status = 200): Response {
  return Response.json(value, {
    status,
    headers: corsHeaders,
  });
}

function validCreateRequest(value: unknown): value is CreateBlockRequest {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const request = value as Record<string, unknown>;
  if (request.format !== "tiptap-json") return false;
  if (typeof request.title !== "string" || typeof request.content !== "string") return false;
  if (typeof request.workspace_id !== "string" || !Array.isArray(request.relations)) return false;

  try {
    const document = JSON.parse(request.content) as { type?: unknown; content?: unknown };
    return document.type === "doc" && Array.isArray(document.content);
  } catch {
    return false;
  }
}

function demoPage(): Response {
  return new Response(
    `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Web Clipper demo page</title></head>
  <body style="font: 16px system-ui; max-width: 720px; margin: 64px auto; line-height: 1.6">
    <h1>Web Clipper demo page</h1>
    <p>Open the extension on this page to test title and URL capture.</p>
  </body>
</html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

Bun.serve({
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (url.pathname === "/demo") return demoPage();

    if (url.pathname === "/__mock/state" && request.method === "GET") {
      return json({ submissions, captures, notes });
    }
    if (url.pathname === "/__mock/reset" && request.method === "POST") {
      submissions.length = 0;
      captures.length = 0;
      notes.length = 0;
      return json({ success: true });
    }

    if (request.headers.get("Authorization") !== `Bearer ${token}`) {
      return json({ error: "Unauthorized" }, 401);
    }

    if (url.pathname === "/api/info" && request.method === "GET") {
      return json({ version: "mock", api_contract_version: 2, capabilities: { browser_captures: true } });
    }
    if (url.pathname === "/api/heaps" && request.method === "GET") return json(heaps);
    if (url.pathname === "/api/search" && request.method === "GET") {
      if (!url.searchParams.get("heap")) return json({ error: "Missing heap" }, 400);
      const query = (url.searchParams.get("q") ?? "").trim().toLocaleLowerCase();
      const results = blocks
        .filter((block) => block.title.toLocaleLowerCase().includes(query))
        .sort((left, right) => right.tag_connection_count - left.tag_connection_count);
      return json({ results, total: results.length, limit: 50, offset: 0 });
    }
    if (url.pathname === "/api/blocks" && request.method === "POST") {
      const body: unknown = await request.json().catch(() => null);
      if (!validCreateRequest(body)) return json({ error: "Invalid create request" }, 400);
      // Like Heaper Desktop, the same page in the same heap reuses its bookmark.
      const page = (value: unknown) => typeof value === "string" ? value.replace(/#(?![/!]).*$/, "") : undefined;
      const existing = page(body.source_url) && submissions.find((entry) =>
        entry.workspace_id === body.workspace_id && page(entry.source_url) === page(body.source_url));
      if (existing) return json({ success: true, id: existing.id, block_id: existing.id, existing: true });
      const id = `mock-block-${submissions.length + 1}`;
      submissions.push({ ...body, id });
      return json({ success: true, id, block_id: id }, 201);
    }
    const documentMatch = /^\/api\/blocks\/([^/]+)\/document$/.exec(url.pathname);
    if (documentMatch && request.method === "PATCH") {
      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || body.mode !== "append" || typeof body.content !== "string") return json({ error: "Invalid document edit" }, 400);
      notes.push({ block_id: decodeURIComponent(documentMatch[1]), note: body.content });
      return json({ success: true, block_id: decodeURIComponent(documentMatch[1]) });
    }
    const captureMatch = /^\/api\/blocks\/([^/]+)\/browser-captures$/.exec(url.pathname);
    if (captureMatch && request.method === "POST") {
      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body.command_id !== "string" || typeof body.url !== "string") {
        return json({ error: "Invalid capture" }, 400);
      }
      captures.push({
        block_id: decodeURIComponent(captureMatch[1]),
        command_id: body.command_id,
        url: body.url,
        html_bytes: typeof body.html === "string" ? body.html.length : 0,
        screenshot_scope: body.screenshot_scope,
        screenshot_info: body.screenshot_info,
      });
      return json({ success: true, queued: true, command_id: body.command_id }, 202);
    }
    return json({ error: "Not found" }, 404);
  },
});

console.log(`Mock Local API ready at http://127.0.0.1:${port}`);
console.log(`Demo page: http://127.0.0.1:${port}/demo`);
console.log("Demo token: dev-token");
