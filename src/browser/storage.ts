import type { ActivePage, BrowserPlatform } from "./platform";

const CONNECTION_KEY = "heaper.connection.v1";
const PREFERENCES_KEY = "heaper.preferences.v2";
const DRAFT_PREFIX = "heaper.bookmark-draft.v2";
const DRAFT_TTL_MS = 12 * 60 * 60 * 1000;

export interface ConnectionSettings {
  port: number;
  token: string;
}

export interface Preferences {
  lastHeapId: string | null;
  defaultTagsByHeap: Record<string, StoredTagReference[]>;
}

export interface StoredTagReference {
  id: string;
  title: string;
  icon: string | null;
  color: string | null;
}

export interface BookmarkDraft {
  title: string;
  url: string;
  selectedHeapId: string;
  note: string;
  adHocTags: StoredTagReference[];
  excludedDefaultTagIds: string[];
  updatedAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function tagReferences(value: unknown): StoredTagReference[] {
  if (!Array.isArray(value)) return [];
  const references = value.flatMap((item): StoredTagReference[] => {
    if (!isRecord(item) || typeof item.id !== "string") return [];
    return [{
      id: item.id,
      title: typeof item.title === "string" && item.title.trim() ? item.title.trim() : item.id,
      icon: typeof item.icon === "string" && item.icon ? item.icon : null,
      color: typeof item.color === "string" && item.color ? item.color : null,
    }];
  });
  return [...new Map(references.map((reference) => [reference.id, reference])).values()];
}

function urlHash(url: string): string {
  let hash = 5381;
  for (let index = 0; index < url.length; index += 1) {
    hash = ((hash << 5) + hash) ^ url.charCodeAt(index);
  }
  return (hash >>> 0).toString(16);
}

/**
 * Firefox stores values with structured clone, which refuses the reactive
 * proxies Vue wraps around nested state. Store plain JSON copies instead.
 */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function draftKey(page: ActivePage): string {
  return `${DRAFT_PREFIX}:${page.tabId ?? "page"}:${urlHash(page.url)}`;
}

export class ExtensionStorage {
  constructor(private readonly platform: BrowserPlatform) {}

  async loadConnection(): Promise<ConnectionSettings | null> {
    const value = await this.platform.getLocal<unknown>(CONNECTION_KEY);
    if (!isRecord(value)) return null;
    const port = value.port;
    const token = value.token;
    if (!Number.isInteger(port) || Number(port) < 1 || Number(port) > 65535) return null;
    if (typeof token !== "string" || !token.trim()) return null;
    return { port: Number(port), token };
  }

  saveConnection(connection: ConnectionSettings): Promise<void> {
    return this.platform.setLocal(CONNECTION_KEY, plain(connection));
  }

  clearConnection(): Promise<void> {
    return this.platform.removeLocal(CONNECTION_KEY);
  }

  async loadPreferences(): Promise<Preferences> {
    const value = await this.platform.getLocal<unknown>(PREFERENCES_KEY);
    if (!isRecord(value)) return { lastHeapId: null, defaultTagsByHeap: {} };

    const rawDefaults = isRecord(value.defaultTagsByHeap) ? value.defaultTagsByHeap : {};
    const defaultTagsByHeap = Object.fromEntries(
      Object.entries(rawDefaults).map(([heapId, references]) => [heapId, tagReferences(references)]),
    );

    return {
      lastHeapId: typeof value.lastHeapId === "string" ? value.lastHeapId : null,
      defaultTagsByHeap,
    };
  }

  savePreferences(preferences: Preferences): Promise<void> {
    return this.platform.setLocal(PREFERENCES_KEY, plain(preferences));
  }

  async loadDraft(page: ActivePage): Promise<BookmarkDraft | null> {
    const key = draftKey(page);
    const value = await this.platform.getSession<unknown>(key);
    if (!isRecord(value) || value.url !== page.url) return null;
    if (typeof value.updatedAt !== "number" || Date.now() - value.updatedAt > DRAFT_TTL_MS) {
      await this.platform.removeSession(key);
      return null;
    }

    return {
      title: typeof value.title === "string" ? value.title : page.title,
      url: page.url,
      selectedHeapId: typeof value.selectedHeapId === "string" ? value.selectedHeapId : "",
      note: typeof value.note === "string" ? value.note : "",
      adHocTags: tagReferences(value.adHocTags),
      excludedDefaultTagIds: unique(stringArray(value.excludedDefaultTagIds)),
      updatedAt: value.updatedAt,
    };
  }

  saveDraft(page: ActivePage, draft: Omit<BookmarkDraft, "updatedAt">): Promise<void> {
    return this.platform.setSession(draftKey(page), plain({ ...draft, updatedAt: Date.now() }));
  }

  clearDraft(page: ActivePage): Promise<void> {
    return this.platform.removeSession(draftKey(page));
  }
}
