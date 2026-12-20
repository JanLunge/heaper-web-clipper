import type { ApiInfo, BlockSearchPage, BlockSearchResult, CreateBlockResponse, Heap, PageCaptureResult } from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

export function parseInfo(value: unknown): ApiInfo | null {
  if (!isRecord(value) || typeof value.api_contract_version !== "number") return null;
  const capabilities = isRecord(value.capabilities) ? value.capabilities : {};
  return {
    version: typeof value.version === "string" ? value.version : "unknown",
    apiContractVersion: value.api_contract_version,
    browserCaptures: capabilities.browser_captures === true,
  };
}

function parseCollectionItem(value: unknown): Heap | null {
  if (!isRecord(value) || typeof value.id !== "string") return null;
  return {
    id: value.id,
    title: typeof value.title === "string" && value.title.trim() ? value.title.trim() : value.id,
    icon: nullableString(value.icon),
    color: nullableString(value.color),
  };
}

export function parseHeaps(value: unknown): Heap[] | null {
  if (!Array.isArray(value)) return null;
  const heaps = value.map(parseCollectionItem);
  return heaps.every((heap): heap is Heap => heap !== null) ? heaps : null;
}

function parseBlockSearchResult(value: unknown): BlockSearchResult | null {
  if (!isRecord(value) || typeof value.id !== "string") return null;
  const rawTitle = value.display_title ?? value.title;
  const rawCount = value.tag_connection_count;
  return {
    id: value.id,
    title: typeof rawTitle === "string" && rawTitle.trim() ? rawTitle.trim() : value.id,
    icon: nullableString(value.icon),
    color: nullableString(value.color),
    tagConnectionCount: typeof rawCount === "number" && rawCount >= 0 ? rawCount : 0,
  };
}

export function parseBlockSearchPage(value: unknown): BlockSearchPage | null {
  if (!isRecord(value) || !Array.isArray(value.results) || typeof value.total !== "number") return null;
  const results = value.results.map(parseBlockSearchResult);
  if (!results.every((result): result is BlockSearchResult => result !== null)) return null;
  return { results, total: value.total };
}

export function parseLegacyBlockSearchPage(value: unknown): BlockSearchPage | null {
  if (!isRecord(value) || !Array.isArray(value.blocks) || typeof value.total !== "number") return null;
  const results = value.blocks.map(parseBlockSearchResult);
  if (!results.every((result): result is BlockSearchResult => result !== null)) return null;
  return { results, total: value.total };
}

export function parseCreateBlock(value: unknown): CreateBlockResponse | null {
  if (!isRecord(value) || value.success !== true) return null;
  const id = typeof value.id === "string" ? value.id : value.block_id;
  if (typeof id !== "string" || !id) return null;
  return value.existing === true ? { success: true, id, existing: true } : { success: true, id };
}

export function parseSuccess(value: unknown): true | null {
  return isRecord(value) && value.success === true ? true : null;
}

export function parsePageCaptureQueued(value: unknown): PageCaptureResult | null {
  return isRecord(value) && value.success === true && value.queued === true ? { queued: true } : null;
}
