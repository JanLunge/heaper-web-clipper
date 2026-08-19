import { baseManifest } from "./base";
import type { ExtensionManifest } from "./types";

export const firefoxManifest: ExtensionManifest = {
  ...structuredClone(baseManifest),
  browser_specific_settings: {
    gecko: {
      id: "web-clipper@heaper.de",
      strict_min_version: "140.0",
      data_collection_permissions: {
        required: [
          "authenticationInfo",
          "browsingActivity",
          "websiteContent",
          "personalCommunications",
        ],
      },
    },
    gecko_android: {
      strict_min_version: "142.0",
    },
  },
};
