import { describe, expect, it } from "vitest";
import { chromiumManifest } from "../manifests/chromium";
import { firefoxManifest } from "../manifests/firefox";

describe("extension manifests", () => {
  it.each([
    ["Chromium", chromiumManifest],
    ["Firefox", firefoxManifest],
  ])("keeps %s permissions narrow", (_target, manifest) => {
    expect(manifest.permissions).toEqual(["activeTab", "scripting", "storage"]);
    expect(manifest.host_permissions).toEqual(["http://127.0.0.1/*"]);
    expect(manifest).not.toHaveProperty("content_scripts");
    expect("background" in manifest).toBe(false);
  });

  it("declares Firefox compatibility and data categories", () => {
    expect(firefoxManifest.browser_specific_settings?.gecko?.strict_min_version).toBe("140.0");
    expect(firefoxManifest.browser_specific_settings?.gecko_android?.strict_min_version).toBe("142.0");
    expect(firefoxManifest.browser_specific_settings?.gecko?.data_collection_permissions?.required)
      .toEqual([
        "authenticationInfo",
        "browsingActivity",
        "websiteContent",
        "personalCommunications",
      ]);
  });
});
