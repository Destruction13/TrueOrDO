# Games catalogue

Route: `/games`. Primary files: `src/pages/GamesPage.jsx`, `GamesPage.css`; data: `src/data/games.js`. Mode: Operate.

## Current user direction

Keep the accepted light mint/white catalogue and illustrated cards. Remove the mood toolbar and count, random-choice control, introductory paragraph beneath the heading, and radio entirely from this screen. These explicit browser comments supersede the earlier filter/random/radio design.

Composition: white brand/account header; left-aligned “Во что играем?”; all four game cards directly below, two columns on desktop and one on phones. Heading-to-card spacing is 32px desktop and 24px phone. Existing play links and expandable rules remain. Radio renders no UI on /games or its modal background route; other screens retain the existing player.

Visual assets and fonts remain unchanged. No new raster generation. Current validation images: `.impeccable/review/games/simplified-desktop.jpg` and `simplified-mobile.jpg`.

Further user revision: remove the helper sentence below the cards and the footer slogan. Keep only centered legal links in the footer. Home/catalogue sign-in uses the shared light modal documented in `src-authmodalroute-jsx.md`.
