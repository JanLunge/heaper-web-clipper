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
    ...(input.bindSource && input.ownCapture ? { capture_preset: "none" as const } : {}),
  };
}
