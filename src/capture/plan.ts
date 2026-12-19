// Pure sizing rules for a page capture. They stay inside what Heaper accepts
// for a bookmark screenshot (PNG or WebP, at most 4096 px wide, 30,000 px tall,
// 40 megapixels and 16 MiB) and inside WebP itself, which stops at 16,383 px:
// browsers silently cut a taller canvas when they encode it.

export const MAX_CAPTURE_CSS_HEIGHT = 30_000;
export const MAX_IMAGE_WIDTH = 4096;
export const MAX_IMAGE_HEIGHT = 16_383;
export const MAX_IMAGE_PIXELS = 40_000_000;
export const MAX_SCREENSHOT_BYTES = 16 << 20;
export const MAX_HTML_BYTES = 4 << 20;
export const MAX_FAVICON_BYTES = 256 << 10;
/** Chromium allows two visible-tab captures per second. */
export const CAPTURE_INTERVAL_MS = 550;

export interface ScreenshotInfo {
  width: number;
  height: number;
  scale: number;
  original_width: number;
  original_height: number;
  truncated: boolean;
}

export interface ScreenshotPlan {
  /** CSS pixels of the page that are captured. */
  cssWidth: number;
  cssHeight: number;
  /** Output pixels per CSS pixel. */
  scale: number;
  info: ScreenshotInfo;
}

/** How much of a page to capture and at what scale. */
export function planScreenshot(cssWidth: number, pageCssHeight: number, devicePixelRatio: number): ScreenshotPlan {
  const width = Math.max(1, Math.round(cssWidth));
  const pageHeight = Math.max(1, Math.round(pageCssHeight));
  const cssHeight = Math.min(pageHeight, MAX_CAPTURE_CSS_HEIGHT);
  const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const scale = Math.min(
    ratio,
    MAX_IMAGE_WIDTH / width,
    MAX_IMAGE_HEIGHT / cssHeight,
    Math.sqrt(MAX_IMAGE_PIXELS / (width * cssHeight)),
  );
  const outWidth = Math.max(1, Math.floor(width * scale));
  const outHeight = Math.max(1, Math.floor(cssHeight * scale));
  const originalWidth = Math.max(outWidth, Math.round(width * ratio));
  const originalHeight = Math.max(outHeight, Math.round(pageHeight * ratio));
  return {
    cssWidth: width,
    cssHeight,
    scale,
    info: {
      width: outWidth,
      height: outHeight,
      scale: Math.min(1, outWidth / originalWidth),
      original_width: originalWidth,
      original_height: originalHeight,
      truncated: cssHeight < pageHeight,
    },
  };
}

/** Scroll positions that cover [0, height) one viewport at a time. */
export function scrollPositions(cssHeight: number, viewportHeight: number): number[] {
  const step = Math.max(1, Math.floor(viewportHeight));
  const positions: number[] = [];
  for (let y = 0; y < cssHeight; y += step) positions.push(y);
  return positions.length ? positions : [0];
}

export function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** A ULID, so a retried upload is recognized as the same capture. */
export function ulid(now = Date.now(), random: (bytes: Uint8Array) => Uint8Array = (bytes) => crypto.getRandomValues(bytes)): string {
  let time = "";
  let remaining = Math.floor(now);
  for (let index = 0; index < 10; index++) {
    time = CROCKFORD[remaining % 32] + time;
    remaining = Math.floor(remaining / 32);
  }
  const bytes = random(new Uint8Array(16));
  let tail = "";
  for (let index = 0; index < 16; index++) tail += CROCKFORD[bytes[index] % 32];
  return time + tail;
}
