# Light account modal

User changes: remove the games-page helper sentence and footer slogan; restyle sign-in on both the home and catalogue pages; show Google and Discord authentication.

`AuthModalRoute` now uses the shared AuthScreen light appearance. The card follows the site's warm-white, mint and navy palette, original coral mark and local fonts. Login and registration retain their existing handlers. Google and Discord are displayed above the email form and point to the existing `/api/auth/google` and `/api/auth/discord` handlers, respecting `VITE_API_URL` when set.

Previously, OAuth controls disappeared whenever configuration was still unknown or unavailable. Both providers now stay visible. An explicit disabled provider response is still respected. The server continues to own all credential, state, email and session checks.

The modal is keyboard contained, closes with Escape and restores focus. Its panel has a bounded scroll area for short phones. Light styling is scoped to the modal; existing standalone auth screens keep their default appearance.

Verification: production build, existing `node --test server/test/oauth.test.js` suite (11 passing tests with upstream mocks), and browser checks for both entry pages, provider URLs, registration mode, focus wrapping, Escape and responsive layout. Live provider login was not attempted: the local configuration endpoint returns HTTP 500 and local server provider credentials are not enabled. No credentials or server authentication rules were modified.

The requested games helper sentence and footer slogan were removed; legal links remain centered.
