# PartyChaos dinosaur MASTER — current scope

Status: **no artistically accepted MASTER yet**. Attempt 01 (35 credits, task `01a1b355-dac3-7057-b64a-de446a95ac87`) was rejected on its first front render because an extra hand/arm appeared in front of the chest. Separately approved attempt 02 (35 credits, task `01a1b360-a4d0-77ca-9b72-3dd0a8e2a8c5`) removed that defect but duplicated belt charms, so it was rejected on the first Meshy preview and no Blender renders were started. Current actual balance: **0**. The initial browser attempt had used 30 credits; total authorized spend is 100. The latest unmodified 77,897,744-byte source is at `work/meshy/dino-master/attempt-02/outputs/partychaos_dino_MASTER.glb`, with hash, receipt, settings and quality report alongside. No automatic geometry cleanup, further paid generation or website integration was performed.

## Updated rejection rule

The user instructed us to stop evaluating a variant as soon as a substantial defect is visible in any one view, and move to a new attempt immediately. Accordingly the remaining render process was stopped; no facial/material diagnostics or further viewing of the rejected variant should delay the next attempt. Four renders happened to have completed before cancellation. Future attempts must render and inspect the neutral front FIRST and must not automatically queue every other view. Only a passing front proceeds to the remaining quality checks. Paid-generation approval remains separate unless the user explicitly replaces that limit with a budget for automatic retries.

Attempt 02 was separately approved by the user ("Запускай за 35 кредитов") and submitted as task `01a1b360-a4d0-77ca-9b72-3dd0a8e2a8c5`. Exact request: `work/meshy/dino-master/attempt-02/generation-request.json`. Retain the locked references and high-detail/no-remesh settings, omit `pose_mode` because the reference images already define an A-pose. This is a targeted hypothesis to avoid an extra pose conversion; the cause of the additional limb is not established. Authorized cost: another 35 credits. No automatic geometry cleanup of either immutable source is authorized or performed. The renderer now defaults to the front view only and requires an explicit choice for every later view.

## Authoritative request and identity

The user's later full request supersedes browser optimization, animation, rigging and website integration. Preserved verbatim at `work/meshy/dino-master/user-brief.ru.md`. The original `PartyChaos-dino-front.png` is the facial and design authority. The older laughing turnaround is construction evidence only.

Lock the large rounded head, short blunt muzzle, full peach cheeks, friendly closed smile, open purple eyes, two curved segmented gold horns, magenta sculptural hairstyle, orange scales, peach belly, small pink/gold wings, thick tail, black/purple star vest, headphones, jewelry, belt and detailed sneakers. No aggressive expression, long predatory snout or exposed teeth in the neutral state.

## New references and review

Built-in imagegen created the views sequentially, using the locked new front and then the previous views as constraints. Files: `work/meshy/dino-master/references/{front,right,back,left}.png`. Exact prompts and provenance are in that directory's `prompts.json`; dimensions and SHA256 hashes are in `preflight.json`.

All four outputs are **1086 × 1448**, despite requesting a native height of at least 2048 when available. They have not been artificially enlarged or advertised as 2K. They are AI-derived concepts, not renders of a finished 3D model.

Visual review: the same two horns, head mass, short muzzle, open violet eyes, closed smile, wing construction, magenta hair, scales, costume colors and shoe design are present. Right view faces image-left, left view faces image-right. Both use the same substantial upcurving tail with peach underside and magenta dorsal tufts. Back view centers the foreshortened tail, shows two wings and one large star on the vest. A silver chain/gold star belongs to the character's anatomical right hip, visible on image-left in front and image-right in back; the left profile correctly shows a plain loop. Arms use the same relaxed A-pose, projected nearly vertically in side view. There are no cropped horns, tail tips or soles.

Small sculptural hair locks, horn band spacing and decorative studs are not guaranteed to correspond pixel-for-pixel between generated views. The set is visually consistent enough for one reviewed reconstruction attempt, not mathematically guaranteed geometry. The new 3D result must still pass the stricter facial comparison before acceptance.

## Concrete paid request

`work/meshy/dino-master/generation-request.json` contains the exact pending MCP call: Meshy 7.1, four views (front first), Ultra `geometry_resolution: 2k`, Meshy 7 texture model, 4K texture resolution, PBR enabled, Image Enhancement disabled, relaxed A-pose, GLB export, **should_remesh: false**. There is no target polygon count, decimation level, Low Poly setting, compression or resizing.

The Multi-Image API exposes Ultra 2K geometry; it does not expose Ultra 4K. The API has no separate effective `High Detail` selector: the deprecated `model_type` does nothing. The meaningful quality settings here are Meshy 7.1, Ultra 2K and no remesh. No single-view substitution is proposed.

Cost: mesh 20 + Ultra pass 5 + 4K/PBR textures 10 = **35 credits**. Previous 30-credit approval was already consumed by the earlier task and cannot be reused. Last observed balance was 70; the read-only preflight checks it again. Expected balance after this new successful run: 35. No automatic retries or separate paid operations are authorized.

Sources: [Multi-Image API](https://docs.meshy.ai/en/api/multi-image-to-3d), [pricing](https://docs.meshy.ai/en/api/pricing). Texture 8K is available at additional cost, but the requested 4K setting is retained.

## Immutable master and quality gate after approval

Download the generated GLB directly to `work/meshy/dino-master/outputs/partychaos_dino_MASTER.glb`, retain exactly the downloaded bytes and record SHA256. No Blender re-export may overwrite it. Preserve the raw API request, response, actual consumed credits, returned PBR maps and actual texture sizes. No Remesh, Decimate, geometry simplification, material simplification, texture downscaling, compression, rigging, animation, mobile version or site integration.

Import a separate viewing scene in Blender. Use soft neutral white illumination and plain background; render front, right, back and three-quarter, plus an unretouched facial close-up. No neon, bloom, blur or decorative effects. Inspect geometry without normals and base color separately to distinguish actual structure from painted lighting. Prioritize resemblance of muzzle, cheeks, smile and eyes before costume completeness. Check horns, hair, wings, tail, proportions, scales, leather, metal, jewelry and sneakers; note every missing or fused element. Verify actual normal/metallic/roughness maps and whether highlights/shadows remain baked into albedo. Do not alter materials to make the source look better without labeling a separate proposal.

The earlier standard/30K/2K result fails the current facial standard: the mouth is permanently open and the irises/muzzle are distorted. It remains a historical test, not a MASTER. The new generation may also fail; technical GLB validity does not count as artistic acceptance. After one new generation, show the neutral renders, source GLB and honest comparison, then stop for the user's assessment. Any retexture or new paid reconstruction requires a separate cost and approval.

## Website state

The earlier DinoHero replacement was undone. Existing accepted hero illustration, header, headline, CTA and game-menu behavior remain active. Experimental components and browser assets are preserved in `work/meshy/dino-master/archive-previous-browser-work/`, outside the client source/public directories. Production build passes; the preexisting CSS brace warning and large legacy chunks remain outside this scope.
