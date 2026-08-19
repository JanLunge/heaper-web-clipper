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

## Errors

- `401`: the token is missing or invalid.
- `4xx`: the request is invalid and can be corrected before retrying.
- `5xx`: Heaper could not complete the request.
- A timeout or lost connection after a create request is ambiguous. The clipper must not retry automatically because the block may already exist.
