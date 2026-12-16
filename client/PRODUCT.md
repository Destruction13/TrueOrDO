# PartyChaos

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primarily adult groups of friends choosing mini-games to play together, on a shared screen or online. Younger visitors may also play; no age gate has been established. Visitors use phones and computers.

## Product Purpose

Help friends find a game, choose its mode, open a room, and play together. The home page is the entrance to the game collection.

## Capabilities and Constraints

- Existing React/Vite application with a separate server and React Router.
- The working name is PartyChaos, explicitly confirmed by the user on 2026-11-06.
- The home page's game action leads to `/games`. Room creation belongs to the selected game's existing flow.
- Preserve sign-in, signed-in profile and social actions, and the legal links.
- The user requests a full replacement of the initial landing screen and intends to redesign each game later. Current game styling is not a constraint on the new home page.
- Responsive behavior and low resource use on phones and computers are explicit requirements.

## Brand Commitments

The current name is PartyChaos, explicitly reconfirmed on 2026-11-07. Preserve the accepted light mint/off-white illustrated world, rounded white header and original characters. The user explicitly rejected a dark restyling. On 2026-11-07 the user chose the «Название в шапке» comparison: restore PartyChaos beside the coral logo in the upper-left header and replace the central brand heading with «Нормально посидеть не получится.». Keep the small «Мини-игры для компании» badge, shifting headline gradient and matching «Выбрать игру» action. Do not add a descriptive paragraph. The requested badge/gradient treatments override generic design-skill defaults.

The two game-entry actions are distinct: «Все игры» expands a compact menu within the header, with small clearly separated blocks (four per desktop row); «Выбрать игру» navigates to the separate existing `/games` screen. Do not replace the hero or use the same handler for these actions. Both menus use one extensible game data module.

## Evidence on Hand

The header home link displays the current coral PartyMark symbol and PartyChaos wordmark, including on phones. The user's selected comparison supersedes the earlier icon-only header request. A future logo replacement is undecided.

The existing home page, working routes, and `../docs/design/landing-references-2026-11-06.md`. Do not invent usage counts, testimonials, pricing, or new product capabilities.

## Product Principles

- Make choosing a game easy to find.
- Communicate playing together through the actual content and imagery.
- Keep the entry page light and usable across device sizes.
- Let the different games develop independent visual identities.
