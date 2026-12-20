import { describe, expect, it, vi } from "vitest";
import { HeaperClient } from "@/api/client";

describe("HeaperClient connection", () => {
  it("calls browser fetch with the global receiver", async () => {
    const fetcher = vi.fn(function (this: typeof globalThis) {
      if (this !== globalThis) throw new TypeError("Illegal invocation");
      return Promise.resolve(Response.json({
        version: "16.20.0",
        api_contract_version: 2,
      }));
    });
    const client = new HeaperClient(19532, "token", fetcher as unknown as typeof fetch);

    await expect(client.connect()).resolves.toEqual({
      version: "16.20.0",
      apiContractVersion: 2,
      browserCaptures: false,
    });
    expect(fetcher.mock.contexts[0]).toBe(globalThis);
  });
});

describe("HeaperClient block search", () => {
  it("uses generic block search and reads tag connection usage", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({
      results: [
        {
          id: "block-reading",
          title: "Reading",
          type: "document",
          icon: null,
          color: "#635bff",
          tag_connection_count: 24,
        },
      ],
      total: 1,
      limit: 50,
      offset: 0,
    }));
    const client = new HeaperClient(19532, "token", fetcher as unknown as typeof fetch);

    await expect(client.searchBlocks("heap one", "read later")).resolves.toEqual({
      results: [{
        id: "block-reading",
        title: "Reading",
        icon: null,
        color: "#635bff",
        tagConnectionCount: 24,
      }],
      total: 1,
    });

    expect(fetcher).toHaveBeenCalledOnce();
    const requestUrl = String(fetcher.mock.calls[0]?.[0]);
    expect(requestUrl).toBe("http://127.0.0.1:19532/api/search?heap=heap+one&q=read+later&limit=50");
    expect(requestUrl).not.toContain("/api/tags");
  });

  it("falls back to heap block search when ranked search fails on the server", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: "Search failed" }, { status: 500 }))
      .mockResolvedValueOnce(Response.json({
        blocks: [
          {
            id: "block-reading",
            title: "Reading",
            icon: null,
            color: "#635bff",
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      }));
    const client = new HeaperClient(19532, "token", fetcher as unknown as typeof fetch);

    await expect(client.searchBlocks("heap/one", "read later")).resolves.toEqual({
      results: [{
        id: "block-reading",
        title: "Reading",
        icon: null,
        color: "#635bff",
        tagConnectionCount: 0,
      }],
      total: 1,
    });

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(String(fetcher.mock.calls[0]?.[0])).toBe(
      "http://127.0.0.1:19532/api/search?heap=heap%2Fone&q=read+later&limit=50",
    );
    expect(String(fetcher.mock.calls[1]?.[0])).toBe(
      "http://127.0.0.1:19532/api/heaps/heap%2Fone/blocks?q=read+later&limit=50",
    );
  });

  it("does not hide authentication failures behind the search fallback", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(
      { error: "Unauthorized" },
      { status: 401 },
    ));
    const client = new HeaperClient(19532, "token", fetcher as unknown as typeof fetch);

    await expect(client.searchBlocks("heap-one", "read later")).rejects.toMatchObject({
      kind: "unauthorized",
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });
});

describe("HeaperClient page captures", () => {
  const capture = {
    command_id: "01KZ61YKQKMJB186VM4DBF8Q6P",
    url: "https://example.com/a",
    title: "A",
    captured_at: "2026-12-19T10:00:00.000Z",
    html: "<!DOCTYPE html><html></html>",
    screenshot: "",
    screenshot_scope: "" as const,
    screenshot_info: null,
    favicon: null,
    client: "web-clipper",
  };

  it("reads the browser capture capability", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({
      version: "17.1.0", api_contract_version: 2, capabilities: { browser_captures: true },
    }));
    const client = new HeaperClient(19532, "token", fetcher as unknown as typeof fetch);
    await expect(client.connect()).resolves.toMatchObject({ browserCaptures: true });
  });

  it("posts the capture to the bookmark and accepts a queued answer", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ success: true, queued: true }, { status: 202 }));
    const client = new HeaperClient(19532, "token", fetcher as unknown as typeof fetch);
    await expect(client.uploadPageCapture("block/1", capture)).resolves.toEqual({ queued: true });
    expect(String(fetcher.mock.calls[0]?.[0])).toBe("http://127.0.0.1:19532/api/blocks/block%2F1/browser-captures");
    expect(JSON.parse(fetcher.mock.calls[0]?.[1].body)).toEqual(capture);
  });

  it("reports a heap without a server, and other refusals as errors", async () => {
    const local = vi.fn().mockResolvedValue(Response.json({ success: false, error: "local_heap" }, { status: 409 }));
    await expect(new HeaperClient(1, "t", local as unknown as typeof fetch).uploadPageCapture("b", capture))
      .resolves.toEqual({ queued: false, reason: "local-heap" });
    const refused = vi.fn().mockResolvedValue(Response.json({ error: "x" }, { status: 409 }));
    await expect(new HeaperClient(1, "t", refused as unknown as typeof fetch).uploadPageCapture("b", capture))
      .rejects.toMatchObject({ kind: "server" });
  });
});

describe("HeaperClient saving a page again", () => {
  it("reads that Heaper reused the bookmark", async () => {
    const reused = vi.fn().mockResolvedValue(Response.json({ success: true, block_id: "b1", id: "b1", existing: true }));
    await expect(new HeaperClient(1, "t", reused as unknown as typeof fetch).createBlock({ title: "A", content: "", format: "tiptap-json", workspace_id: "h", relations: [] }))
      .resolves.toEqual({ success: true, id: "b1", existing: true });
    const created = vi.fn().mockResolvedValue(Response.json({ success: true, id: "b2" }, { status: 201 }));
    await expect(new HeaperClient(1, "t", created as unknown as typeof fetch).createBlock({ title: "A", content: "", format: "tiptap-json", workspace_id: "h", relations: [] }))
      .resolves.toEqual({ success: true, id: "b2" });
  });

  it("appends the note as plain lines", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ success: true, block_id: "b1" }));
    await new HeaperClient(19532, "t", fetcher as unknown as typeof fetch).appendNote("b/1", "first\nsecond");
    expect(String(fetcher.mock.calls[0]?.[0])).toBe("http://127.0.0.1:19532/api/blocks/b%2F1/document");
    expect(fetcher.mock.calls[0]?.[1].method).toBe("PATCH");
    expect(JSON.parse(fetcher.mock.calls[0]?.[1].body)).toEqual({ mode: "append", content: "first\nsecond", format: "plain" });
  });
});
