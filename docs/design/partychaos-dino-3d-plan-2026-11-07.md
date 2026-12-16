# Interactive dinosaur character — requested work

Status: SUPERSEDED by the user's later MASTER-only brief. The earlier authorized generation succeeded (task `01a1b32e-de75-77b0-8fdd-396139e82f56`, 30 credits consumed, balance 70). The source is preserved as `work/meshy/dino/outputs/meshy-original.glb`. Experimental browser/rig assets were archived and removed from the active website. No further optimization, rigging, animation or website integration is authorized. The sections below describe the historical request, not the current plan. Current plan: `partychaos-dino-master-2026-11-07.md`.

## References and identity

The user supplied `~/Downloads/PartyChaos-dino-references.zip`, containing three PNGs and no written instructions. The original front image is the neutral-face authority. Four turnaround panels show front, side, back and three-quarter views; their closed-eye/open-mouth laugh is an expression reference rather than the neutral state. Preserve orange scales, cream muzzle/belly, gold horns, magenta hair/tail tufts, wings, purple eyes, headphones, star details, vest and sneakers.

`work/meshy/dino/prepare_references.py` deterministically extracts all four panels. The submitted set is the main front image followed by side, back and three-quarter. Output files and source hashes/crop coordinates are recorded in `work/meshy/dino/references/manifest.json`. No reference was redrawn.

## Paid step awaiting approval

- Official local Meshy MCP tool: `meshy_multi_image_to_3d`.
- Meshy 7.1, standard geometry, PBR via Meshy 7 texture model, 2K textures, 30,000-triangle remesh target, original pre-remesh model retained, A-pose, GLB export.
- Disable image enhancement to preserve deliberate styling. Primary front image defines open eyes and neutral relaxed smile.
- Exact request: `work/meshy/dino/generation-request.json`, currently `approval.status: pending`.
- One generation costs 20 mesh + 10 texture = **30 credits**. Balance preflight returned **100**. A successful run should leave **70**; compare the actual consumed credits and balance afterward.
- No automatic retry or other paid step is authorized. Every additional paid iteration needs its own cost and confirmation.

## Automatic local work after generation

Inspect topology, components, materials and front/side silhouette against the supplied character. Keep high-detail original and create a browser GLB. Target approximately 20–35K triangles and textures at most 2K, reducing mobile texture resolution where suitable; measure actual bytes/draw calls instead of assuming.

Create a local deformation/face rig automatically, using Blender Python if necessary. Eyes need actual movable eyeballs/pupils and eyelid geometry or morph targets. Mouth and expressions require actual geometry or morph targets; a painted face alone does not satisfy the request. Assess generated face topology before choosing separation, repair or a further approved iteration. Do not label a texture-only approximation as successful.

Add an isolated lazily loaded React Three Fiber scene in the existing hero artwork region, preserving header, headline, badge, actions, game-menu behavior and other screens. Scope day/night visual controls to the scene and any minimum necessary theme surface. Animate real lighting/material properties through the theme transition, never substitute a rendered day/night picture. Day: warm sun, PBR reflections, contact shadows. Night: navy ground, violet/cyan lights, targeted emissive accents and moderate bloom.

Interactions: blink, pupils following cursor, small head turns, breathing, expression response to click/tap and a keyboard-accessible equivalent. Honor reduced motion; pause rendering offscreen/hidden; clamp DPR and expensive effects on mobile; provide a static fallback for unavailable WebGL or load failure. Fallback is an explicit compatibility state, not the theme implementation.

## Acceptance and open limitations

- Validate GLB structure/materials and actual face geometry/morph targets.
- Inspect light/dark desktop and phone, theme transition, eyes/mouth close-up, pointer/touch/keyboard response and reduced motion.
- Run build and relevant focused checks, report measured asset/scene budgets.
- Browser access was disabled in Work settings during the previous page refinement; recheck availability when UI verification starts.
- Blender was not found on PATH or in Program Files during preflight. An official local Blender runtime may be needed.
- Meshy MCP's Node transport now uses Windows system CA trust for HTTPS verification; no TLS verification is disabled.

Sources: https://docs.meshy.ai/en/api/multi-image-to-3d · https://docs.meshy.ai/en/api/pricing · https://docs.meshy.ai/en/api/rigging
