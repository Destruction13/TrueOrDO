# Friends and chat overlay — 8 November 2026

The former friends dropdown and separate messenger are consolidated into one compact overlay available during games. The user selected Steam's friends/chat structure within PartyChaos's established light world. Warm white, mint, navy, lilac actions, purple focus and local Party Nunito continue the accepted styling; the global token frontmatter and `.impeccable/design.json` are unchanged.

The 360px desktop directory opens an adjacent chat, with an optional wider state. Phones show one pane with a back action, while minimize and close remain accessible. Friends have presence groups, favorites, search, requests and profile actions; real conversations and clan chat share the directory. Messages retain account/partner drafts, pagination, read cursors, connection feedback and Enter/Shift+Enter input. Current-room invitations reuse the existing game covers and room routes. Toast replies open this same chat.

Primary source is `client/src/components/social/{SocialPanel.jsx,SocialPanel.css,SocialChat.jsx,SocialIntegration.jsx,useSocialDirectory.js,socialModel.js}`, with the provider mounted in `client/src/main.jsx`. Existing `GameInviteCard.jsx`, `NotificationContext.jsx` and `ToastNotification` connect invitation and notification flows. Backend changes in `server/src/social/clans.js` align existing queries/permissions to `owner` and `isOpen` and remove nonexistent `tag` access; Alias and Truth-or-Dare queries in `game:room:validate` (`server/src/index.js`) use their actual room `code` fields. End-to-end room joining was verified for Alias only. No new server capability or production seed data is implied.

## Verification

The implementing agent reports the final `npm run build` passed after both review corrections and toast-container integration, with Vite's existing large-bundle advisory. The focused test suite passed 20/20:

```text
node --test client/src/components/social/socialModel.test.js server/test/social-panel-clans.test.js server/test/friend-request-lifecycle.test.js server/test/profile-social-actions.test.js
```

Browser QA used synthetic accounts, conversations, requests, clans and rooms in an isolated SQLite database through `work/social-panel-qa.cjs`. The implementing agent observed:

- Two-way direct messages, favorites and a draft retained after minimize/reopen.
- An accepted incoming friend request, server search with the corresponding accept action, clan history/message send and a server-backed own-status update.
- An actual Alias invitation validating as available, opening its room route and joining the same room as the second test account; an outgoing invitation reached the other authenticated socket.
- Zero unread incoming messages in the database after visible-message acknowledgement, with no invalid Prisma-query errors or observed social runtime exception.

The [verification log](../../work/social-panel-verification.md) holds the detailed check record. Responsive browser viewports were 1440×900 desktop and 390×844 mobile. Final, visually inspected viewport-only captures are [desktop chat](../../client/.impeccable/review/social/desktop.png) and [desktop friends](../../client/.impeccable/review/social/desktop-friends.png), both 1440×900; [mobile chat](../../client/.impeccable/review/social/mobile.png), 375×812; and [mobile friends](../../client/.impeccable/review/social/mobile-friends.png), 390×844. The selected-chat export emitted the smaller raster. The final friends image uses the exact displayed screenshot bytes on the home page and shows the self header/avatar/status plus minimize/close; it replaces an export that omitted the header. Phone DOM checks also confirmed both controls visible.

## Review and limits

Independent finish review initially requested two fixes: preserve the phone minimize control by hiding the explicitly classified expansion control, and darken input placeholder text. Its follow-up returns `ship` at this two-fix scope: minimize and close are visible in selected/unselected phone states, and placeholder contrast is 4.73:1 in search and 4.83:1 in the composer. No regression from these fixes was observed. The passing build and final captures support this bounded verdict; it does not claim comprehensive whole-surface acceptance.

The detector ran once; local tonal colors, compact typography and radii outside the landing-page token scale were advisory findings. They remain surface-specific. No raster image was generated or downloaded; existing cover assets were reused. Existing App render-time redirect and LandingPage `fetchPriority` console warnings were observed and left outside this task. Physical devices/keyboards, assistive technology, cross-browser behavior and a production multi-user deployment remain unverified. See [the surface brief](../../client/.impeccable/surfaces/src-components-social-socialpanel-jsx.md) for composition and behavior contracts.
