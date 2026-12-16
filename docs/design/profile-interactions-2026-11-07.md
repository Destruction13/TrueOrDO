# Profile interaction extension — 7 November 2026

The requested Discord-like mini/editor access, nickname hover, visible friend/message actions, achievement showcase and cover/widget dragging extend PartyChaos's accepted light mint, warm-white, navy and coral world. Party Dela/Nunito, the shared identity block and the left-identity/right-board composition are retained. This work adds no commerce or schema capability. Global `client/DESIGN.md` and `client/.impeccable/design.json` remain unchanged; historical evidence is retained in the [profile surface brief](../../client/.impeccable/surfaces/src-profile-system.md).

The native Discord mini-profile/editor was inspected read-only after web Discord failed. The call view was restored; no settings or messages were changed.

Current behavior:

- `MiniProfile`, `FullProfileModal`, `ProfilePrimitives`, `ClickablePlayer` and `ProfileScreen` share identity and nearby owner edit/styles actions. Nickname mouse hover opens after 300ms with no focus transfer; a 220ms leave delay bridges the pointer into the card. Click/keyboard activation pins it. Closing an internally opened full profile reloads mini data.
- `ProfileFriendship`/`friendshipModel` render actual send, pending-sent/cancel, pending-received/accept/reject and friends states. Server friendship lifecycle handlers preserve request ownership and cross-acceptance behavior; messaging opens the existing chat.
- `ProfileDrag`, `ProfileBoard` and `boardModel` provide @dnd-kit pointer-handle dragging and Space/Enter → arrows → Space/Enter keyboard reordering. Escape cancels the drag. Collections remain isolated, a shared interaction lock serializes saves, acknowledgements commit order, and failures restore it. Hidden widget settings and game metadata survive hiding/reordering.
- `ProfileAchievements` exposes earned records and an owner showcase of at most six items. The authenticated featured-achievement helper validates ownership and saves selected order atomically. The full profile DTO merges duplicate slugs at the highest earned level and resolves progressive description/rarity while preserving showcase order. `ProfileSocial.css` keeps the compact treatments local and darkens achievement secondary text to `#53645e`.

The implementing agent's live QA used isolated SQLite synthetic A/B accounts on a `127.0.0.1` origin; Daniel's account data was unchanged. Pointer and keyboard cover/widget orders persisted after reload/reopen; achievement selection persisted; Escape cancellation, friend send/cancel/reject and live other-party acceptance were observed. Messaging opened the real chat without sending; nickname hover was observed without stealing focus.

Final evidence lives in `client/.impeccable/review/profile-interactions/`: mini/friend desktop captures are 1265×712, board/achievement desktop captures 1280×720, and all three phone captures 390×844. The phone dialog is 354px wide without horizontal overflow. `friend-hover-desktop.jpg` records the final pinned state; the preceding live run verified hover. These captures supersede the earlier 375×812 mini viewport.

The implementing agent reports 89/89 tests, a passing 1386-module production build (26.65s) with the existing large-bundle warning, and passing `git diff --check`. The single detector run reports 0 primary and 25 scoped color/type/radius advisories; its saved output predates the final contrast correction. No detector rerun is claimed.

The [fresh review](profile-interactions-review-2026-11-07.md) initially returned three P2 findings: stale full-to-mini return data, low-contrast achievement secondary text and raw progressive achievement metadata. Its follow-up returns `ship` for these three resolved findings, with 31/31 focused tests independently passing. This is a bounded verdict, not whole-surface acceptance. Physical touch, assistive technology and cross-browser behavior remain unverified.

Daniel's `/profile` was restored in the user-facing tab and captured read-only as `client/.impeccable/review/profile-interactions/daniel-final.jpg` at 1280×720. No Daniel account data was written. The isolated QA tab was closed and its helper stopped.
