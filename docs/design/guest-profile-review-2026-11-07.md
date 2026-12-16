# Guest profile review — 2026-11-07

## Disposition

**Scoped source verdict: accepted after the bounded fix batch.** Findings 1 and 3 are resolved in source and focused tests. Finding 2 has its source correction in place, with rendered acceptance still pending because the browser is disabled. No remaining source blocker was identified within these three findings. This is not visual acceptance.

The original supplied screenshot remains evidence of the rejected earlier result: a shallow error strip, misleading retry and a close control sharing the content area. The correction preserves the accepted warm-white, mint, navy and Party Nunito profile world.

## Evidence

- Inspected the user screenshot `~/AppData/Local/Temp/codex-clipboard-433812cd-0bc2-4884-8524-c28f8b21606a.png`. It shows «Пользователь не найден», inline «Повторить» and a close button crowded into the same short panel.
- Read `client/DESIGN.md` and the incumbent Impeccable `reference/craft-floor.md`, especially real error states, spacing, touch targets and recovery copy.
- The initial source review traced Alias visitor IDs directly into the profile trigger and every unloaded failure into the same inline error/retry strip. The fix review inspected the changed identity helper, roster integration, profile trigger, load model, MiniProfile branches and scoped styles only.
- `server/src/social/player-profiles.js` now batches real User rows by visitor ID and overwrites each player's `profileUserId` with the canonical account ID or null. Alias and TOD room-state builders use it; the Codenames/Emotional create/join paths and Codenames rejoin hydrate their in-memory players. Their explicit serializers carry the canonical field. Alias and the supplied roster call sites use that field for profile targets.
- `ClickablePlayer.jsx` guards click/context menu/keyboard with `!disabled && Boolean(odlerId)`, removes guest role/tab stop and gates the MiniProfile/MoreMenu openings and full-profile open state. Alias retains its self guard.
- `MiniProfile.jsx` uses a separate `pc-mini-state` for unloaded content. `ProfileSystem.css` reserves 56px above content for the 44px close control at an 8px inset; heading/body/retry occupy separate normal-flow groups. Inline alerts now require an existing profile.
- `social:profile:get` and missing-user branches in `getPublicProfile` supply `PROFILE_NOT_FOUND`; `profileModel.js` makes that terminal and leaves transport/server failures retryable. The unified MiniProfile load function rejects superseded responses using `requestVersion`, invalidated on target cleanup/unmount and incremented for retry.
- Independently ran `node --test test/guest-profiles.test.js` in `server`: **5/5 passed**. These exercise the batch contract, real production ClickablePlayer event handlers, server rendering of the actual Alias Player and the failure-state model. Inspected the added real Socket.IO/SQLite Alias journey assertions for registered/guest DTOs and canonical/absent profile lookups. The implementing agent reports **42/42 total tests** and a passing production build with the existing bundle-size warning; this bounded review did not repeat those completed runs.

## Findings

1. **P1 — Guest identity is treated as profile eligibility: RESOLVED in source and focused tests.** Server-derived `profileUserId` distinguishes an actual User from a guest visitor. Alias passes the canonical ID; guests have no profile trigger semantics or response to pointer/context/keyboard handlers. No registration inference from ID format or supplied profile flag is used. Existing room role labels are preserved.
2. **P2 — The unloaded error is not a composed card state: PARTIAL overall; source correction complete, rendered acceptance pending.** The unloaded state is now a readable heading/body/action composition with reserved close space and a 44px close target. The pink inline strip is limited to action failures with an existing profile. The source addresses the reported collision; computed geometry, narrow-width appearance and the actual visual result remain unverified.
3. **P2 — Recovery is false for terminal absence: RESOLVED in source and focused tests.** Stable `PROFILE_NOT_FOUND` selects «Профиль недоступен» with no retry. Other load failures select «Не удалось загрузить профиль» with separate «Повторить загрузку». Loading is announced; stale load responses are invalidated. Existing-profile action errors remain inline. Live retry recovery has not been browser-tested.

## Brief

The authorized source correction is complete for these three findings. The remaining acceptance step is a rendered check of the unloaded state at desktop and narrow widths, terminal absence, transient retry/recovery and dismissal/focus restoration when browser access becomes available. Do not infer visual approval from the source verdict or broaden this review to unrelated profile/game surfaces.

## Limits

This review changed this report only. The browser remains disabled in Work; no browser or alternate route was used. The new game-network evidence is from the inspected assertions and implementing agent's reported run, while the five focused tests were independently rerun here. Computed geometry, mobile rendering, authenticated browser interaction and live retry/focus behavior were not verified. Final visual acceptance remains pending an enabled browser or fresh user capture. Existing profile features, the editor and the rest of Alias are outside this review. The implementing agent's detector result (94 color/type/radius advisories, zero primary findings) is not treated as rendered evidence or a new audit scope.
