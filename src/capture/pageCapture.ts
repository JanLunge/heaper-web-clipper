import {
  CAPTURE_INTERVAL_MS,
  MAX_HTML_BYTES,
  MAX_SCREENSHOT_BYTES,
  planScreenshot,
  scrollPositions,
  utf8Length,
  type ScreenshotInfo,
} from "./plan";

/** What the page script reports about the page the user is looking at. */
export interface PageSnapshot {
  url: string;
  title: string;
  html: string;
  favicon: { url: string; data: string } | null;
  pageWidth: number;
  pageHeight: number;
  viewportWidth: number;
  /** The viewport without its vertical scrollbar. */
  clientWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  scrollX: number;
  scrollY: number;
}

/** The page as the user's browser rendered it, in the shape Heaper accepts. */
export interface PageCapture {
  url: string;
  title: string;
  captured_at: string;
  html: string;
  screenshot: string;
  screenshot_scope: "full_page" | "viewport" | "";
  screenshot_info: ScreenshotInfo | null;
  favicon: { url: string; data: string } | null;
}

export interface Picture {
  width: number;
  height: number;
}

/** A canvas the screenshot is drawn into. */
export interface Surface {
  draw(picture: Picture, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void;
  /** Base64 WebP (or PNG where WebP encoding is unavailable). */
  encode(): Promise<{ data: string; bytes: number }>;
}

export interface CaptureBrowser {
  readPage(tabId: number): Promise<PageSnapshot>;
  /** Scrolls the page instantly and answers the scroll position it reached. */
  scrollTo(tabId: number, y: number): Promise<number>;
  /** Hides fixed and sticky elements so they do not repeat in every tile. */
  hideFloating(tabId: number): Promise<void>;
  restore(tabId: number, x: number, y: number): Promise<void>;
  captureVisible(tabId: number): Promise<Picture>;
  /** Firefox: the whole page in one shot. Absent where the browser cannot. */
  captureRect?: (tabId: number, rect: { x: number; y: number; width: number; height: number }, scale: number) => Promise<Picture>;
  surface(width: number, height: number): Surface;
  sleep(ms: number): Promise<void>;
  now(): number;
}

async function encodeWithin(surface: Surface): Promise<string | null> {
  const encoded = await surface.encode();
  return encoded.bytes <= MAX_SCREENSHOT_BYTES ? encoded.data : null;
}

/** CSS width of the page in a visible-tab picture, which also shows the scrollbar. */
function contentWidth(page: PageSnapshot): number {
  return page.clientWidth > 0 ? Math.min(page.clientWidth, page.viewportWidth) : page.viewportWidth;
}

async function captureViewport(browser: CaptureBrowser, tabId: number, page: PageSnapshot): Promise<Pick<PageCapture, "screenshot" | "screenshot_scope" | "screenshot_info">> {
  const picture = await browser.captureVisible(tabId);
  const ratio = picture.width / Math.max(1, page.viewportWidth);
  const width = contentWidth(page);
  const plan = planScreenshot(width, page.viewportHeight, ratio);
  const surface = browser.surface(plan.info.width, plan.info.height);
  surface.draw(picture, 0, 0, width * ratio, picture.height, 0, 0, plan.info.width, plan.info.height);
  const data = await encodeWithin(surface);
  if (!data) return { screenshot: "", screenshot_scope: "", screenshot_info: null };
  return { screenshot: data, screenshot_scope: "viewport", screenshot_info: { ...plan.info, truncated: false } };
}

type Screenshot = Pick<PageCapture, "screenshot" | "screenshot_scope" | "screenshot_info">;
const noScreenshot: Screenshot = { screenshot: "", screenshot_scope: "", screenshot_info: null };

async function captureFullPage(browser: CaptureBrowser, tabId: number, page: PageSnapshot, previousShot: number): Promise<Screenshot> {
  if (browser.captureRect) {
    const plan = planScreenshot(page.pageWidth, page.pageHeight, page.devicePixelRatio);
    const picture = await browser.captureRect(tabId, { x: 0, y: 0, width: plan.cssWidth, height: plan.cssHeight }, plan.scale);
    const surface = browser.surface(plan.info.width, plan.info.height);
    surface.draw(picture, 0, 0, picture.width, picture.height, 0, 0, plan.info.width, plan.info.height);
    const data = await encodeWithin(surface);
    if (!data) throw new Error("The full-page screenshot is too large.");
    return { screenshot: data, screenshot_scope: "full_page", screenshot_info: plan.info };
  }

  // Chromium: scroll and stitch, one tile per viewport, at most two per second.
  const width = contentWidth(page);
  const plan = planScreenshot(width, page.pageHeight, page.devicePixelRatio);
  const surface = browser.surface(plan.info.width, plan.info.height);
  let lastShot = previousShot;
  let hidden = false;
  try {
    for (const target of scrollPositions(plan.cssHeight, page.viewportHeight)) {
      const y = await browser.scrollTo(tabId, target);
      const wait = lastShot + CAPTURE_INTERVAL_MS - browser.now();
      await browser.sleep(Math.max(wait, 100));
      const picture = await browser.captureVisible(tabId);
      lastShot = browser.now();
      if (!hidden) {
        await browser.hideFloating(tabId);
        hidden = true;
      }
      const ratio = picture.height / page.viewportHeight;
      // Only the part of this tile that the previous tiles did not cover.
      const from = Math.max(target, y);
      const to = Math.min(y + page.viewportHeight, plan.cssHeight);
      // A consent dialog or app shell can lock scrolling. The rest of the page
      // would stay blank, so keep the visible area instead.
      if (to <= from) throw new Error("The page did not scroll.");
      surface.draw(
        picture,
        0, (from - y) * ratio, width * ratio, (to - from) * ratio,
        0, Math.round(from * plan.scale), plan.info.width, Math.round((to - from) * plan.scale),
      );
    }
  } finally {
    await browser.restore(tabId, page.scrollX, page.scrollY).catch(() => {});
  }
  const data = await encodeWithin(surface);
  if (!data) throw new Error("The full-page screenshot is too large.");
  return { screenshot: data, screenshot_scope: "full_page", screenshot_info: plan.info };
}

/**
 * Captures the active page as the user sees it: their session, cookies and
 * network. Full page first, the visible area if that fails, and the page
 * without a picture if no screenshot is possible.
 */
export async function capturePage(browser: CaptureBrowser, tabId: number, fallback: { url: string; title: string }): Promise<PageCapture> {
  const capturedAt = new Date(browser.now()).toISOString();
  let page: PageSnapshot | null = null;
  try {
    page = await browser.readPage(tabId);
  } catch {
    page = null;
  }

  let picture = noScreenshot;
  if (page && browser.captureRect) {
    try {
      picture = await captureFullPage(browser, tabId, page, -Infinity);
    } catch {
      picture = await captureViewport(browser, tabId, page).catch(() => noScreenshot);
    }
  } else if (page) {
    // Keep what the user is looking at first; stitching can still fail midway.
    const viewport = await captureViewport(browser, tabId, page).catch(() => noScreenshot);
    try {
      picture = await captureFullPage(browser, tabId, page, browser.now());
    } catch {
      picture = viewport;
    }
  }

  const html = page && utf8Length(page.html) <= MAX_HTML_BYTES ? page.html : "";
  if (!html && !picture.screenshot) throw new Error("The page could not be captured.");
  return {
    url: fallback.url,
    title: page?.title.trim() || fallback.title,
    captured_at: capturedAt,
    html,
    ...picture,
    favicon: page?.favicon ?? null,
  };
}
