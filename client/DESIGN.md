---
name: "PartyChaos"
description: "An original illustrated gathering for choosing games with friends."
colors:
  mint-sky: "#e8f7f1"
  navy-ink: "#263147"
  coral: "#ff7868"
  focus-purple: "#7144b4"
  menu-fill: "#f0f6f1"
  menu-border: "#d8e5dc"
  menu-hover: "#e5f0e7"
  menu-hover-border: "#bccfbe"
  warm-white: "#fffefa"
  muted-green: "#4a625c"
  catalogue-peach: "#fbe4dc"
  catalogue-peach-ink: "#814637"
  catalogue-butter: "#fbefc4"
  catalogue-butter-ink: "#725c23"
  catalogue-lilac: "#e9e0f5"
  catalogue-lilac-ink: "#66458a"
  catalogue-blue: "#ddedf5"
  catalogue-blue-ink: "#3e617a"
  catalogue-copy: "#53605c"
typography:
  display:
    fontFamily: '"Party Dela", sans-serif'
    fontSize: "clamp(26px, 4.8vw, 56px)"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  brand:
    fontFamily: '"Party Dela", sans-serif'
    fontSize: "22px"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.035em"
  game-name:
    fontFamily: '"Party Nunito", sans-serif'
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.3
  action:
    fontFamily: '"Party Nunito", sans-serif'
    fontSize: "18px"
    fontWeight: 800
    lineHeight: 1.5
  label:
    fontFamily: '"Party Nunito", sans-serif'
    fontSize: "15px"
    fontWeight: 800
    lineHeight: 1.4
  badge:
    fontFamily: '"Party Nunito", sans-serif'
    fontSize: "13px"
    fontWeight: 700
    lineHeight: 1.5
  caption:
    fontFamily: '"Party Nunito", sans-serif'
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
  catalogue-headline:
    fontFamily: '"Party Dela", sans-serif'
    fontSize: "clamp(30px, 3.5vw, 48px)"
    fontWeight: 400
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  catalogue-title:
    fontFamily: '"Party Nunito", sans-serif'
    fontSize: "clamp(19px, 1.65vw, 24px)"
    fontWeight: 800
    lineHeight: 1.22
    letterSpacing: "-0.02em"
  catalogue-body:
    fontFamily: '"Party Nunito", sans-serif'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.55
  catalogue-control:
    fontFamily: '"Party Nunito", sans-serif'
    fontSize: "14px"
    fontWeight: 800
rounded:
  control: "12px"
  action: "16px"
  header: "20px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  xxl: "32px"
components:
  button-primary:
    textColor: "{colors.navy-ink}"
    typography: "{typography.action}"
    rounded: "{rounded.action}"
    padding: "14px 26px"
  button-login:
    backgroundColor: "{colors.navy-ink}"
    textColor: "{colors.warm-white}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "10px 22px"
  navigation:
    backgroundColor: "{colors.warm-white}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.header}"
    padding: "12px 20px"
  game-menu-item:
    backgroundColor: "{colors.menu-fill}"
    textColor: "{colors.navy-ink}"
    typography: "{typography.game-name}"
    rounded: "{rounded.control}"
    padding: "8px 14px"
  hero-badge:
    backgroundColor: "{colors.warm-white}"
    textColor: "{colors.muted-green}"
    typography: "{typography.badge}"
    padding: "7px 16px"
  legal-link:
    textColor: "{colors.muted-green}"
    typography: "{typography.caption}"
  catalogue-card:
    backgroundColor: "{colors.warm-white}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.action}"
  catalogue-play:
    backgroundColor: "{colors.catalogue-peach}"
    textColor: "{colors.navy-ink}"
    typography: "{typography.catalogue-control}"
    rounded: "{rounded.control}"
    padding: "10px 15px"
---

# Design System: PartyChaos

## Overview

**Creative North Star: "Friends around the game table"**

A cheerful illustrated gathering carries the personality. Original, expressive characters sit around one game table; the interface gives them a pale mint setting, confident navy lettering and warm white surfaces. This preserves the user's accepted light PartyChaos artwork and its original reference adaptation.

