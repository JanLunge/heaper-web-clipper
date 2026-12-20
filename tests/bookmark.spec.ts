import { describe, expect, it } from "vitest";
import { buildBookmarkRequest, pageCanBeCopied } from "@/domain/bookmark";
import captureUrls from "../contract/fixtures/capture-urls.json";

describe("buildBookmarkRequest", () => {
  it("creates a linked source paragraph and deduplicated tag relations", () => {
    const request = buildBookmarkRequest({
      title: "Example page",
      url: "https://example.com/article",
      note: "Useful context\n\nRead this again",
      heapId: "heap-1",
      tagIds: ["tag-1", "tag-1", "tag-2"],
    });

    expect(request.format).toBe("tiptap-json");
    expect(request.workspace_id).toBe("heap-1");
    expect(request.relations).toEqual([
      { to_id: "tag-1", type: "tag" },
      { to_id: "tag-2", type: "tag" },
    ]);

    expect(JSON.parse(request.content)).toEqual({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Useful context" }] },
        { type: "paragraph" },
        { type: "paragraph", content: [{ type: "text", text: "Read this again" }] },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Source: " },
            {
              type: "text",
              text: "https://example.com/article",
              marks: [
                {
                  type: "link",
                  attrs: { href: "https://example.com/article", target: "_blank" },
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("uses the hostname when the page has no title", () => {
    const request = buildBookmarkRequest({
      title: "  ",
      url: "https://example.com/path",
      note: "",
      heapId: "heap-1",
      tagIds: [],
    });

    expect(request.title).toBe("example.com");
    expect(JSON.parse(request.content).content).toHaveLength(1);
  });

  it("rejects browser-internal and malformed URLs", () => {
    expect(() =>
      buildBookmarkRequest({
        title: "Settings",
        url: "about:preferences",
        note: "",
        heapId: "heap-1",
        tagIds: [],
      }),
    ).toThrow("Only HTTP and HTTPS pages can be saved.");

    expect(() =>
      buildBookmarkRequest({
        title: "Broken",
        url: "not a URL",
        note: "",
        heapId: "heap-1",
        tagIds: [],
      }),
    ).toThrow("valid web address");
  });
});


describe("pageCanBeCopied", () => {
  // Heaper's backend tests the same cases against normalizeBookmarkURL.
  it.each(captureUrls.cases.map((entry) => [entry.url.slice(0, 60), entry.url, entry.copyable] as const))("%s", (_label, url, copyable) => {
    expect(pageCanBeCopied(url)).toBe(copyable);
  });

  it("refuses what is not a web page", () => {
    expect(pageCanBeCopied("file:///etc/hosts")).toBe(false);
    expect(pageCanBeCopied("not a url")).toBe(false);
  });
});
