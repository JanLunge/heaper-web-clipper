import browser from "webextension-polyfill";
import type { CaptureBrowser, PageSnapshot, Picture, Surface } from "./pageCapture";
import { bytesToBase64 } from "./plan";

// Runs inside the page (isolated world). It must be self-contained: the
// browser serializes the function source into the tab.
export async function readPageInTab(maxFavicon: number) {
  const doctype = document.doctype ? `<!DOCTYPE ${document.doctype.name}>` : "<!DOCTYPE html>";
  const html = `${doctype}\n${document.documentElement.outerHTML}`;
  let favicon: { url: string; data: string } | null = null;
  try {
    const link = document.querySelector<HTMLLinkElement>('link[rel~="icon" i], link[rel="shortcut icon" i], link[rel="apple-touch-icon" i]');
    const href = new URL(link?.getAttribute("href") || "/favicon.ico", document.baseURI);
    if (href.protocol === "https:" || href.protocol === "http:") {
      const response = await fetch(href.href, { credentials: "include" });
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (response.ok && bytes.length > 0 && bytes.length <= maxFavicon) {
        // One byte at a time: in Firefox the buffer belongs to the page, and
        // subarray() on it throws "Permission denied to access property
        // constructor", which silently dropped every favicon. At most 256 KiB.
        let binary = "";
        for (let index = 0; index < bytes.length; index++) binary += String.fromCharCode(bytes[index]);
        favicon = { url: href.href, data: btoa(binary) };
      }
    }
  } catch {
    favicon = null;
  }
  const root = document.documentElement;
  const body = document.body;
  return {
    url: location.href,
    title: document.title,
    html,
    favicon,
    pageWidth: Math.max(root.scrollWidth, body?.scrollWidth ?? 0, root.clientWidth),
    pageHeight: Math.max(root.scrollHeight, body?.scrollHeight ?? 0, root.clientHeight),
    viewportWidth: window.innerWidth,
    clientWidth: root.clientWidth,
    viewportHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio || 1,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
  };
}

function scrollInTab(y: number) {
  window.scrollTo({ left: 0, top: y, behavior: "instant" as ScrollBehavior });
  return window.scrollY;
}

function hideFloatingInTab() {
  const hidden: Array<[HTMLElement, string, string]> = [];
  for (const element of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
    const position = getComputedStyle(element).position;
    if (position !== "fixed" && position !== "sticky") continue;
    hidden.push([element, element.style.getPropertyValue("visibility"), element.style.getPropertyPriority("visibility")]);
    element.style.setProperty("visibility", "hidden", "important");
  }
  (globalThis as unknown as { __heaperCaptureHidden?: typeof hidden }).__heaperCaptureHidden = hidden;
}

function restoreInTab(x: number, y: number) {
  const state = globalThis as unknown as { __heaperCaptureHidden?: Array<[HTMLElement, string, string]> };
  for (const [element, value, priority] of state.__heaperCaptureHidden ?? []) {
    if (value) element.style.setProperty("visibility", value, priority);
    else element.style.removeProperty("visibility");
  }
  state.__heaperCaptureHidden = [];
  window.scrollTo({ left: x, top: y, behavior: "instant" as ScrollBehavior });
}

async function run<A extends unknown[], R>(tabId: number, func: (...args: A) => R, ...args: A): Promise<Awaited<R>> {
  const [result] = await browser.scripting.executeScript({ target: { tabId }, func: func as () => void, args });
  return result?.result as Awaited<R>;
}

class LoadedPicture implements Picture {
  constructor(readonly image: ImageBitmap) {}
  get width() { return this.image.width; }
  get height() { return this.image.height; }
}

// Decoded by hand: the popup's CSP does not allow fetching data: URLs.
async function picture(dataUrl: string): Promise<Picture> {
  const comma = dataUrl.indexOf(",");
  const type = /^data:([^;,]+)/.exec(dataUrl)?.[1] ?? "image/png";
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return new LoadedPicture(await createImageBitmap(new Blob([bytes], { type })));
}

class CanvasSurface implements Surface {
  private readonly canvas = document.createElement("canvas");
  private readonly context: CanvasRenderingContext2D;
  constructor(width: number, height: number) {
    this.canvas.width = width;
    this.canvas.height = height;
    const context = this.canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable.");
    this.context = context;
  }
  draw(source: Picture, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) {
    this.context.drawImage((source as LoadedPicture).image, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  async encode() {
    const blob = await new Promise<Blob | null>((resolve) => this.canvas.toBlob(resolve, "image/webp", 0.86));
    if (!blob) throw new Error("The screenshot could not be encoded.");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { data: bytesToBase64(bytes), bytes: bytes.length };
  }
}

type FirefoxTabs = {
  captureTab?: (tabId: number, options: { format: "png"; rect: { x: number; y: number; width: number; height: number }; scale: number }) => Promise<string>;
};

export const browserCapture: CaptureBrowser = {
  readPage: (tabId) => run(tabId, readPageInTab, 256 << 10) as Promise<PageSnapshot>,
  scrollTo: (tabId, y) => run(tabId, scrollInTab, y),
  hideFloating: (tabId) => run(tabId, hideFloatingInTab),
  restore: (tabId, x, y) => run(tabId, restoreInTab, x, y),
  async captureVisible(tabId) {
    const tab = await browser.tabs.get(tabId);
    return picture(await browser.tabs.captureVisibleTab(tab.windowId, { format: "png" }));
  },
  captureRect: typeof (browser.tabs as unknown as FirefoxTabs).captureTab === "function"
    ? async (tabId, rect, scale) => picture(await (browser.tabs as unknown as Required<FirefoxTabs>).captureTab(tabId, { format: "png", rect, scale }))
    : undefined,
  surface: (width, height) => new CanvasSurface(width, height),
  sleep: (ms) => new Promise((resolve) => window.setTimeout(resolve, ms)),
  now: () => Date.now(),
};