The interface is light and open. PartyChaos sits beside the coral mark in the header; the user-selected two-line hero «Нормально посидеть / не получится.» uses Party Dela, the deeper purple shifting title gradient and a matching pastel action. The small «Мини-игры для компании» badge and shifting gradients remain user-pinned refinements of this accepted world. The illustration remains still; navigation expands inside the white header.

The `/games` catalogue extends this same world with illustrated landscape game boxes. Mint, warm white, navy, the coral mark and the local type families carry across; peach, butter, lilac and blue distinguish each game's artwork and play action. The catalogue uses solid text and restrained state motion. Its composition and controls are recorded in `.impeccable/surfaces/src-pages-gamespage-jsx.md`; this extension leaves the accepted home-page composition and gradients in place.

**Key Characteristics:**
- Original character illustration as the main expressive material.
- Mint canvas, navy text, warm white header and pastel gradient action.
- Party Dela for the selected headline and header wordmark; Party Nunito for readable controls.
- Compact game-name blocks within an expandable header.
- Still artwork, gently shifting gradients and reduced-motion support.
- An illustrated game shelf with full names, separate play/rules actions and pastel game identities.

This records the current home-page world from `src/pages/LandingPage.css` and `src/pages/LandingPage.jsx`, with routes and shared catalogue checked in `src/RoutesRoot.jsx` and `src/data/games.js`. The shared profile menu, full profile, `/profile` editor and global friends/chat overlay now extend this light world; remaining game surfaces keep their own styling except for the documented Alias extension. The current desktop (1440px) capture is `.impeccable/review/selected-layout-desktop.jpg`; the production build passed. Current mobile visual checks stopped because the local browser was disabled in Work settings, so earlier mobile snapshots are not current evidence. Signed-in controls are preserved in source; an authenticated appearance, physical-device behavior and field Core Web Vitals were not verified by this documentation pass.

Catalogue evidence comes from `src/pages/GamesPage.jsx`, `GamesPage.css`, `src/data/games.js` and route-specific radio suppression in `src/components/ui/LofiPlayer.jsx`. The latest user revision removes mood filters/counts, random choice, introductory copy and radio from this screen. Current captures are `.impeccable/review/games/simplified-desktop.jpg` and `simplified-mobile.jpg`. Rule disclosures and existing game routes remain. Authenticated social appearance, physical devices and multiplayer/backend behavior remain unverified.

Alias uses its own dark V11 art direction across entry, lobby, timed play, review and results. The owner approved the brushed steel frames, separate crest and red accents on 24 November 2026. The [Alias surface brief](.impeccable/surfaces/src-pages-aliaspage-jsx.md) records the direction. The [QA report](../docs/alias-redesign/QA_REPORT.md) links to the playable build and browser captures.

## Colors

The palette is airy and friendly, with dark text providing clarity and the original character artwork carrying the broader yellow, lilac and turquoise range. Frontmatter values are normative.

### Primary

- **Focus Purple:** visible keyboard focus, menu hover and the headline fallback text.
- **Coral:** the original character-shaped brand mark.
- **Pastel Action Gradient:** the choose-game action uses `linear-gradient(110deg, #ff9cde 0%, #b9a2ff 32%, #a9bfff 58%, #ffc2a3 80%, #ff9cde 100%)`.
- **Deep Title Gradient:** the selected hero headline uses `linear-gradient(110deg, #9946a3 0%, #7144b4 32%, #3e67b0 58%, #a54883 80%, #9946a3 100%)`. The stronger stops keep the title readable against mint.

### Secondary

- **Catalogue Peach / Peach Ink:** Truth or Dare cover and play fill, with a darker category color.
- **Catalogue Butter / Butter Ink:** Alias cover and play fill, with a darker category color.
- **Catalogue Lilac / Lilac Ink:** Codenames cover and play fill, with a darker category color.
- **Catalogue Blue / Blue Ink:** Emotional Intelligence cover and play fill, with a darker category color.

