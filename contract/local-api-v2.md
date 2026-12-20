# Local API contract

The clipper talks only to `http://127.0.0.1:<port>/api`. Every request uses the token supplied by the user:

```http
Authorization: Bearer <token>
```

The current minimum contract version is 2. Clients ignore response fields they do not recognize.

## Check the connection

`GET /api/info`

Required response fields:

```json
{
  "version": "16.20.0",
  "api_contract_version": 2
}
```

## List heaps

`GET /api/heaps`

The response is an array. The clipper requires `id` and uses `title`, `icon`, and `color` when present.

## Search blocks

`GET /api/search?heap=<heap-id>&q=<query>&limit=50`

This is the ordinary Local API block search. `heap` limits the search to blocks in the selected heap, and `q` contains the user's search text. Any returned block can be selected.

An empty query returns popular blocks. A non-empty query searches block titles and text. Exact-title matches come first, then blocks with more incoming `tag` relations, followed by text relevance and recency. The response uses the standard block-search envelope:

```json
{
  "results": [
    {
      "id": "block-id",
      "title": "Reading",
      "icon": null,
      "color": "#635bff",
      "tag_connection_count": 24
    }
  ],
  "total": 1,
  "limit": 50,
  "offset": 0
}
```

`tag_connection_count` is ordinary relation metadata returned with each block. It counts incoming relations whose type is `tag` in that heap and helps rank frequently connected blocks.

For compatibility with Local API builds where ranked search is unavailable, the client retries a server-side `/api/search` failure with `GET /api/heaps/<heap-id>/blocks?q=<query>&limit=50`. That response uses `blocks` instead of `results` and does not include connection counts, so its results keep the server's legacy order. Authentication, connection, timeout, and invalid-response errors do not trigger the fallback.

## Create the bookmark block

`POST /api/blocks`

```json
{
  "title": "Page title",
  "content": "{\"type\":\"doc\",\"content\":[...]}",
  "format": "tiptap-json",
  "workspace_id": "heap-id",
  "relations": [
    { "to_id": "tag-block-id", "type": "tag" }
  ]
}
```

The rich-text document contains optional note paragraphs followed by a `Source` paragraph. The URL text has a link mark with `href` and `target: "_blank"`.

A successful response contains `success: true` and either `id` or `block_id`.

When the bookmark is created, each selected block ID is placed in `relations` as the `to_id` of a `tag` relation. This does not change the selected block's type.

## Save the page as the browser shows it

Heaper Desktop announces this with `capabilities.browser_captures: true` in `GET /api/info`. Older apps do not have it, and the clipper then sends the create request above unchanged.

With the capability, the clipper captures the page when Save is pressed and binds the page as the bookmark's source:

```json
{
  "title": "Page title",
  "source_url": "https://example.com/article",
  "capture_preset": "none"
}
```

(The other create fields are unchanged.) `capture_preset: "none"` tells Heaper that the clipper brings its own capture, so the server does not capture the page again. If the browser could not capture anything, the clipper sends `source_url` without `capture_preset` and Heaper captures the page on its server as before.

If the heap already has a bookmark for the same page (same URL, an ordinary `#anchor` ignored), newer Heaper Desktop apps reuse it: they add the requested tags, leave its document as it is and answer with that block's ID and `existing: true`. The capture below then becomes a new capture of that bookmark. The clipper adds a non-empty note at the end of the existing document:

`PATCH /api/blocks/<block-id>/document`

```json
{ "mode": "append", "content": "First line\nSecond line", "format": "plain" }
```

Each line becomes a paragraph. The answer contains `success: true`.

Then it sends the capture:

`POST /api/blocks/<block-id>/browser-captures`

```json
{
  "command_id": "01KZ61YKQKMJB186VM4DBF8Q6P",
  "url": "https://example.com/article",
  "title": "Page title",
  "captured_at": "2026-12-19T21:33:00.000Z",
  "html": "<!DOCTYPE html>\n<html>...</html>",
  "screenshot": "<base64 WebP or PNG>",
  "screenshot_scope": "full_page",
  "screenshot_info": { "width": 1000, "height": 4070, "scale": 1, "original_width": 1000, "original_height": 4070, "truncated": false },
  "favicon": { "url": "https://example.com/favicon.ico", "data": "<base64>" },
  "client": "web-clipper"
}
```

[`fixtures/browser-capture.json`](fixtures/browser-capture.json) is a real body from Chromium. Heaper's server tests decode the same file and refuse unknown fields, so add no fields without changing Heaper first.

- `command_id` is a ULID. Sending the same capture twice adds it once.
- `screenshot_scope` is `full_page`, `viewport` (stitching failed, so only the visible area), or empty with no screenshot. Images stay within 4096 px wide, 30,000 px tall, 40 megapixels and 16 MiB. `truncated` marks a page longer than 30,000 CSS px.
- `html` is the serialized DOM, at most 4 MiB; it is left empty when larger. Heaper rebuilds inert HTML and reader text from it and fetches nothing from the site. Pages marked `noarchive` keep only the screenshot.
- The whole body is at most 32 MiB.

Responses:

- `202` with `success: true, queued: true`: the desktop app keeps the capture and uploads it to the heap's server, retrying until the bookmark has synced. It becomes a new capture of the bookmark; the bookmark's own content is never changed.
- `409` with `error: "local_heap"`: the heap has no server. The link is saved; the copy is not.
- `404`: the block does not exist (or the app predates this endpoint).

## Errors

- `401`: the token is missing or invalid.
- `4xx`: the request is invalid and can be corrected before retrying.
- `5xx`: Heaper could not complete the request.
- A timeout or lost connection after a create request is ambiguous. The clipper must not retry automatically because the block may already exist.
