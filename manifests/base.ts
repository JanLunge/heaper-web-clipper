import type { ExtensionManifest } from "./types";

const icons = {
  "16": "icons/icon-16.png",
  "32": "icons/icon-32.png",
  "48": "icons/icon-48.png",
  "128": "icons/icon-128.png",
};

export const baseManifest: ExtensionManifest = {
  manifest_version: 3,
  name: "Heaper Web Clipper",
  version: "0.1.0",
  description: "Save the current page to Heaper",
  permissions: ["activeTab", "scripting", "storage"],
  host_permissions: ["http://127.0.0.1/*"],
  incognito: "not_allowed",
  action: {
    default_popup: "popup.html",
    default_icon: icons,
  },
  icons,
  content_security_policy: {
    extension_pages:
      "script-src 'self'; object-src 'none'; connect-src 'self' http://127.0.0.1:*",
  },
};

