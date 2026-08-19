# Privacy

The extension is designed to send one bookmark to the Local API running on the same computer.

## Data read after clicking the extension

- The active tab title.
- The active tab HTTP or HTTPS URL.

The extension does not read the browser bookmark collection, selected page text, page contents, cookies, or browsing history. Private-window access is disabled.
It is planned that the extension will do the extraction of logged in page content when you save it where heaper could otherwise not generate previews for you.

## Data sent after choosing Save

- The page title and URL.
- The note written in the popup.
- The selected heap ID and the block IDs chosen as tags.
- The Local API token in the authorization header.

Requests are sent only to `127.0.0.1` on the user-selected port. There are no analytics, advertisements, remote fonts, or external services.

## Browser storage

The Local API port, token, last heap, and per-heap default tag IDs are stored in `browser.storage.local`.

An unfinished note and tag choices may be kept temporarily in `browser.storage.session`. Session drafts are removed after a successful save, explicit discard, expiry, or browser restart.

Disconnect removes the saved Local API token.
