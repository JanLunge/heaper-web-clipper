import { describe, expect, it } from "vitest";
import { capturePage, type CaptureBrowser, type PageSnapshot, type Picture } from "@/capture/pageCapture";
import { CAPTURE_INTERVAL_MS, planScreenshot, scrollPositions, ulid } from "@/capture/plan";

const page = (extra: Partial<PageSnapshot> = {}): PageSnapshot => ({
  url: "https://example.com/a",
  title: " Rendered title ",
  html: "<!DOCTYPE html><html><body>hello</body></html>",
  favicon: { url: "https://example.com/favicon.ico", data: "AAAA" },
  pageWidth: 1200,
  pageHeight: 2000,
  viewportWidth: 1200,
  clientWidth: 1200,
  viewportHeight: 800,
  devicePixelRatio: 2,
  scrollX: 0,
  scrollY: 340,
  ...extra,
});

type Draw = number[];

function fakeBrowser(snapshot: PageSnapshot | Error, options: { firefox?: boolean; failVisibleAfter?: number; encodedBytes?: number; scrollLocked?: boolean } = {}) {
  let clock = 0;
  let scroll = 0;
  let visibleShots = 0;
  const log: string[] = [];
  const shotTimes: number[] = [];
  const draws: Draw[] = [];
  const surfaces: Array<[number, number]> = [];
  const browser: CaptureBrowser = {
    readPage: async () => {
      if (snapshot instanceof Error) throw snapshot;
      return snapshot;
    },
    scrollTo: async (_tab, y) => {
      const max = (snapshot as PageSnapshot).pageHeight - (snapshot as PageSnapshot).viewportHeight;
      scroll = options.scrollLocked ? 0 : Math.min(y, max);
      log.push(`scroll ${y}`);
      return scroll;
    },
    hideFloating: async () => { log.push("hide"); },
    restore: async (_tab, x, y) => { log.push(`restore ${x},${y}`); },
    captureVisible: async () => {
      visibleShots++;
      if (options.failVisibleAfter !== undefined && visibleShots > options.failVisibleAfter) throw new Error("quota");
      shotTimes.push(clock);
      const s = snapshot as PageSnapshot;
      return { width: s.viewportWidth * s.devicePixelRatio, height: s.viewportHeight * s.devicePixelRatio } satisfies Picture;
    },
    captureRect: options.firefox
      ? async (_tab, rect, scale) => ({ width: Math.round(rect.width * scale), height: Math.round(rect.height * scale) })
      : undefined,
    surface: (width, height) => {
      surfaces.push([width, height]);
      return {
        draw: (_picture, ...rest) => { draws.push(rest); },
        encode: async () => ({ data: "UklGRg==", bytes: options.encodedBytes ?? 1000 }),
      };
    },
    sleep: async (ms) => { clock += ms; },
    now: () => clock,
  };
  return { browser, log, shotTimes, draws, surfaces };
}

describe("planScreenshot", () => {
  it("keeps the device resolution when it fits", () => {
    const plan = planScreenshot(1200, 2000, 2);
    expect(plan.info).toEqual({ width: 2400, height: 4000, scale: 1, original_width: 2400, original_height: 4000, truncated: false });
  });

  it("stops at 30,000 CSS pixels and stays inside Heaper's and WebP's image limits", () => {
    const plan = planScreenshot(1440, 90_000, 2);
    expect(plan.cssHeight).toBe(30_000);
    expect(plan.info.truncated).toBe(true);
    expect(plan.info.width).toBeLessThanOrEqual(4096);
    expect(plan.info.height).toBeLessThanOrEqual(16_383);
    expect(plan.info.width * plan.info.height).toBeLessThanOrEqual(40_000_000);
    expect(plan.info.original_height).toBe(180_000);
    expect(plan.info.scale).toBeLessThanOrEqual(1);
  });

  it("scales a page taller than WebP allows instead of letting the encoder cut it", () => {
    // tagesschau.de at 1392 CSS px wide: 20,005 px tall.
    const plan = planScreenshot(1392, 20_005, 1);
    expect(plan.cssHeight).toBe(20_005);
    expect(plan.info.truncated).toBe(false);
    expect(plan.info.height).toBe(16_383);
    expect(plan.info.width).toBe(Math.floor(1392 * (16_383 / 20_005)));
  });

  it("covers the page one viewport at a time", () => {
    expect(scrollPositions(2000, 800)).toEqual([0, 800, 1600]);
    expect(scrollPositions(500, 800)).toEqual([0]);
  });
});

