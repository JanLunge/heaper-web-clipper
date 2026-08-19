# Contributing

Thank you for helping improve the web clipper. Keep changes focused and easy to review.

## Setup

```sh
bun install --frozen-lockfile
bun run icons
bun run dev:ui
```

Use `bun run mock` when testing the packaged extension. No account, secret, or server is needed for testing.

## Pull requests

- try and make your change validatable via tests.
- Update the API contract, fixtures, mock, and tests together when the request shape changes.
- Include a current popup screenshot if you change things visually.
- Test keyboard use, reduced motion, long titles, many tags, empty data, and errors when those states are affected.
- Check both Firefox and Chromium when browser behavior changes.
- Explain why each new dependency is needed.
- Prefer short comments that explain why, not comments that narrate the code.

Run `bun run check` before requesting review.
