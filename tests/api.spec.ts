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
