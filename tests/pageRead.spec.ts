import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("webextension-polyfill", () => ({ default: { tabs: {} } }));

const { readPageInTab } = await import("@/capture/browserCapture");

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
});

describe("readPageInTab", () => {
  it("keeps the favicon where the page's buffer refuses subarray (Firefox)", async () => {
    document.head.innerHTML = '<link rel="icon" href="/icon.png">';
    const icon = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff]);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(icon)));
    // What Firefox's Xray wrapper does to a buffer that belongs to the page.
    vi.spyOn(Uint8Array.prototype, "subarray").mockImplementation(() => {
      throw new Error('Permission denied to access property "constructor"');
    });

    const page = await readPageInTab(256 << 10);

    expect(page.favicon).toEqual({ url: new URL("/icon.png", document.baseURI).href, data: btoa(String.fromCharCode(...icon)) });
  });

  it("skips a favicon above the size limit", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array(16))));
    expect((await readPageInTab(8)).favicon).toBeNull();
  });
});