### Neutral

- **Mint Sky:** the continuous home-page canvas.
- **Navy Ink:** brand, navigation and action text; also the sign-in button fill.
- **Warm White:** header, badge and sign-in text.
- **Muted Green:** badge and legal text.
- **Menu Fill / Border:** separate compact game-name blocks; Menu Hover and Menu Hover Border mark the pointer response.
- **Catalogue Copy:** descriptions and rule summaries. Catalogue Filter Border keeps unselected mood controls visible against mint; the selected mood uses navy and warm white.

### Named Rules

**The Calm Canvas Rule.** Keep the mint canvas and white header quiet enough for the original character scene to remain the expressive center. Preserve the requested title and action gradients within this light world.

**The Catalogue Identity Rule.** Keep each catalogue game's cover and play fill in its assigned pastel family; use navy for the play label. The home-page gradients remain scoped to their accepted home-page elements.

## Typography

**Display Font:** Party Dela, the self-hosted Dela Gothic One face, with sans-serif fallback.  
**Body Font:** Party Nunito, the self-hosted Nunito Sans face, with sans-serif fallback.

**Character:** Broad Party Dela gives the selected two-line headline and compact header wordmark their playful character. Clear, heavier Party Nunito UI weights keep game names and actions readable.

### Hierarchy

- **Display:** the selected «Нормально посидеть / не получится.» headline uses the frontmatter display role, with an explicit line break, balanced wrapping and maximum width (100%). At 640px the size becomes `clamp(26px, 4.8vw, 30px)`.
- **Header Brand:** PartyChaos appears beside the coral PartyMark in the frontmatter brand role, stepping to (19px) at 900px, (17px) at 760px, (14px) at 640px and (12px) at 360px. Mark-to-name gap is (10px), then (8px) at 900px, (6px) at 760px and (4px) at 360px.
- **Game Name:** full names wrap within each block. The frontmatter role becomes (14px) at 760px and (13px) at 360px.
- **Action:** the primary label becomes (17px) at 640px.
- **Label:** sign-in and all-games controls use (15px), weight (800), line-height (1.4), then (13px) at 760px and (12px) at 360px.
- **Badge:** the frontmatter role becomes (12px) at 640px.
- **Caption:** legal links use the frontmatter caption role.
- **Catalogue Headline:** the solid «Во что играем?» title uses the frontmatter catalogue-headline role; at 760px it becomes `clamp(28px, 6vw, 38px)`.
- **Catalogue Title:** full wrapping game names use catalogue-title, becoming (22px) at 760px and (20px) at 400px.
- **Catalogue Body / Control:** descriptions use catalogue-body, becoming (13px) at 760px. Rule summaries use the same (14px) body face with line-height (1.65) and maximum width (65ch). Play and mood actions use catalogue-control; mood labels become (12px) at 760px. Factual categories sit below game names in the game's darker ink.

### Named Rules

**The Two Voices Rule.** Use Party Dela for the selected hero headline and header wordmark, and Party Nunito for readable controls. The Dela face remains at its real weight (400).

Both faces are served locally from `public/fonts/landing/` with swap loading, provenance JSON and OFL license files. Party Nunito's available weight range is (400–800).

## Layout

The home page is a vertical flex composition with a minimum height of one small viewport (`100svh`, preceded by `100vh`). It can grow and scroll vertically on short screens.

Desktop page padding is (20px 32px 0). The white header, centered hero and footer have a maximum width (1440px). The sticky header shell reserves (72px); its absolutely positioned white surface expands over the home page. The hero top padding is `clamp(28px, 4vh, 48px)`. The badge sits above the selected two-line headline; the primary action follows with (30px) top margin. The brand name lives in the header, and no descriptive paragraph is present.

The header menu uses four columns and (12px) gaps. Its content is bounded by `min(540px, calc(100svh - 140px))`, scrolls vertically and contains overscroll. At 760px it uses two columns, (10px) gaps and maximum height `calc(100svh - 120px)`. Full Russian names wrap; blocks retain a minimum height (48px) at every breakpoint.

