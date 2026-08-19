import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";

describe("extension artwork", () => {
  it.each([16, 32, 48, 128])("provides a square %d pixel icon", (size) => {
    const path = resolve(import.meta.dirname, "..", "public", "icons", `icon-${size}.png`);
    const icon = PNG.sync.read(readFileSync(path));
    expect(icon.width).toBe(size);
    expect(icon.height).toBe(size);

    const center = (Math.floor(size / 2) * size + Math.floor(size / 2)) * 4;
    expect(icon.data[center]).toBeGreaterThan(200);
    expect(icon.data[center + 1]).toBeGreaterThan(60);
    expect(icon.data[center + 2]).toBeLessThan(80);
    expect(icon.data[center + 3]).toBe(255);
  });
});
