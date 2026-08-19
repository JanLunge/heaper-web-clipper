import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import type { CreateBlockRequest, HeaperApi } from "@/api/types";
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
}

class PopupApi implements HeaperApi {
  request: CreateBlockRequest | null = null;

  connect() {
    return Promise.resolve({ version: "test", apiContractVersion: 2 });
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
    return Promise.resolve({ success: true as const, id: "block-1" });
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
  });
});
