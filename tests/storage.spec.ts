import { describe, expect, it, vi } from "vitest";
import { reactive } from "vue";
import type { ActivePage, BrowserPlatform } from "@/browser/platform";
import { ExtensionStorage } from "@/browser/storage";

// Stores like Firefox does: with structured clone, which refuses proxies.
class MemoryPlatform implements BrowserPlatform {
  local = new Map<string, unknown>();
  session = new Map<string, unknown>();

  getActivePage(): Promise<ActivePage> {
    throw new Error("Not used");
  }
  getLocal<T>(key: string) {
    return Promise.resolve(this.local.get(key) as T | undefined);
  }
  setLocal<T>(key: string, value: T) {
    this.local.set(key, structuredClone(value));
    return Promise.resolve();
  }
  removeLocal(key: string) {
    this.local.delete(key);
    return Promise.resolve();
  }
  getSession<T>(key: string) {
    return Promise.resolve(this.session.get(key) as T | undefined);
  }
  setSession<T>(key: string, value: T) {
    this.session.set(key, structuredClone(value));
    return Promise.resolve();
  }
  removeSession(key: string) {
    this.session.delete(key);
    return Promise.resolve();
  }
  closePopup() {}
}

describe("ExtensionStorage", () => {
  it("stores connection settings and per-heap tag defaults", async () => {
    const platform = new MemoryPlatform();
    const storage = new ExtensionStorage(platform);

    await storage.saveConnection({ port: 19532, token: "secret" });
    await storage.savePreferences({
      lastHeapId: "heap-2",
      defaultTagsByHeap: {
        "heap-1": [
          { id: "tag-1", title: "Reading", icon: null, color: null },
          { id: "tag-1", title: "Duplicate", icon: null, color: null },
        ],
      },
    });

    expect(await storage.loadConnection()).toEqual({ port: 19532, token: "secret" });
    expect(await storage.loadPreferences()).toEqual({
      lastHeapId: "heap-2",
      defaultTagsByHeap: {
        "heap-1": [{ id: "tag-1", title: "Duplicate", icon: null, color: null }],
      },
    });
  });

  it("stores reactive state, as the popup passes it", async () => {
    const platform = new MemoryPlatform();
    const storage = new ExtensionStorage(platform);
    const state = reactive({ lastHeapId: "heap-1", defaultTagsByHeap: { "heap-1": [{ id: "tag-1", title: "Reading", icon: null, color: null }] } });

    await storage.savePreferences({ ...state, lastHeapId: "heap-2" });
    expect(await storage.loadPreferences()).toEqual({
      lastHeapId: "heap-2",
      defaultTagsByHeap: { "heap-1": [{ id: "tag-1", title: "Reading", icon: null, color: null }] },
    });
  });

  it("restores only the draft for the matching page", async () => {
    const platform = new MemoryPlatform();
    const storage = new ExtensionStorage(platform);
    const page = { tabId: 3, title: "Page", url: "https://example.com/a" };

    await storage.saveDraft(page, {
      title: page.title,
      url: page.url,
      selectedHeapId: "heap-1",
      note: "A note",
      adHocTags: [{ id: "tag-1", title: "Reading", icon: null, color: null }],
      excludedDefaultTagIds: [],
    });

    expect(await storage.loadDraft(page)).toMatchObject({ note: "A note", selectedHeapId: "heap-1" });
    expect(await storage.loadDraft({ ...page, url: "https://example.com/b" })).toBeNull();
  });

  it("expires old session drafts", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-19T08:00:00Z"));
    const platform = new MemoryPlatform();
    const storage = new ExtensionStorage(platform);
    const page = { tabId: 3, title: "Page", url: "https://example.com/a" };
    await storage.saveDraft(page, {
      title: page.title,
      url: page.url,
      selectedHeapId: "heap-1",
      note: "A note",
      adHocTags: [],
      excludedDefaultTagIds: [],
    });

    vi.advanceTimersByTime(13 * 60 * 60 * 1000);
    expect(await storage.loadDraft(page)).toBeNull();
    vi.useRealTimers();
  });
});