The illustration remains one continuous scene below the controls, capped at (1200px), contained rather than stretched or cropped. Desktop image height is `clamp(285px, 39vh, 380px)`. Automatic top margin settles the scene toward the bottom when space permits.

At 760px, catalogue page padding becomes (12px 16px 0), content is capped at (600px), heading-to-shelf spacing becomes (24px), and the shelf uses one column. Card covers remain (40%), with minimum cover height (238px) and body padding (20px 18px 16px). At 400px covers become (35%), with minimum cover height (252px) and body padding (18px 14px 14px). Full game names remain live wrapping text.

Footer legal links remain centered, wrap naturally and have (32px) minimum height, rising to (44px) for coarse pointers. Header buttons have (44px) minimum height. The page clips outer overflow while the menu has its own bounded scroll area.

### Catalogue Extension

The catalogue shares desktop page padding (20px 32px 0) and a white header capped at (1440px), with a separate content column capped at (1200px). Main top padding is `clamp(36px, 5vw, 64px)`. The heading is followed directly by the game shelf with (32px) spacing. The shelf uses two equal columns and (24px) gaps. Cards retain a (42%) cover column and body padding (24px 24px 20px); between 761px and 1150px covers become (38%) and body padding (20px 18px 16px).

At 760px, page padding becomes (12px 16px 0), content is capped at (600px), the title/random row stacks, and the shelf becomes one column. Cards retain a landscape layout with a (40%) cover, minimum cover height (238px) and body padding (20px 18px 16px). Filters wrap, the visual result count hides, and legal links have (44px) minimum height. At 400px, page side padding becomes (12px), the header can wrap, covers become (35%) with minimum height (252px), and body padding becomes (18px 14px 14px). Full game names remain live wrapping text.

The catalogue header contains brand, home navigation and account controls. Radio is absent on this screen, including when sign-in is opened over the catalogue.

## Elevation & Depth

Depth comes from the original illustration and a small vocabulary of diffuse shadows. The solid white header gains a shadow only while expanded; the primary action has no shadow. The open-menu backdrop uses `rgb(38 49 71 / 10%)` with (4px) blur above 640px; at 640px and below the blur is disabled.

### Shadow Vocabulary

- **Expanded header:** `0 14px 32px rgb(38 49 71 / 10%)` separates the open menu from the home behind it.
- **Radio control:** `0 4px 12px rgb(38 49 71 / 10%)` is the landing override for the preserved radio control. Other radio states remain legacy.
- **Catalogue card hover:** `0 10px 26px rgb(38 49 71 / 7%)` applies only to hover-capable devices without reduced motion. Cards are flat at rest.

### Named Rules

**The Soft Lift Rule.** Use diffuse depth for the expanded header and preserved radio. Keep the action and compact menu blocks free of decorative shadows.

## Shapes

The interface uses softly rounded rectangles: a generous header (20px, becoming 16px at 760px), primary action (16px), and compact sign-in and game blocks (12px). The small badge is a pill (999px) with a light border (`#d3e5da`). Menu blocks have a one-pixel border with the frontmatter border colors.

The coral brand mark is the bespoke smiling organic SVG from `public/brand/party-mark.svg`, rendered as an image beside the PartyChaos wordmark and visible at every viewport width. Its home-link target has minimum dimensions (44px by 44px); the mark itself is (38px), (32px) at 900px and (28px) at 760px, becoming (22px) at 360px. The original artwork repeats expressive rounded silhouettes. Control icons are simple inline SVG strokes. The retained signed-in profile remains a pill with a light border supplied by its landing override.

Catalogue boxes use the existing (16px) rounded-rectangle vocabulary; covers round only their outer left corners. Play links use (12px) corners. Inline SVG arrows, chevrons and checks communicate actions and states.

## Components

### Buttons

The primary «Выбрать игру» action uses the pastel gradient, frontmatter type, radius and padding, minimum width (230px), minimum height (58px), and label-to-arrow gap (22px). It navigates to the existing separate `/games` GamesPage. It never opens the header disclosure. At 640px it uses minimum size (220px by 56px) and top margin (28px).

