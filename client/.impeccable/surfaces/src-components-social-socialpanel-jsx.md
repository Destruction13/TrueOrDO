# Social panel

Mode: Operate. Audience: signed-in PartyChaos players on desktop and phones.
Scope: global friends, direct messages, clan chat, requests, discovery, friend codes and game invites. The user pins Steam's interaction structure inside the accepted light PartyChaos world.

## Current direction contract

THESIS: Talk and gather a party without losing the game behind a messenger.
OWN-WORLD: Mint, warm white, navy, lilac, purple focus and local Party Nunito; compact readable rows.
STORY: Find a friend, open one compact conversation, write or invite, return to the list. Expand only on explicit request.
FIRST VIEWPORT: A 360px by at most 560px friends overlay, bottom-right. One self header, search/add toolbar, Friends/Chats/Requests, existing favorites, presence groups and clan chat. Selecting someone replaces the list with a 380px conversation. Manual expand opens up to 900px by 740px with a 304px directory beside the conversation. All sizes are bounded by the viewport.
FORM: Code-led refinement of the confirmed Steam-inspired interaction pattern. No new raster assets or global token changes.

This contract supersedes the earlier automatic adjacent-chat composition and its old screenshots. The user's explicit compact-by-default requirement governs both desktop and phones.

## Behavior

The authenticated SocialProvider owns one nonmodal overlay across routes. Minimize retains the selected conversation and account-scoped draft. Back returns to the list; expand/collapse is explicit. Escape dismisses a menu first, otherwise minimizes. Profile opens from the identity/avatar; per-friend favorites/profile/remove/invite actions are disclosed in the row menu. Existing favorites and desktop drag remain supported; an empty favorites region is not rendered.

Friends are grouped by game/presence and offline state. Chats retain actual history/unread previews. Requests use labelled accept/reject/cancel actions. Friend discovery uses either nickname or a stable server-persisted nine-digit friend code. The add screen displays and copies one's code. Renewal explains that the old code will stop working, then requires a separate action; friendships and history remain. Code lookup uses the existing request lifecycle and respects blocks, authentication and rate limits. Blocked players can be reached from this screen. Clan chat and existing membership rules are preserved.

Messages retain acknowledgements, paging, visible-message read cursors, date/unread separators, reconnect feedback and account-scoped local drafts. Each outgoing message has an accessible single sent check or double read check. Group checks require every other eligible current member to have read the message. Enter sends, Shift+Enter inserts a line, composition does not send prematurely. The textarea grows up to 128px beside a separate 44px send button. Resizing the window or composer keeps the latest message visible when the reader was at the bottom; reading older history remains under the reader's control.

Current-room context offers an invitation. Own cards omit the join action; incoming cards validate the room and support retry or an expired state. Existing Alias/Truth-or-Dare route/schema corrections remain. The floating radio and its provider are unmounted from main.jsx at the user's request.

## Appearance and responsive rules

The ordinary desktop directory is 360px wide and conversation 380px, with height min(560px, 100dvh - 104px), 20px outer gutters and 16px corners. Explicit expanded chat is at most 900px by 740px. At 760px and below there is one pane, width at most viewport minus 16px, 8px gutters, ordinary height at most 560px and explicit expansion increases available height. Short viewports fit viewport height minus 32px. Inputs are 16px on phones.

Names/messages are 14px, supporting presence 12px, timestamps/receipts 11px. Reduced emphasis and measured weights replace uniformly heavy labels. Semantic local CSS variables govern supporting fields, message bubbles and status colors. Focus, labelled controls and reduced-motion rules remain. Search and adding friends share one toolbar; no duplicate list title, persistent connection footer, empty favorites instruction or per-row star button consumes the compact viewport.

## Current evidence and limits

Source: SocialPanel, SocialChat, SocialAddFriend, SocialPrimitives, socialModel, directory hook, shared ChatMessage/GameInviteCard, main.jsx and server social/friend-codes.js. Additive Prisma migration: 20261108090000_add_friend_code. Applied to the current local QA database only.

Production build passed; 26 focused tests passed, covering codes, request lifecycle, social models and current clan schema. Authenticated browser checks observed code lookup, sending/cancelling a test request, copy feedback, stable code on reopening, renewal explanation, compact/manual expanded modes, real bot replies/read status and multi-line draft retention. Temporary test draft was cleared. No friendships/history/favorites were reset.

Current exact displayed screenshot bytes: .impeccable/review/social-refinement/. Desktop friends, compact chat, expanded chat and friend code captures are 1440x900. Mobile friends, chat and friend code are 390x844. Measured compact chat: 380x560 desktop, 374x560 phone; no horizontal overflow. Expanded/collapsed/mobile resize checks retained a 0px bottom gap. The static detector pass returned no primary findings and 101 advisories, including unmounted legacy CSS; detector.json is retained.

See ../../../docs/design/social-refinement-2026-11-08.md for the analysis and checks. Earlier reports describe historical work; their independent review verdict does not review this refinement. New implementation was reviewed directly in the authenticated browser, without a new independent-agent verdict. Existing LandingPage fetchPriority warning and large game chunks remain outside this surface. Physical keyboards, assistive technology, cross-browser and production deployment were not verified. No new raster provenance is needed. Global DESIGN frontmatter and .impeccable/design.json remain unchanged.

## Messenger profile companion — follow-up

SocialPanel now owns a click-controlled MiniProfile beside the messenger. It prefers the left with a 12px gap, falls back to the right, or uses a bounded overlay when neither side fits. The header no longer mounts a separate hover-based ClickablePlayer profile. Identity remains visible when «…» switches the card body to inline actions; close and layered Escape preserve the conversation. See the latest profile surface entry for reproduction in the user's existing tab, preview auto-reload correction and authenticated desktop/mobile checks. Current captures: review/social-refinement/profile-companion-desktop.jpg and profile-companion-mobile.jpg.

