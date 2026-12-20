import { createApp } from "vue";
import type { CreateBlockRequest, HeaperApi } from "@/api/types";
import type { BrowserPlatform } from "@/browser/platform";
import PopupApp from "@/popup/PopupApp.vue";
import "@/styles.css";

const playgroundOptions = new URLSearchParams(window.location.search);
const showLongContent = playgroundOptions.has("long");

class MemoryPlatform implements BrowserPlatform {
  private readonly local = new Map<string, unknown>();
  private readonly session = new Map<string, unknown>();

  getActivePage() {
    return Promise.resolve({
      tabId: 7,
      title: showLongContent
        ? "A thoughtful guide to local-first software with a page title that is deliberately much longer than the popup"
        : "A thoughtful guide to local-first software",
      url: "https://example.com/notes/local-first",
    });
  }

  getLocal<T>(key: string) {
    return Promise.resolve(this.local.get(key) as T | undefined);
  }

  setLocal<T>(key: string, value: T) {
    this.local.set(key, value);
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
    this.session.set(key, value);
    return Promise.resolve();
  }

  removeSession(key: string) {
    this.session.delete(key);
    return Promise.resolve();
  }

  closePopup() {
    window.alert("The real popup would close here.");
  }

  async capturePage(page: { url: string; title: string }) {
    await delay(900);
    return {
      url: page.url, title: page.title, captured_at: new Date().toISOString(), html: "<!DOCTYPE html><html></html>",
      screenshot: "", screenshot_scope: "" as const, screenshot_info: null, favicon: null,
    };
  }
}

class DemoApi implements HeaperApi {
  async connect() {
    await delay(250);
    return { version: "demo", apiContractVersion: 2, browserCaptures: true };
  }

  async getHeaps() {
    await delay(250);
    return [
      { id: "heap-personal", title: "Personal", icon: null, color: "#635bff" },
      { id: "heap-research", title: "Research", icon: null, color: "#0f9f6e" },
    ];
  }

  async searchBlocks(_heapId: string, query: string) {
    await delay(220);
    const results = [
      { id: "tag-reading", title: "Reading", icon: null, color: "#635bff", tagConnectionCount: 24 },
      { id: "tag-local-first", title: "Local first", icon: null, color: "#0f9f6e", tagConnectionCount: 13 },
      {
        id: "block-research",
        title: showLongContent
          ? "Research notes for an exceptionally long-running investigation into local-first software architecture"
          : "Research notes",
        icon: null,
        color: "#e08b25",
        tagConnectionCount: 4,
      },
      { id: "block-inspiration", title: "Inspiration", icon: null, color: "#cf4b83", tagConnectionCount: 0 },
    ].filter((block) => block.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
    return { results, total: results.length };
  }

  async createBlock(_request: CreateBlockRequest) {
    await delay(650);
    return { success: true as const, id: "demo-block" };
  }

  async uploadPageCapture() {
    await delay(400);
    return { queued: true as const };
  }

  async appendNote() {
    await delay(100);
  }
}

function delay(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

const platform = new MemoryPlatform();
if (!playgroundOptions.has("disconnected")) {
  await platform.setLocal("heaper.connection.v1", { port: 19532, token: "dev-token" });
}

createApp(PopupApp, {
  platform,
  clientFactory: () => new DemoApi(),
}).mount("#app");
