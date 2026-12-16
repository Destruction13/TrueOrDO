# Alias

## Current design · 24 November 2026

The owner approved the dark V11 design across the live Alias routes. Use the [round reference](../../../docs/alias-redesign/references/v11/approved-v11.png) for the composition and the four supplied steel pieces in `client/public/alias-v11` for surfaces. Keep the night background and the restrained red accent. Use Alias Manrope for action labels and stats, Alias Roboto Condensed for the private word. Desktop places teams at the left. A narrow screen places the word and its actions above the teams. See [decisions](../../../docs/alias-redesign/DECISIONS.md) and [current QA](../../../docs/alias-redesign/QA_REPORT.md).

## Archived brief · 7 November 2026

Route: `/alias` and `/alias/:roomCode`. Mode: Operate. Build path: code.

Primary target: `src/pages/AliasPage.jsx`. Related targets: its CSS and `src/components/alias/{AliasJoinScreen,AliasRoomScreen,AliasSettingsModal,AliasRulesModal,AliasDialog,AliasIcon,CyberRunner}`. Server contract: `server/src/game/alias*.js` and Alias handlers in `server/src/index.js`.

## Direction confirmed by the request

On 7 November 2026 the user requested a complete redesign of the Alias menu and every game phase in the accepted PartyChaos world, explicitly delegated decisions and requested subagent research. Inherit the mint/warm-white illustrated identity, Party Dela display type, Party Nunito controls, navy ink and the catalogue's butter-yellow Alias family. The user delegated concept selection; no additional approval round was requested. Preserve the existing account, guest, room, team, game and optional waiting-game capabilities.

The entry uses large Alias lettering, the existing original character artwork and one form with Create/Join tabs sharing a name. Desktop artwork and form sit side by side; phones use compact artwork and one column. The first viewport demonstrates word play and makes room entry immediate. The illustrated world recedes during timed play.

## Structure and signature interaction

- A shared rounded white header carries PartyChaos, rules, optional device sound and account entry. Existing account customizations and clickable player profiles are retained.
- Room code sits immediately beside Alias in the room heading, with “Код комнаты” above the letters. The user explicitly requested an animated deep-purple/blue gradient on the code, matching the accepted home title family. Copy is an icon-only two-sheet button. Its above-button arrow tooltip reads “Копировать ссылку на игру” after 200ms pointer hover, appears immediately on keyboard focus, reports success/failure and dismisses with Escape. There is no room population counter or separate invitation strip/helper sentence.
- Desktop: team roster left, game stage right. Mobile: game stage and readiness precede the roster, using the same component and handlers.
- Lobby has one next-action block: choose a team, invite a teammate, mark ready, wait for teammates, or start as the assigned explainer.
- Team actions include create, join, leave, rename, and pregame random distribution. Disruptive actions require an in-product confirmation.
- Timed play: a large live word on a butter card, numeric timer, transform-based time track, stable Skip/Guessed controls with actual points and optional Left/Right keyboard shortcuts. The shortcuts remain usable while an answer button has focus; editable fields, other controls and open dialogs are excluded. Only the explainer receives the current word, including on session restoration. Guesser/opponent screens show their role without it. A correct answer replaces the word in place; controls do not move.
- Pause conceals the word and disables answers; host can resume. Optional runner is opened explicitly only for waiting opponents and closes on phase/role/pause changes.
- Review is the stage itself: points gained, word list, neutral unfinished word, corrections, automatic-confirm countdown and an explicit confirm action. Final results show sorted scores and all tied winners.
- Game settings: a compact 480px dialog with three small presets, time/goal number fields side by side, three difficulty segments and two skip-penalty segments. Time remains30–180 seconds, goal10–100 points, penalty0/−1. Everyone can inspect; host can save between turns. Drafts survive unrelated room state updates and errors stay in the dialog. Host reset is in the settings footer and retains its confirmation; it is no longer under the team roster. Pregame shuffle remains beside Teams.
- Lobby instructions expand inline as native details, with four short steps, the current time/goal/penalty and a permitted/prohibited explanation example. The full rules remain available in the shared header.
- Connection: distinguish ordinary initial connection from a failed attempt, provide an explicit Retry action and bound acknowledgement waiting. Restore valid sessions; clear unavailable sessions with a useful entry message.
- The optional runner uses the light Alias palette, guards keyboard input from fields and controls, and caps elapsed frame time after a background interruption. Ambient radio is hidden and paused on Alias, including its account overlay; device game sounds are optional and local.