Hover lifts the action (2px) and moves its arrow right (3px); pressing moves the action down (1px). Transform transitions last (160ms), ease-out. Sign-in uses navy and warm white, minimum height (44px), with hover fill `#43516b` and a (160ms) fill transition. At 760px its padding is (10px 14px), at 640px horizontal padding is (12px), and at 360px it is (10px).

Links and buttons share a purple focus outline (3px), offset (5px). The skip link becomes visible on keyboard focus.

### Navigation and Games Disclosure

The white header keeps the original coral PartyMark image plus PartyChaos wordmark at left and «Все игры» plus account actions at right. The user-selected «Название в шапке» arrangement keeps the name in the header and the selected headline in the hero. «Все игры» is a button with a turning chevron, `aria-expanded` and `aria-controls`. It expands a panel inside the same header over (260ms); it does not change route or replace the hero. Hidden content is inert and aria-hidden.

The name blocks use menu fill and border, minimum height (48px), padding (8px 14px), and wrapping (15px) text. At 760px padding becomes (8px 10px), text (14px); at 360px text is (13px). Hover changes the fill and border and colors text purple. The shared `src/data/games.js` catalogue feeds this list and GamesPage. Available names link directly to their actual game routes; unavailable entries use non-link text with «Скоро».

Opening focuses the first game. Escape and outside dismissal close the menu and restore the toggle's focus; leaving the header by keyboard also closes it. The bounded panel scrolls as more games are added. The primary action and title animations pause while it is open. Existing signed-in profile/social behaviors remain preserved source; these overrides do not establish a new account system.

### Hero Badge and Selected Headline

The user-pinned «Мини-игры для компании» badge uses warm white, muted green, pill shape and padding (7px 16px), becoming (6px 14px) at 640px. The selected two-line «Нормально посидеть / не получится.» headline is live text in Party Dela with the deeper gradient. Both title and action use background size (240% 100%) and a (10s) ease-in-out infinite color-flow animation from background position (0% 50%) to (100% 50%) and back. Reduced motion disables animations and transitions, fixing the gradients at (50% 50%). Forced colors restores system text/button colors.

### Illustrated Ensemble

The scene is decorative, with no baked-in text and no separate interactive character targets. The responsive picture retains `party-table-wide-small.webp`, `party-table-wide.webp` and the separate `party-table-mobile.webp` composition from `public/illustrations/`, with existing provenance. The illustration stays static, including while the action is hovered.

### Footer and Preserved Radio

The footer contains centered wrapping legal links, with underlines on hover and visible focus. The preserved floating radio uses a warm-white, navy, softly shadowed landing treatment; its phone control size is (44px) at 760px. Playback and its other states remain owned by the legacy component.

### Catalogue Cards and Illustrated Covers

Four entries in the shared catalogue provide full title, category, description, mood tags, rules and actual route: `/truth-or-dare`, `/alias`, `/codenames` and `/emotional`. Available covers link to those routes but are removed from the keyboard sequence as duplicate decorative targets; the explicit «Играть» link includes the game title in its accessible name. Unavailable entries render «Скоро» without a play link. «Как играть» is a separate button with `aria-expanded` and `aria-controls`; its rule text expands across the card width, separated by a light divider, and uses `hidden` while closed.

One original (2×2) WebP atlas, `public/illustrations/games/party-games-atlas.webp` (approximately 100 KB), supplies the four covers. Each square quadrant is positioned within its matching pastel field. All titles and controls remain HTML outside the art. The atlas was generated with the accepted table scene as a style/character reference; its exact prompt is `.impeccable/assets/games-atlas.prompt.txt` and the shipping prompt/date sidecar sits beside the WebP. The provenance scan records one raster and zero missing sidecars.

On hover-capable devices with no reduced-motion preference, cover artwork scales to (1.035) over (320ms) using `cubic-bezier(.16, 1, .3, 1)` and the card gains its diffuse hover shadow. Play-link arrows shift (3px) over (160ms). A play fill mixes its assigned pastel (80%) with its darker game ink on hover. There is no idle catalogue art animation.

