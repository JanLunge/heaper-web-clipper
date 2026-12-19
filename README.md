# Heaper Web Clipper

[![Heaper Web Clipper](artwork/og-image.png)](artwork/og-image.png)

Save the current web page to Heaper as a block. Choose a heap, apply tag blocks, and add a short note before saving.

It requires Heaper Desktop with the Local API enabled.

## What it saves

- The current page title and HTTP or HTTPS URL.
- An optional note as Heaper rich text.
- Selected blocks as tag relations.
- Per-heap default tag preferences in extension storage.

- With a Heaper Desktop app that supports it: a copy of the page exactly as your browser shows it, with your session and sign-ins. That is a full-page screenshot, the page's HTML and its icon. Heaper keeps it as a capture of the bookmark, so pages that block Heaper's server still get a preview and a reader view. With older desktop apps the clipper saves only the link, as before.

It reads the page only when you press Save, and only the tab you saved. It does not read browser bookmarks, cookies, browsing history, or private-window tabs.

### How the full-page screenshot is taken

- Firefox captures the whole page in one shot.
- Chromium scrolls through the page and stitches the shots, at most two per second (the browser's limit) and up to 30,000 px. Fixed and sticky elements such as headers are hidden after the first shot so they appear once. Your scroll position is restored afterwards. If stitching fails, the visible part is kept.

## Preview

<a href="artwork/screenshots/editor-dark.png">
  <img src="artwork/screenshots/editor-dark.png" alt="Heaper Web Clipper bookmark editor in dark mode" width="400">
</a>

## Develop locally

Requirements:

- Bun 1.3 or newer.
- Firefox 140 or newer, or a current Chromium browser.

```sh
bun install --frozen-lockfile
bun run icons
bun run dev:ui
```

Open `http://127.0.0.1:5173/playground.html` for the component playground.

The extension artwork lives at `artwork/heaper-app-logo.png`. Run `bun run icons` after replacing it to regenerate every browser icon size.

To test the real extension without Heaper Desktop:

```sh
bun run mock
bun run build:firefox
# or
bun run build:chromium
```

The mock uses port `19532` and the token `dev-token`. Its demo page is `http://127.0.0.1:19532/demo`.
Set `MOCK_API_PORT` only when testing the mock itself on another port. Packaged extensions always connect to the port entered in the connection form.

- Firefox: load `dist/firefox/manifest.json` as a temporary extension from `about:debugging`.
- Chromium: load `dist/chromium` as an unpacked extension.

## Check a change

```sh
bun run check
```

The build creates separate Firefox and Chromium directories from the same Vue source. The extension requests only `activeTab`, `scripting`, `storage`, and access to `http://127.0.0.1/*`. `scripting` with `activeTab` lets it read the tab you saved, and only that tab, after you click the extension.

See [CONTRIBUTING.md](CONTRIBUTING.md), [PRIVACY.md](PRIVACY.md), and [contract/local-api-v2.md](contract/local-api-v2.md).
