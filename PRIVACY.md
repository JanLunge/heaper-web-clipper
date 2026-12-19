# Privacy

The extension is designed to send one bookmark to the Local API running on the same computer.

## Data read after clicking the extension

- The active tab title.
- The active tab HTTP or HTTPS URL.

## Data read after choosing Save

Only with a Heaper Desktop app that supports page captures, and only for the tab being saved:

- A screenshot of the whole page as it is shown, including content you see because you are signed in.
- The page's HTML as currently shown (the DOM), and its icon. The icon is requested from the site with your browser session.

The page is scrolled to take the screenshot and returned to where it was. The extension does not read the browser bookmark collection, cookies, or browsing history, and never reads a page you did not save. Private-window access is disabled.

## Data sent after choosing Save

- The page title and URL.
- The page capture described above, when it was taken. Heaper Desktop keeps it on your computer until it has uploaded it to the server of the chosen heap. Heaps without a server do not receive it.
- The note written in the popup.
- The selected heap ID and the block IDs chosen as tags.
- The Local API token in the authorization header.

Requests are sent only to `127.0.0.1` on the user-selected port. There are no analytics, advertisements, remote fonts, or external services.

## Browser storage

The Local API port, token, last heap, and per-heap default tag IDs are stored in `browser.storage.local`.

An unfinished note and tag choices may be kept temporarily in `browser.storage.session`. Session drafts are removed after a successful save, explicit discard, expiry, or browser restart.

Disconnect removes the saved Local API token.