### Catalogue Interaction

All games are displayed directly beneath the heading. Play links open the existing game routes, and rules expand inside their card. Keyboard focus uses the existing purple outline (3px), offset (5px), with a keyboard-visible skip link. Reduced motion disables catalogue CSS transitions and artwork hover motion. No mood filters, counts, random-choice controls or introductory paragraph are present.

### Catalogue Navigation

The catalogue repeats the coral mark and PartyChaos wordmark in a warm-white header. The desktop home link hides at 760px while the brand home link remains. The existing sign-in flow retains background routing; signed-in profile and social controls are preserved in source with light catalogue overrides. The footer retains home and legal links.

The floating radio player is no longer mounted globally, following the user's social-interface refinement request.

### Light Account Modal

Home-page and catalogue sign-in share the same light account modal: warm white (#fffefa), navy (#263147), mint tab/input surfaces (#edf4f0 and #f7faf7), purple focus (#7144b4), and a pale lilac Discord control (#f0eafa). The original coral mark and Party Dela/Nunito typography continue the accepted world. The card is capped at 460px, with 24px corners (20px on phones), 48px fields/actions and a bounded vertical scroll area. The backdrop uses navy at 22% with 4px blur, disabled on phones.

Google and Discord appear before the email fields in login and registration. Their URLs respect the configured API origin. Unknown provider configuration keeps links visible; explicit disabled providers remain visible and disabled. The existing server handles OAuth. The modal has a labelled heading, contained Tab sequence, Escape dismissal and opener-focus restoration. Standalone legacy authentication retains its default appearance. See `.impeccable/surfaces/src-authmodalroute-jsx.md` for source and evidence limits.

The catalogue no longer shows the helper sentence beneath its cards or a footer slogan; the remaining legal links are centered.

### Profile Menu, Social Profile and Editor

The user requested Discord's compact avatar-menu pattern and Steam's fuller profile/cosmetics structure within the accepted PartyChaos world. A shared identity block carries the same mint geometric cover with the original brand mark, framed avatar, styled nickname and presence through the anchored quick profile, full social profile and editor preview. Warm white, navy, mint, coral and the local Party Dela/Nunito faces continue the existing system; profile-specific tones and compact radii remain local to `ProfileSystem.css`.

Home, catalogue and Alias account entries open the shared quick profile with separate self/other-player actions. The user's supplied Discord screenshot now governs the full profile: a persistent warm-white identity card on the left, overlapping framed avatar and status bubble, and «Доска», «Активность», «Вишлист» on the right. Solid mint widgets stack current games, a portrait-cover favorites grid, featured game/comment, wishlist, actual achievements and statistics. Desktop columns scroll independently; at 700px they become one identity-first column. `ProfileFull.css` scopes this composition. The dedicated light `/profile` editor retains About Me, Appearance, Achievements and Account sections, live previews and explicit saves; profile links select the intended section even when the editor is already mounted.

Appearance reuses the existing frames, per-game frame assignments, nickname color/gradient, glow and effects. “Available to me” filters the collection; locked items can be previewed, while applying requires the existing ownership or active-subscription access. The default cover is decorative, with no banner catalogue or checkout. Public Discord contact editing is separate from the read-only OAuth login identity. See [the profile surface brief](.impeccable/surfaces/src-profile-system.md) for current contracts, captures and limits, and [the fresh reference review](../docs/design/profile-reference-review-2026-11-07.md) for the bounded review. The current authenticated desktop/phone captures supersede earlier disabled-browser notes. Broader social actions, purchases and assistive-technology acceptance remain outside that visual inspection. Global tokens and the sidecar are unchanged.

### Friends and Chat Overlay

The user-selected Steam friends/chat pattern remains a compact overlay in the light PartyChaos world: warm white, mint, navy, lilac, purple focus and Party Nunito. The directory is 360px wide and the conversation 380px; both are at most 560px high and bounded by the viewport. Selecting a friend replaces the directory with a single conversation pane. Only the explicit expand action opens the 900px two-column desktop view; phones retain one pane. Search and adding friends share one toolbar, row actions live in an overflow menu, and an empty favorites strip is hidden. Messages use 14px text and a text receipt on the latest own message; the composer has a separate 44px send button and an auto-growing field. Persistent friend codes are available through «Добавить». The floating radio player is unmounted. [The social surface brief](.impeccable/surfaces/src-components-social-socialpanel-jsx.md) and [refinement report](../docs/design/social-refinement-2026-11-08.md) record current behavior, authenticated desktop/phone captures and verification limits. This refinement supersedes the earlier automatic adjacent-chat layout and its captures; the prior independent review does not constitute acceptance of these new changes. Local type, tones, radii and shadows remain surface-specific. Global frontmatter and `.impeccable/design.json` are unchanged.

Messenger profiles open by explicit click in a separate 320px companion card. It prefers the left with a 12px gap, then the right, or a bounded overlay when neither side fits. Clicking anywhere outside the profile, including the messenger, closes it; owned menu/report layers stay interactive. Mini profiles have no close icon. A top-right friendship control exposes friend/request/add states and their actions beside the «…» control, whose tooltip reads «Ещё». The «…» action keeps identity visible and shows actions inside the card. A navy «Сообщение» button sits above a lilac «Полный профиль» button. At the user's explicit request, messenger and companion have a local 1px #b7cbbd edge and stronger offset navy shadows to separate them from the light site; the combined edge/shadow is intentional. [The final controls report](../docs/design/social-final-controls-2026-11-08.md) records checks and limits. No global tokens changed.

## Do's and Don'ts

### Profile refinement, 2026-11-08

The user's latest clarification defines Wishlist as cosmetic items: frames, nickname gradients, glows and effects. `ProfileWishlist` replaces the game wishlist in the full-profile tab and board widget; existing saved game lists remain stored. The profile editor now uses scope tiles, explicit available/VIP/PRO states, grouped achievement tiles and account/security tiles. Current game activity appears even when presence is idle or do-not-disturb. Tooltips use delayed, cancellable reveals and soft exits; action clicks suppress focus-driven redisplay. Mini-profile avatars have a small hover enlargement. The editor route avoids the general authentication shader bundle and uses native view transitions where supported. TOTP, backup codes, password changes and confirmed email changes have server implementations. [The refinement report](../docs/design/profile-final-polish-2026-11-08.md) records source, tests, configuration and limits. These changes preserve the accepted light world and global tokens. New visual acceptance is pending because local browser use was disabled; prior screenshots do not verify this revision.

### Do:

- **Do** use the frontmatter palette and the two self-hosted type families for the home-page world.
- **Do** preserve the original character scene, its provenance and separate compact composition on phones.
- **Do** keep copy and controls as live HTML outside the illustration.
- **Do** retain the user-selected PartyChaos header wordmark, two-line hero headline, badge and title/action gradients.
- **Do** keep «Все игры» as an in-header disclosure and «Выбрать игру» as a link to the existing `/games` page.
- **Do** retain visible focus, dismissal behavior, wrapping game names and usable touch targets.
- **Do** allow vertical scrolling on short screens and honor reduced-motion preference.
- **Do** extend the light world into the catalogue with its four illustrated pastel game identities, full wrapping names and separate play/rules actions.
- **Do** keep the catalogue direct: heading, game cards, play and rules; omit the removed toolbar, random choice, intro copy and radio.

### Don't:

- **Don't** bake headlines, instructions or action labels into the artwork.
- **Don't** replace the accepted light world with a dark restyling or copied reference characters.
- **Don't** add idle motion to the home-page character scene.
- **Don't** add a descriptive paragraph or restore the obsolete help panel to this home page.
- **Don't** treat existing game or profile styling as tokens of this home-page world.
- **Don't** infer new game, account or multiplayer capabilities from the catalogue redesign or its illustrative covers.
