# Profile interactions — fresh finish review, 7 November 2026

## 1. Disposition

**Ship.** All three P2 findings are resolved in the single correction batch. The bounded follow-up inspected only those corrections and the seven replacement captures. No further correction or recapture is required for this scope.

## 2. Material findings

- **Resolved — full → mini profile refresh.** `client/src/components/profile/MiniProfile.jsx:187–190` now increments `loadVersion` when the internal full profile closes, invalidating the mini-card load. Root repeated the real-browser flow: two featured achievements → deselect «Мастер слов» → save → close full profile; the mini card immediately showed only «Командный игрок» without a page reload. Current mini captures show that single selected badge, while the earned total correctly remains three.
- **Resolved — achievement text contrast.** `client/src/components/profile/ProfileSocial.css:152`, `:246` and `:259` now use `#53645e`. Independently computed contrast is **5.56:1** on the strip, **5.08:1** on its hover fill and **6.21:1** on warm-white cards. Replacement desktop/mobile achievement captures remain readable and retain the accepted palette.
- **Resolved — progressive achievement metadata.** `server/src/social/profile.js:105–134` now formats every `{value}`/`{target}` occurrence from the earned-level condition and derives progressive rarity with a capped level scale. Invalid JSON/condition data is handled safely. Slug deduplication, highest earned level and showcase order remain intact. The new SQLite regression in `server/test/profile-achievement-showcase.test.js:187` passes, covering repeated placeholders, earned level, capped rarity and malformed conditions.

## 3. Fidelity and UX

The seven current captures preserve mint, warm white, navy and Nunito, the left identity/right board topology, overlapping portrait/status bubble and three primary tabs. Edit/styles sit directly below the name and are immediately discoverable. Actual achievement records have named cards, rarity and dates; synthetic QA descriptions explicitly identify test data. Friend state and message actions are legible. Drag handles and the keyboard hint make game/widget rearrangement discoverable; hiding remains available through the widget picker. Mobile becomes a coherent identity-first scroll surface. Local detector radius/type advisories fit the scoped compact profile vocabulary and do not justify rebuilding it.

## 4. Verification and evidence

Reviewed all seven replacement files in `client/.impeccable/review/profile-interactions/`: `mini-desktop.jpg` and `friend-hover-desktop.jpg` are **1265 × 712**; `board-desktop.jpg` and `achievements-desktop.jpg` are **1280 × 720**; all three mobile files (`mini-mobile.jpg`, `achievements-mobile.jpg`, `full-mobile.jpg`) are **390 × 844**. The smaller desktop mini captures are additional actual browser viewport evidence, not pixel-identical reference comps. Final mobile captures show the correctly targeted home background and normal, unclipped profile layouts. Root measured the full mobile dialog at 354px with equal scrollWidth. The final friend card is pinned; the earlier root hover check established opening without focus stealing.

Independently reran `node --test test/profile-drag.test.js test/profile-reference.test.js test/profile-achievement-showcase.test.js test/profile-social-actions.test.js test/friend-request-lifecycle.test.js` after the batch: **31/31 pass**. The original one-time detector records **0 primary findings and 25 scoped color/type/radius advisories**; it was not rerun. Reviewed drag isolation, pending-save rollback, owner restrictions, showcase validation/transaction, friendship guards and message handoff in the initial pass. Root reports the corrected full suite at **89/89** and a successful production build (26.65s, existing bundle-size warning), plus observed mouse/keyboard persistence, Escape drag cancellation, send/cancel/reject, live other-side acceptance, and opening the real messenger without sending.

## 5. Limits

This reviewer made no browser or account writes; only the review file was authored. Browser interaction results above are attributed to the implementing agent; this pass independently inspected saved renders, source, focused tests and the isolated metadata fixture. Physical touch, assistive technology and cross-browser behavior remain unverified. Synthetic QA achievements do not establish production achievement copy or real-user activity. The context loader also reports an older DESIGN.md sidecar; that unrelated documentation drift was left unchanged.
