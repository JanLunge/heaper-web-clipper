import { describe, expect, it } from "vitest";

const sourceFiles = import.meta.glob("../src/**/*.{ts,vue}", {
  eager: true,
  import: "default",
  query: "?raw",
}) as Record<string, string>;

describe("popup source", () => {
  it("does not inject HTML", () => {
    for (const [path, source] of Object.entries(sourceFiles)) {
      expect(source, path).not.toMatch(/\bv-html\b|\.innerHTML\b/);
    }
  });
});