describe("ulid", () => {
  it("makes Crockford ULIDs", () => {
    const id = ulid(1_766_000_000_000, (bytes) => bytes.fill(7));
    expect(id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(id.slice(10)).toBe("7".repeat(16));
    expect(ulid(1_766_000_000_001) > ulid(1_766_000_000_000)).toBe(true);
  });
});

describe("capturePage", () => {
  it("uses Firefox's full-page capture in one shot", async () => {
    const fake = fakeBrowser(page(), { firefox: true });
    const result = await capturePage(fake.browser, 1, { url: "https://example.com/a", title: "Tab" });
    expect(result).toMatchObject({
      url: "https://example.com/a",
      title: "Rendered title",
      screenshot: "UklGRg==",
      screenshot_scope: "full_page",
      favicon: { url: "https://example.com/favicon.ico", data: "AAAA" },
    });
    expect(result.html).toContain("hello");
    expect(fake.surfaces).toEqual([[2400, 4000]]);
    expect(fake.log).toEqual([]);
  });

  it("stitches Chromium tiles at most twice a second and restores the page", async () => {
    const fake = fakeBrowser(page());
    const result = await capturePage(fake.browser, 1, { url: "https://example.com/a", title: "Tab" });
    expect(result.screenshot_scope).toBe("full_page");
    expect(result.screenshot_info).toMatchObject({ width: 2400, height: 4000, truncated: false });
    expect(fake.log).toEqual(["scroll 0", "hide", "scroll 800", "scroll 1600", "restore 0,340"]);
    for (let index = 1; index < fake.shotTimes.length; index++) {
      expect(fake.shotTimes[index] - fake.shotTimes[index - 1]).toBeGreaterThanOrEqual(CAPTURE_INTERVAL_MS);
    }
    // The last tile is clamped at the bottom: only its new part is drawn.
    // draw args: sx, sy, sw, sh, dx, dy, dw, dh
    // The first draw is the visible-area fallback; the last tile is clamped at
    // the bottom, so only its new part is drawn.
    const tiles = fake.draws.slice(1);
    expect(tiles.map((draw) => [draw[5], draw[7]])).toEqual([[0, 1600], [1600, 1600], [3200, 800]]);
    expect(tiles[2][1]).toBe(800);
  });

  it("leaves the scrollbar out of Chromium tiles", async () => {
    const fake = fakeBrowser(page({ viewportWidth: 1215, clientWidth: 1200 }));
    const result = await capturePage(fake.browser, 1, { url: "https://example.com/a", title: "Tab" });
    expect(result.screenshot_info).toMatchObject({ width: 2400, height: 4000 });
    // draw args: sx, sy, sw, sh, dx, dy, dw, dh. The source stops before the scrollbar.
    for (const draw of fake.draws) expect([draw[2], draw[6]]).toEqual([2400, 2400]);
  });

  it("falls back to the visible area when stitching fails", async () => {
    const fake = fakeBrowser(page(), { failVisibleAfter: 3 });
    const result = await capturePage(fake.browser, 1, { url: "https://example.com/a", title: "Tab" });
    expect(fake.log.at(-1)).toBe("restore 0,340");
    expect(result.screenshot_scope).toBe("viewport");
    expect(result.screenshot_info).toMatchObject({ width: 2400, height: 1600 });
  });

  it("keeps the visible area when the page does not scroll", async () => {
    // theguardian.com behind its consent dialog: scrolling is locked at the top.
    const fake = fakeBrowser(page(), { scrollLocked: true });
    const result = await capturePage(fake.browser, 1, { url: "https://example.com/a", title: "Tab" });
    expect(result.screenshot_scope).toBe("viewport");
    expect(result.screenshot_info).toMatchObject({ width: 2400, height: 1600 });
    expect(fake.log.at(-1)).toBe("restore 0,340");
  });

  it("keeps the page without a screenshot when no picture fits", async () => {
    const fake = fakeBrowser(page(), { firefox: true, encodedBytes: 17 << 20 });
    const result = await capturePage(fake.browser, 1, { url: "https://example.com/a", title: "Tab" });
    expect(result.screenshot).toBe("");
    expect(result.screenshot_scope).toBe("");
    expect(result.html).toContain("hello");
  });

  it("leaves out HTML above 4 MiB and fails when nothing could be captured", async () => {
    const big = fakeBrowser(page({ html: "x".repeat((4 << 20) + 1) }), { firefox: true });
    expect((await capturePage(big.browser, 1, { url: "u", title: "t" })).html).toBe("");
    const blocked = fakeBrowser(new Error("Cannot access contents of the page"));
    await expect(capturePage(blocked.browser, 1, { url: "u", title: "t" })).rejects.toThrow();
  });
});
