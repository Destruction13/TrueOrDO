# Mini-profile status review — 7 November 2026

Current disposition: **ship**, strictly at source-only scope, after the single P2 focus race was resolved in the bounded follow-up below. The initial disposition was **fix**. This is a fresh bounded review of `MiniProfile.jsx`, `MiniProfileContent.jsx`, `MiniProfile.css`, `ProfilePrimitives.jsx` and `server/test/mini-profile.test.js`, with their relevant focus/CSS dependencies. It is not rendered or whole-surface acceptance.

## persistence

The ordinary extension preserves the accepted light PartyChaos world and global design tokens. Status changes still use the existing acknowledged `social:status:set` request; failed updates retain the popup and show an alert, and no backend/schema change is introduced. Profile loading, cancellation, privacy guards, friendship/messaging restrictions and full-to-mini reload remain connected in source. Saved status persistence across reload was not exercised here.

## fidelity

The owner's footer now contains only «Редактировать профиль» and «Выйти из аккаунта». The editor action closes the card and routes to `/profile?tab=identity`; beside-name edit/styles, the previous footer profile/friends actions and the separate status row are absent. Status selection is assigned to the circular avatar indicator, offering exactly online/idle/dnd. Full-profile name actions retain their existing API/defaults. The implementation preserves the incumbent warm-white/mint palette instead of copying Discord's dark skin.

Both supplied clipboard images were inspected as before-state evidence: one is the rejected PartyChaos card, the other the desired reduced Discord structure. Neither depicts this build. No approved comp or current rendered comparison exists.

## ceiling

The reviewer independently ran `node --test server/test/mini-profile.test.js`: **7/7 passed**. The implementing agent reports 101/101 full server tests, 20/20 focused tests, passing diff check and a production build passing with 1389 modules in 14.38s and the existing large-chunk warning. The one narrow detector run exited 0; its stdout was truncated, so exact totals are unavailable. Its retained note identifies visible local color/type/radius advisories only.

Work explicitly disables the local browser. No browser retry, runtime interaction, current screenshot or account mutation was performed for this review. Rendered proportions, stacking/clipping, actual focus/scroll behavior, touch and assistive-technology behavior remain open. The source includes a 44px coarse-pointer trigger, labelled expanded/control relationships and shared focus outlines, but these do not establish runtime acceptance.

## material_fixes

- **P2 — late status acknowledgement can reclaim focus after dismissal.** In `MiniProfileContent.jsx:81`, the asynchronous option handler unconditionally calls `closeAndFocus()` when `onChange` succeeds. Outside dismissal only changes `open`, leaving the pending handler entitled to restore focus. Start a slow status request, Tab to another control in the card, then dismiss the popup by pointing at non-status card content: the later success can pull focus back to the avatar dot. Escape followed by another user focus move has the same stale-completion risk. Track the popup session and invalidate its focus-restoration right on dismissal; a successful request should still update status. Add a deferred-ack regression covering dismissal, focus movement and subsequent success.

No other material task, functionality, privacy or definite overlay defect was identified in this bounded source inspection.

## keep

Keep the two-action owner footer, avatar-only status entry, online/idle/dnd choices, acknowledgement/error feedback and focus restoration after an uninterrupted successful selection. Keep `showPresence=true` as the shared default and the mini-only suppression of the repeated text row. The inspected avatar z-index relationship places the picker above the profile-opening hit area; rendered overlay acceptance remains pending. Do not broaden this correction into unrelated restyling or treat earlier captures as current acceptance.

## Bounded follow-up — sole P2 finding

Score: **resolved**. Disposition: **ship at source-only scope** for the late-acknowledgement focus race. `MiniStatusPicker` now captures a popup-session identifier before awaiting a status update and requires the same session before closing/restoring focus. Trigger toggles, outside dismissal and Escape invalidate that identifier; outside dismissal also clears queued focus. The disclosure stays focusable during saving while mutation options remain disabled, allowing local Escape focus restoration to be consumed immediately rather than deferred until acknowledgement.

The reviewer inspected only this correction and its deferred-promise regression, then independently reran the mini-profile file: **7/7 passed**. Both outside and Escape dismissal before a successful acknowledgement are covered; the latter restores focus once immediately, with neither case adding a later restoration. The implementing agent reports post-correction focused 20/20, full 101/101 and a passing 1389-module production build in 14.84s with the existing large-chunk warning. No second detector or current captures exist. This follow-up does not expand the original review or close rendered, physical-touch, focus/scroll or assistive-technology acceptance.
