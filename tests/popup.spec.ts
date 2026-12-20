import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import type { CreateBlockRequest, HeaperApi, PageCaptureUpload } from "@/api/types";
import type { PageCapture } from "@/capture/pageCapture";
import type { BrowserPlatform } from "@/browser/platform";
import PopupApp from "@/popup/PopupApp.vue";

class PopupPlatform implements BrowserPlatform {
  private local = new Map<string, unknown>([
    ["heaper.connection.v1", { port: 19532, token: "token" }],
    [
      "heaper.preferences.v2",
      {
        lastHeapId: "heap-1",
        defaultTagsByHeap: {
          "heap-1": [{ id: "tag-default", title: "Reading", icon: null, color: null }],
        },
      },
    ],
  ]);
  private session = new Map<string, unknown>();

  getActivePage() {
    return Promise.resolve({ tabId: 9, title: "Local-first notes", url: "https://example.com/notes" });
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
  closePopup() {}
  captures = 0;
  capture: (() => Promise<PageCapture>) | undefined;
  capturePage() {
    this.captures++;
    return this.capture ? this.capture() : Promise.reject(new Error("no capture"));
  }
}

const pageCapture: PageCapture = {
  url: "https://example.com/notes",
  title: "Local-first notes (rendered)",
  captured_at: "2026-12-19T10:00:00.000Z",
  html: "<!DOCTYPE html><html><body>notes</body></html>",
  screenshot: "UklGRg==",
  screenshot_scope: "full_page",
  screenshot_info: { width: 10, height: 20, scale: 1, original_width: 10, original_height: 20, truncated: false },
  favicon: null,
};

async function saveWith(api: PopupApi, platform: PopupPlatform) {
  const wrapper = mount(PopupApp, { props: { platform, clientFactory: () => api } });
  await flushPromises();
  await flushPromises();
  await wrapper.findAll("button").find((button) => button.text() === "Save bookmark")!.trigger("click");
  await flushPromises();
  return wrapper;
}

class PopupApi implements HeaperApi {
  request: CreateBlockRequest | null = null;
  uploads: Array<{ blockId: string; capture: PageCaptureUpload }> = [];
  notes: Array<{ blockId: string; note: string }> = [];
  existing = false;
  constructor(private readonly browserCaptures = false) {}

  connect() {
    return Promise.resolve({ version: "test", apiContractVersion: 2, browserCaptures: this.browserCaptures });
  }
  getHeaps() {
    return Promise.resolve([{ id: "heap-1", title: "Research", icon: null, color: null }]);
  }
  searchBlocks() {
    return Promise.resolve({
      results: [
        { id: "tag-default", title: "Reading", icon: null, color: null, tagConnectionCount: 12 },
        { id: "tag-extra", title: "Reference", icon: null, color: null, tagConnectionCount: 5 },
      ],
      total: 2,
    });
  }
  createBlock(request: CreateBlockRequest) {
    this.request = request;
    return Promise.resolve(this.existing ? { success: true as const, id: "block-old", existing: true } : { success: true as const, id: "block-1" });
  }
  appendNote(blockId: string, note: string) {
    this.notes.push({ blockId, note });
    return Promise.resolve();
  }
  uploadPageCapture(blockId: string, capture: PageCaptureUpload) {
    this.uploads.push({ blockId, capture });
    return Promise.resolve({ queued: true as const });
  }
}

describe("PopupApp", () => {
  it("saves the current page with defaults, an added tag, and a note", async () => {
    const api = new PopupApi();
    const wrapper = mount(PopupApp, {
      props: {
        platform: new PopupPlatform(),
        clientFactory: () => api,
      },
    });

    await flushPromises();
    await flushPromises();

    expect(wrapper.text()).toContain("Local-first notes");
    expect(wrapper.text()).toContain("Reading");

    const checkboxes = wrapper.findAll('input[type="checkbox"]');
    expect((checkboxes[0].element as HTMLInputElement).checked).toBe(true);
    await checkboxes[1].setValue(true);
    await wrapper.get("textarea").setValue("Useful for the architecture notes.");

    const saveButton = wrapper.findAll("button").find((button) => button.text() === "Save bookmark");
    expect(saveButton).toBeDefined();
    await saveButton!.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Bookmark saved");
    expect(api.request?.format).toBe("tiptap-json");
    expect(api.request?.relations).toEqual([
      { to_id: "tag-default", type: "tag" },
      { to_id: "tag-extra", type: "tag" },
    ]);
    expect(JSON.parse(api.request!.content).content[0].content[0].text).toBe(
      "Useful for the architecture notes.",
    );
    // An app without browser captures gets exactly the old request.
    expect(api.request).not.toHaveProperty("source_url");
    expect(api.request).not.toHaveProperty("capture_preset");
  });

  it("does not capture the page for an app that cannot take it", async () => {
    const platform = new PopupPlatform();
    platform.capture = () => Promise.resolve(pageCapture);
    const api = new PopupApi(false);
    await saveWith(api, platform);
    expect(platform.captures).toBe(0);
    expect(api.uploads).toEqual([]);
  });

  it("captures the page in the browser and tells Heaper not to capture it again", async () => {
    const platform = new PopupPlatform();
    platform.capture = () => Promise.resolve(pageCapture);
    const api = new PopupApi(true);
    const wrapper = await saveWith(api, platform);

    expect(wrapper.text()).toContain("Bookmark saved");
    expect(wrapper.text()).toContain("Saved a copy of the page as you see it.");
    expect(api.request).toMatchObject({
      title: "Local-first notes (rendered)",
      source_url: "https://example.com/notes",
      capture_preset: "none",
    });
    expect(api.uploads).toHaveLength(1);
    expect(api.uploads[0].blockId).toBe("block-1");
    expect(api.uploads[0].capture).toMatchObject({ ...pageCapture, client: "web-clipper" });
    expect(api.uploads[0].capture.command_id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it("lets Heaper capture the page on its server when the browser cannot", async () => {
    const platform = new PopupPlatform();
    const api = new PopupApi(true);
    const wrapper = await saveWith(api, platform);

    expect(platform.captures).toBe(1);
    expect(wrapper.text()).toContain("Bookmark saved");
    expect(api.request?.source_url).toBe("https://example.com/notes");
    expect(api.request).not.toHaveProperty("capture_preset");
    expect(api.uploads).toEqual([]);
  });

  it("adds a new capture and the note to the bookmark Heaper already has for the page", async () => {
    const platform = new PopupPlatform();
    platform.capture = () => Promise.resolve(pageCapture);
    const api = new PopupApi(true);
    api.existing = true;
    const wrapper = mount(PopupApp, { props: { platform, clientFactory: () => api } });
    await flushPromises();
    await flushPromises();
    await wrapper.get("textarea").setValue("Read again\r\nfor the review");
    await wrapper.findAll("button").find((button) => button.text() === "Save bookmark")!.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Bookmark saved");
    expect(wrapper.text()).toContain("This page was already in Heaper, so its bookmark was updated.");
    expect(wrapper.text()).toContain("Saved a copy of the page as you see it.");
    expect(api.notes).toEqual([{ blockId: "block-old", note: "Read again\nfor the review" }]);
    expect(api.uploads.map((upload) => upload.blockId)).toEqual(["block-old"]);
  });

  it("does not touch the existing bookmark's document without a note", async () => {
    const platform = new PopupPlatform();
    platform.capture = () => Promise.resolve(pageCapture);
    const api = new PopupApi(true);
    api.existing = true;
    await saveWith(api, platform);
    expect(api.notes).toEqual([]);
    expect(api.uploads).toHaveLength(1);
  });
});
