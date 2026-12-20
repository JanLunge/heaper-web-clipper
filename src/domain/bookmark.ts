import type { CreateBlockRequest } from "@/api/types";

export interface BookmarkInput {
  title: string;
  url: string;
  note: string;
  heapId: string;
  tagIds: string[];
  /** Bind the page as the bookmark's source (apps that capture pages). */
  bindSource?: boolean;
  /** The clipper captured the page itself, so Heaper should not capture it again. */
  ownCapture?: boolean;
  /** Heaper cannot copy this page, so it should keep only the link. */
  linkOnly?: boolean;
}

interface RichTextNode {
  type: string;
  text?: string;
  marks?: Array<{ type: "link"; attrs: { href: string; target: "_blank" } }>;
  content?: RichTextNode[];
}

function pageUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("This page does not have a valid web address.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS pages can be saved.");
  }
  return url;
}

/**
 * Whether Heaper keeps a copy of this page. It mirrors the server's rule for
 * capture URLs (normalizeBookmarkURL in Heaper's backend): at most 4096
 * characters, a host, no embedded credentials and a standard port. The server
 * refuses any other capture, so the clipper saves only the link for it.
 */
export function pageCanBeCopied(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.href.length > 4096 || !url.hostname || url.username || url.password) return false;
  // URL drops a port that is the scheme's default; Go keeps it, and accepts 80
  // and 443 with either scheme.
  return url.port === "" || url.port === "80" || url.port === "443";
}

function noteParagraphs(note: string): RichTextNode[] {
  const normalized = note.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];
  return normalized.split("\n").map((line) =>
    line
      ? { type: "paragraph", content: [{ type: "text", text: line }] }
      : { type: "paragraph" },
  );
}

export function buildBookmarkRequest(input: BookmarkInput): CreateBlockRequest {
  const url = pageUrl(input.url);
  if (!input.heapId) throw new Error("Choose a heap before saving.");

  const document: RichTextNode = {
    type: "doc",
    content: [
      ...noteParagraphs(input.note),
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Source: " },
          {
            type: "text",
            text: url.href,
            marks: [{ type: "link", attrs: { href: url.href, target: "_blank" } }],
          },
        ],
      },
    ],
  };

  return {
    title: input.title.trim() || url.hostname || url.href,
    content: JSON.stringify(document),
    format: "tiptap-json",
    workspace_id: input.heapId,
    relations: [...new Set(input.tagIds)].map((id) => ({ to_id: id, type: "tag" })),
    ...(input.bindSource ? { source_url: url.href } : {}),
    ...(input.bindSource && (input.ownCapture || input.linkOnly) ? { capture_preset: "none" as const } : {}),
  };
}