## Final controls and window separation

Mini profiles now dismiss on any outside click, including the messenger itself, and no longer have a close icon. A compact friendship icon beside «…» carries friend/request/add actions; «…» has the «Ещё» hint. Navy «Сообщение» and lilac «Полный профиль» actions replace the old label/link pair. The user explicitly requested stronger framing: messenger and companion have a 1px #b7cbbd edge plus offset navy shadows. These current rules supersede the prior explicit-close and persistent-during-messenger-click descriptions. Final verification and evidence are in ../../../docs/design/social-final-controls-2026-11-08.md.

## Message actions, groups and actual game presence — 2026-11-08

This follow-up replaces the earlier text-receipt decision at the user's explicit request. A message's disclosed actions offer reply, copy, forward, edit own text, and confirmed delete. Forwarding chooses a contact or the current group and retains game invitation cards. Edits reuse the composer and restore its prior unsent draft; Escape cancels and empty-composer ArrowUp edits the latest eligible own message. Deleted content is redacted from history, reply previews and conversation previews. These are the implemented core messaging actions, not a claim of full Telegram parity.

The group identity button opens participant and invitation views inside the compact chat pane. Roles, public presence, membership and invitation permissions come from the server. Owners/moderators can invite friends; recipients accept or decline in Requests. Expired or previously decided invitations can be renewed. Group invitations contribute to the global request counter even when the messenger is closed. Game presence uses successful room entry and live game sockets rather than an arbitrary social socket. Invisible/away/do-not-disturb choices survive game entry and exit.

A single supported room URL on the configured site origin automatically persists as the existing game-invite card, with optional surrounding caption. The parser does not fetch arbitrary links. Supports Alias, Truth or Dare, Codenames and Emotional. Own cards omit Join; incoming cards retain room validation and retry/expired behavior. Examples from the authenticated local QA: /alias/VNFDXS converted to a card, read by the bot, and forwarded into the current group.

Prisma migration 20261108120000_chat_actions adds message edit/delete/reply/forward fields, group message type/metadata and member read cursors. Applied additively to the isolated live QA database after backup; production was not migrated. Generated Prisma client and production build pass. 76 focused tests and five live authenticated group checks pass. Desktop browser checks covered conversion, bot replies/checks, editing with draft restoration, replies, forwarding and deleting only a newly created QA message. Browser control was then disabled in Work settings: the new group view, current profile stacking and current mobile layout were not visually verified. No new screenshots are claimed; older captures document the preceding design only. Full verification details: ../../../docs/design/social-chat-actions-2026-11-08.md.

## Floating message context menu — 2026-11-08

Message actions now use SocialMessageMenu, portalled to document.body with fixed positioning. The button anchors the menu beside itself; right-click anchors it at the pointer. Placement flips/clamps to the visible viewport with an 8px gutter; short viewports scroll the menu itself. It uses the accepted warm-white/Nunito/mint menu styling, SVG actions, a separate destructive row and an offset shadow. Opening actions or their delete confirmation neither inserts anything into history layout nor writes its scroll position. The previous inline menu and its forced scroll adjustment were removed.

The menu supports arrow keys/Home/End, Escape with local focus restoration, outside dismissal and dismissal when its anchor moves through scrolling/resizing. Focus uses preventScroll; clicking the same trigger still toggles. Stale completion callbacks cannot dismiss a subsequently opened menu or take its focus. Existing reply/copy/forward/edit/delete permissions and confirmations are retained. The edited label is now the full «изменено».

Verification: focused component/geometry/model tests pass, including both gestures, out-of-history rendering, unchanged scroll position, viewport corners, a short offset visual viewport, local keyboard dismissal and focus. Production build passes. Local browser control remains disabled in Work settings, so this follow-up has no current browser render or new screenshot evidence; the geometry checks are synthetic rather than physical-device validation.

## Floating friend interactions — 2026-11-08

The contact row's previous inline actions are replaced by SocialFriendMenu on the shared SocialContextMenu frame used by messages. More and right-click open it in Friends and Chats; favorite shortcuts support right-click too. Opening keeps the list's content/layout unchanged. Primary row activation still opens the conversation. The menu offers message, game invitation, join a friend's visible supported game, favorite/unfavorite, profile and confirmed friend removal. Message history and friendship mutations use their existing contracts.

The invitation item remains findable without a room, with the visible explanation «Сначала откройте комнату». It uses current route room context or actual own game presence from another tab, respects connection/block state and waits for acknowledgement. Joining is omitted for offline/invisible/blocked presence or unsupported rooms. Profiles receive the stable row/shortcut opener rather than a disappearing menu item. A completed action from an earlier opening cannot close or focus over a later player's menu. All floating menus retain the accepted styling and keyboard/outside-dismissal behavior.

Verification: 36 selected UI/model/profile tests pass, including shared frame regression, both contact gestures, favorites, stable profile opener, invitation payload from own game presence, delayed acknowledgement and removal confirmation. Production build passes. Local browser control remains disabled, so no current visual/mobile render or screenshot is claimed. This follow-up changes no server schema, user friendships or live messages during verification.

## Favorites boundary — 2026-11-08

At the user's request, Favorites has an explicit compact enclosure: a 1px muted-green border, existing pale field fill, 10px corners, aligned outer margins and a gap before the presence list. Drag-over changes the border and fill to lilac. This is a local visual clarification; favorite actions and horizontal scrolling are retained. Source/build verification only while local browser control is disabled.
