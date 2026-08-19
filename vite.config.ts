import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import { chromiumManifest } from "./manifests/chromium";
import { firefoxManifest } from "./manifests/firefox";

type Target = "firefox" | "chromium";

function extensionFiles(target: Target) {
  return {
    name: "extension-files",
    closeBundle() {
      const output = resolve(import.meta.dirname, "dist", target);
      mkdirSync(resolve(output, "icons"), { recursive: true });
      cpSync(resolve(import.meta.dirname, "public", "icons"), resolve(output, "icons"), {
        recursive: true,
      });
      const manifest = target === "firefox" ? firefoxManifest : chromiumManifest;
      writeFileSync(resolve(output, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    },
  };
}

export default defineConfig(({ mode }) => {
  const target: Target = mode === "firefox" ? "firefox" : "chromium";
  const playground = mode === "playground";
  const input: Record<string, string> = playground
    ? { playground: resolve(import.meta.dirname, "playground.html") }
    : { popup: resolve(import.meta.dirname, "popup.html") };

  return {
    plugins: [vue(), tailwindcss(), ...(playground ? [] : [extensionFiles(target)])],
    base: "./",
    resolve: {
      alias: {
        "@": resolve(import.meta.dirname, "src"),
      },
    },
    build: {
      outDir: playground ? "dist/playground" : `dist/${target}`,
      emptyOutDir: true,
      sourcemap: false,
      rollupOptions: {
        input,
        output: {
          entryFileNames: "assets/[name].js",
          chunkFileNames: "assets/[name].js",
          assetFileNames: "assets/[name].[ext]",
        },
      },
    },
  };
});
