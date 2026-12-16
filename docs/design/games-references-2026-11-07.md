# Light games catalogue — 2026-11-07

User brief: fully redesign `/games` in the accepted light home-page style and apply ideas from real visual references. Implementation is an extension of the established PartyChaos world, with the existing code-led build preference.

## References inspected

- [Poki](https://poki.com/): inspected the live desktop catalogue. Borrowed the principle of browsing games visually and making each cover an immediate route to play. Adapted the dense tile wall to four named games with descriptions and readable actions.
- [Big Potato Games](https://bigpotato.com/), redirected during inspection to [Big Potato Germany](https://bigpotatogames.de/): inspected the live game publisher homepage and its game-finder navigation. Borrowed the friendly illustrated party-game presentation and the idea of helping a group choose. Translated it into a mint PartyChaos shelf and local mood/random controls. No commercial claims or store UI were imported.
- Local visual authority: `client/src/pages/LandingPage.jsx`, `LandingPage.css`, `client/DESIGN.md`, the coral `party-mark.svg` and original `party-table-wide.webp`. Preserved the mint/white/navy family and self-hosted Dela/Nunito fonts.

## Applied design

- White rounded navigation and mint background; dark shader and neon card styling removed from this route.
- Four landscape game cards, two columns on desktop and one on phones. Original generated character artwork is stored as one 2×2 WebP atlas (~100 KB total).
- Four working mood filters and an actual catalogue count.
- Random selection respects the active filter, avoids repeating the previous choice when alternatives exist, highlights the result and offers a direct game link.
- Rule summaries expand in the relevant card. All four existing game routes remain launch targets.
- Keyboard focus, meaningful link names, reduced-motion handling and empty/unavailable states.
- The existing radio occupies a reserved header slot, using a React ref and `LofiPlayerContext` dock target with `createPortal`. The target clears on route unmount so the original floating placement returns elsewhere. Its panel opens below the header without covering catalogue cards.

## Asset provenance

Built-in imagegen produced the atlas using `party-table-wide.webp` only as the style/character reference. Source generation: `exec-37b45f8f-724c-4c2b-a358-59189aa0fcdd.png`. The shipping file is `client/public/illustrations/games/party-games-atlas.webp`, encoded with sharp at quality 88 without creative pixel changes. Exact prompt: `client/.impeccable/assets/games-atlas.prompt.txt`; shipping provenance sidecar: `party-games-atlas.webp.json`. Provenance scan: one raster, zero missing.

## Verification

`npm run build` passes. The project continues to emit an existing global CSS closing-brace warning and warnings for unrelated large game bundles.

Browser checks: mood filters (all: four; challenge: one; words: two; emotions: one), rules expansion, random selection and reroll, filter reset, four route targets, home entry, login-modal background routing and Alias navigation. Actual multiplayer sessions and authenticated social appearance were not exercised; the backend was not started.

Full-page screenshots and measured overflow checks at 1440, 1101, 390 and 320 pixels are stored under `client/.impeccable/review/games/`. All show four cards and no horizontal overflow. A 320-pixel random result with expanded Emotional rules also has no overflow. Keyboard focus is a 3-pixel purple outline with 5-pixel offset. Emulated reduced motion disables the dice animation.

The final captures replace the earlier floating-radio screenshots. `screen-checks.json` now records `docked: true` and `radioOverlapsCards: false` at every checked width. A fresh direct `/games` load docks the player, visiting home restores its original fixed placement, and returning to the catalogue reattaches it. At 320px the open radio panel is 280px wide, from 13px to 293px, inside the viewport. These checks verify placement, not audio-stream availability or authenticated social states.

Catalogue tokens, type/layout roles, card/filter/random states, atlas provenance and verification limits are merged into `client/DESIGN.md` and the existing schema-2 `client/.impeccable/design.json`. The accepted home rules, title/action gradients and original character scene remain intact.

Independent finish review: `client/.impeccable/review/games/verdict.md`.

## Subsequent user revision

The user explicitly removed the mood toolbar/count, random picker, introductory sentence and radio from this screen. The catalogue now shows its heading directly above all four illustrated cards, with play/rules actions preserved. Radio is unavailable on /games and on modal routes over that screen, and retains its existing behavior elsewhere. Current captures use the simplified-desktop/mobile filenames. Earlier feature and review records above describe the initial version.
