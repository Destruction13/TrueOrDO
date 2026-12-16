---
version: 1
slug: "src-pages-landingpage-jsx"
primary_target: "src/pages/LandingPage.jsx"
related_targets: ["src/pages/LandingPage.css","src/RoutesRoot.jsx","src/data/games.js"]
---

# Landing page and games disclosure

Scope: preserve the accepted light illustrated home page at `/`, its header, character scene and self-hosted fonts. The user explicitly rejected the dark replacement and clarified the two distinct game-entry actions on 2026-11-07. Keep the name PartyChaos. Code-first delivery remains confirmed.

## Direction contract

**THESIS:** Preserve the light illustrated setting; place PartyChaos beside the header logo and the selected playful headline in the hero, retaining the compact games menu.

**OWN-WORLD:** The accepted mint/off-white canvas, white rounded header, navy text and original ensemble stay. Keep the small badge in that world, set the selected headline in Party Dela with the animated deep gradient and retain the matching pastel gradient action. The badge and shifting gradient are explicitly requested and override generic skill defaults.

**STORY:** «Все игры» is a disclosure button: it expands the header with compact, clearly separated name blocks. «Выбрать игру» is a navigation link to the separate existing `/games` screen. They must not share an open-menu handler or replace the hero with a catalogue.

**FIRST VIEWPORT:** White header with coral logo and PartyChaos wordmark, all-games control and account entry. Centered badge, gradient «Нормально посидеть / не получится.» and choose-game button; original scene below. Opening the header reveals four small game blocks per desktop row (two on phones) while the home remains behind it. More entries add rows within a bounded scrollable panel. No giant cards or descriptive paragraph.

**FORM:** A precise user-directed refinement/restoration of the accepted illustrated world, with Apple's observed expandable global navigation as the interaction reference. Code-first, no UI comp round. Quality references are `.impeccable/review/previous-illustrated-home.jpg` and `apple-menu-reference.jpg`. The earlier unrequested dark change is not visual authority.

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Preserve profile/social/legal behavior, existing game routes and lazy loading. Existing image assets retain their provenance. Menu supports click, Escape, outside dismissal, keyboard focus and reduced motion; blur is desktop-only and active only while the disclosure is open. Verify desktop and phone, distinct all-games/choose-game behavior, compact item size, four-column desktop layout and production build.

Latest user refinements: compact menu blocks use a 48px minimum height with reduced padding; wrapping may increase a row. The user chose «Название в шапке» from the three comparison mockups on 2026-11-07: the top-left home link restores PartyChaos beside the existing coral PartyMark symbol, with a 44px minimum hit area. The central headline is «Нормально посидеть не получится.», with a deliberate break after «посидеть» and additional wrapping permitted on narrow phones. This supersedes the previous icon-only header request. A future logo redesign is not part of this task.

Verification for this refinement: production build passed; 1440×960 desktop screenshot and menu behavior were inspected, with four 325px columns, no horizontal overflow, `/games` CTA href and paused headline animation while the menu is open. Source review identified signed-in header wrapping at 320px; the ≤360px breakpoint now uses a 22px mark, 8px row padding and 6px row/account gaps so the full row fits the measured font metrics. Further mobile/browser checks stopped because local browser use was disabled in Work settings; this narrow correction is source-verified only, and mobile and authenticated appearance remain visually unverified for this refinement.
