disposition: ship

Scope: source-only review of the latest drag, arrow-removal and full-profile avatar corrections. Browser access is disabled; there are no corrected rendered captures. This disposition accepts the reviewed source and regressions, not runtime or visual behavior. The earlier `profile-polish` captures show the previous implementation only.

## persistence

Pass within scope. `client/PRODUCT.md`, `client/DESIGN.md` and the profile surface brief retain the accepted PartyChaos world. This is a bounded correction of the existing code-led surface; no new visual world, backend change, account mutation or commercial capability is introduced.

## fidelity

| Requirement | Source finding |
| --- | --- |
| External widget grip and reliable vertical targeting | Match: `ProfileDrag.jsx` selects the widget-specific collision path; `verticalDropTarget` accepts the 44px outside gutter and chooses the row by pointer Y, including unequal widget heights. The installed dnd-kit measures droppable rectangles without sortable transforms and adjusts them for ancestor scrolling. |
| Restrained scrolling during drag | Match: only the nearest ancestor with actual vertical overflow is eligible. Pointer scrolling requires the pointer inside that scroller; the vertical threshold is 8%, interval 16ms and acceleration 3. Layout-shift compensation is disabled; widget drag transforms retain only Y. |
| Remove move-up arrows | Match: game controls, widget handles and the widget picker contain no move-up buttons. Pointer grips and keyboard sorting remain available. |
| Significantly larger avatar in the full dialog | Match in source: the full-dialog frame grows from 120px to 176px and the image from 100px to 152px; the narrow breakpoint uses 156px/136px. The scoped selectors override legacy bubble and mobile sizing. Narrow portraits can wrap the status bubble. Visual proportion against the supplied Discord reference remains unscored. |
| TYPE, MATERIAL, GROUND | Preserved in source: the existing Party Nunito profile treatment, shared avatar-frame artwork and mint/warm-white surfaces remain. The supplied Discord image is a layout/scale reference, not authority to replace PartyChaos colors or assets. |

## ceiling

The correction addresses the requested interaction causes at their shared source. Nested game and widget DndContexts remain isolated, with the shared interaction lock and acknowledged save/rollback path retained. Keyboard collision falls back to dnd-kit's sortable coordinates; manual focus restoration uses `preventScroll` on cancel, unchanged/outside drop and save completion. No material source defect was found. The rendered avatar composition, actual drag feel and scroll stability remain unverified because browser access is disabled.

## material_fixes

None within the reviewed source scope. Independently ran `node --test server/test/profile-drag.test.js server/test/profile-drag-interaction.test.js server/test/profile-reference.test.js`: **15/15 pass**. The regressions exercise external-grip targeting, unequal rows, nearest-scroller eligibility, outside/cancel no-ops, one committed order, `preventScroll` focus restoration, retained collection metadata and hidden widget slots. Handler tests mock the sensor/DOM boundary and do not establish physical pointer, keyboard or touch behavior in a browser. Root reports **94/94** full tests, a passing 1387-module production build (14.91s, existing bundle warning) and passing diff checks. The existing one-time detector has **0 primary / 43 advisory** findings; no second scan was run. Assistive technology, physical touch, cross-browser behavior and visual acceptance remain outside this disposition.

## keep

Preserve the mint PartyChaos identity, left identity/right board composition, outside widget dots, transparent game grips, isolated collection sorting and metadata-preserving acknowledged saves.
