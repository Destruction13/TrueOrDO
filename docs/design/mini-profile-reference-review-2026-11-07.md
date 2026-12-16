disposition: ship

Scope: fresh, bounded source-only review of the latest mini-profile reference adaptation. This disposition accepts the reviewed source and focused regressions; it is not rendered or runtime acceptance. Browser access is explicitly disabled. No current mini-profile desktop/mobile captures exist; earlier interaction captures show the previous card only. The supplied Discord crop is the content/hierarchy reference, adapted to the accepted light PartyChaos identity.

## persistence

Pass within scope. `client/PRODUCT.md`, `client/DESIGN.md` and the profile surface brief preserve the existing code-led, light PartyChaos direction. The mini card remains part of the shared profile system. The latest 360px card cap supersedes the brief's earlier 340px description for this component; the new scoped CSS does not resize the full dialog. No schema, commerce, uploaded-banner or new messaging capability is implied.

## fidelity

| Reference element / requirement | Source finding |
| --- | --- |
| Wide banner, overlapping avatar, name and badges | Match in source structure: shared `ProfileIdentity` retains the cover and styled identity; card rules specify a 128px cover and 112px frame/96px image, followed by the compact achievement strip. More/close controls sit over the cover. Proportion and actual cropping remain unscored. |
| Mutual avatars and biography/contact | Match: the row uses actual returned mutual-friend avatars and count. Separate biography and editable public Discord contact appear when available. The existing short bio remains in the shared status bubble. No server count or fabricated profile photos are added. |
| Game collection row | Match: saved favorite games are returned in saved order, bounded to eight, with four cover previews and an accessible game-name list. A viewer's empty/hidden collection produces no row; an owner can open the board from the empty-state action. Explicitly hidden or omitted saved favorite widgets remain hidden, matching board normalization. |
| Current activity | Match: only `in_game` with a known catalogue game produces the row; `tod` resolves to the existing Truth or Dare asset. Unknown/offline activity is omitted. No elapsed duration is invented. The action selects the full profile's activity tab. |
| Bottom messaging and social controls | Acceptable adaptation to existing product flows: friendship actions retain their state-aware handlers; the composer-shaped button opens the real messenger without sending. Guests and blocked relations cannot use messaging. Owner controls expose the supported status choices and existing profile/friend/sign-out paths. |
| TYPE, MATERIAL, GROUND | Acceptable adaptation required by the user's light PartyChaos direction: local Party Nunito, real avatar/frame and game assets, mint/warm-white surfaces and scoped lilac controls replace Discord's dark photographic treatment. This is established by source, not a pixel or visual-equivalence judgment. |

## ceiling

No material source defect found. The card-specific selectors override shared compact/bubble sizing and the larger full-dialog avatar rules; full-profile layout rules remain scoped to the full/sidebar variants. The root uses border-box sizing inside the viewport clamp and retains bounded scrolling. Shared focus-visible/disabled styles apply to the new controls, coarse-pointer targets have explicit overrides, failed status updates keep the picker open, and Escape closes that group while restoring trigger focus without propagating to card dismissal. Loading/error/retry, hover/pin behavior, request cancellation and full-to-mini reload remain connected. Actual density, contrast after rendering, touch feel, focus movement and scroll behavior cannot be scored from source.

## material_fixes

None within the reviewed source scope. Independently ran `node --test server/test/mini-profile.test.js server/test/profile-social-actions.test.js server/test/guest-profiles.test.js server/test/profile-reference.test.js`: **24/24 pass**. Coverage includes saved/hidden collection DTOs, invisible activity suppression, blocked early minimal DTOs, known-catalogue activity, accessible collection content, picker failure/success/Escape handlers, friendship states and guest profile eligibility. Component tests use SSR or mocked hook/event boundaries, not a browser DOM. Root reports **100/100** full tests; its passing 1389-module build (14.06s, existing bundle warning) predates only the border-box rule and the two added tests. The existing narrow detector records **0 primary / 31 advisory** findings; no second detector was run. Current rendered desktop/mobile fit, physical touch, assistive technology and cross-browser behavior remain unverified and outside this disposition.

## keep

Preserve the reference's banner-to-identity-to-social/content-to-message order, the shared PartyChaos identity, actual saved collections and catalogue assets, and the existing privacy, friend, message and dismissal paths.
