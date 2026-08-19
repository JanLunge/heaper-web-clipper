# Releasing

1. Run `bun install --frozen-lockfile` from a clean clone.
2. Run `bun run icons` and `bun run check`.
3. Confirm the version agrees in `package.json` and both generated manifests.
4. Inspect both `dist/firefox` and `dist/chromium` for source maps, mock files, remote assets, and unexpected permissions.
5. Test the Firefox build in a clean profile and the maintainer's Firefox-based browser.
6. Test the Chromium build in a clean profile.
7. Test both builds against a supported Heaper Desktop Local API.
8. Confirm Firefox data-use declarations and the loopback content security policy with AMO validation.
9. Submit the Firefox source archive and package to AMO, then test the exact signed XPI.
10. Submit the exact Chromium package to its store and test the installed result.

Keep store upload and signing manual until the release volume justifies protected automation.