## Surface tokens

Shared base: sky `#e8f7f1`, paper `#fffefa`, ink `#263147`, body `#53645e`, focus `#7144b4`, line `#d8e5dc`.

Alias: butter `#fbefc4`, action gold `#e7bd48`, gold hover `#dbad32`, butter ink `#725c23`; positive `#cde7cc` / `#38634a`; skip `#f1e9de` / `#7a6244`; warning/danger `#fbe2dc` / `#8b3429`. Team families reuse catalogue lilac, blue and peach. Lilac pause uses `#eeebf2` / `#625071`.

Display: Party Dela, large entry Alias 56–84px, room Alias 28–38px, current word 30–52px with a smaller long-word treatment. Controls and copy: Party Nunito. Title/body/metadata levels are intentional for an operating surface; 10–13px supporting roster metadata never replaces the player's name or action label. Main containers use 12–16px radii, header 20px; compact inner controls use 10px, small indicators 8px. Interactive controls are at least 44px except roster tools on compact screens; active answer controls are 80–82px. Visible focus, native dialog focus containment, Escape dismissal, reduced motion and forced colors are present in source; runtime accessibility verification remains limited.

## Evidence and limits

The subsequent browser-comment revision on7 November2026 explicitly requested the inline gradient code,200ms icon tooltip, counter/helper removal, relocated reset, compact settings and inline rules described above. The user's1915×884 screenshots show the prior version and are the authority for those changes. New screenshots could not be captured because browser access remains disabled in Work. Source review checked all five requests and compilation/CSS checks passed; do not reuse the earlier screenshots as proof of this updated header or settings layout. The relevant revision build log is `comments-build.log`; detector output is `comments-detector.json` (only tonal/type/radius advisories). Gradient code is a user-pinned exception to the generic no-gradient-text heuristic.

Research and primary references: [Alias research](../../../docs/design/alias-research-2026-11-07.md) at repository root. Outcomes, verification and capture links: [delivery report](../../../docs/design/alias-redesign-2026-11-07.md).

First browser inspection saved entry desktop 1440, lobby desktop/mobile 390, settings desktop/mobile 390, active mobile 390, pause/active desktop, review desktop. Files live in `.impeccable/review/alias/`. The entry and review full-document captures include the header; active/pause desktop captures begin below the header after a viewport resize and are phase-detail evidence only. The mobile active capture also begins at the game stage. These are local synthetic QA participants, not product claims.

Browser actions verified guest creation, team creation, readiness, settings save, correct answers, pause/resume, review edits and report confirmation. Browser access was then disabled in Work settings; final source fixes, optional runner reskin, entry/join mobile, final/tied result layouts, confirmation dialogs, authenticated/social appearance, final 390px recaptures and physical devices were not visually verified. Do not present all states as browser-approved. No new raster asset was generated; existing artwork/provenance retained.

Server verification: 25 tests pass, including 13 Alias logic tests and a disposable SQLite network journey with 4 real Socket.IO clients. The network journey covers privacy, readiness, turns, pause, rejoin, review correction, full-round victory/tie and reset. The final client build succeeds with a pre-existing unrelated CSS brace warning in `FullProfileSidebar.css` and existing large bundle warnings. Alias CSS parses successfully; server syntax and whitespace checks pass. Mechanical detector ran once; the only non-advisory finding was time-track width animation, replaced with transform scale. Other findings concern intentional Alias tonal, type and compact-radius extensions listed here.

The reviewer inspected six captures and raised failed-connection recovery and answer-button keyboard focus findings. Both are resolved in current source; [the final bounded verdict](../review/alias/verdict-pass.md) records no remaining source blocker from that review. It is source acceptance only, with no final browser recapture or blanket accessibility acceptance. The global `DESIGN.md` frontmatter and `.impeccable/design.json` remain unchanged.
