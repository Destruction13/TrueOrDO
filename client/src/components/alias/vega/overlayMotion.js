/**
 * Geometry for a transparent character placed over real interface controls.
 * All coordinates are CSS pixels in one viewport; metadata uses source pixels.
 * Times are seconds. No DOM access, animation timer, or layout mutation lives here.
 */

const EPSILON = 1e-6;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const lerp = (a, b, t) => a + (b - a) * t;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function point(value) {
  const result = Array.isArray(value) ? [value[0], value[1]] : [value?.x, value?.y];
  if (!result.every(Number.isFinite)) throw new TypeError("A finite [x, y] point is required");
  return result;
}

function rect(value, fallback) {
  if (!value) return fallback;
  const left = value.left ?? value.x ?? 0;
  const top = value.top ?? value.y ?? 0;
  const right = value.right ?? (left + value.width);
  const bottom = value.bottom ?? (top + value.height);
  if (![left, top, right, bottom].every(Number.isFinite)) throw new TypeError("A finite rectangle is required");
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function sourceBounds(clip) {
  const value = clip.bounds;
  if (Array.isArray(value)) return rect({ left: value[0], top: value[1], right: value[2], bottom: value[3] });
  return rect(value, rect({ width: clip.width, height: clip.height }));
}

function frameValue(frame) {
  if (Array.isArray(frame)) return frame.length > 2 ? frame.slice(1) : frame[1];
  if ("point" in frame) return frame.point;
  if ("value" in frame) return frame.value;
  if (Number.isFinite(frame.x) && Number.isFinite(frame.y)) return [frame.x, frame.y];
  if (Number.isFinite(frame.progress)) return frame.progress;
  throw new TypeError("A track frame requires point, value, progress, or x/y");
}

const frameTime = frame => Array.isArray(frame) ? frame[0] : frame.at ?? frame.time;

function interpolate(a, b, t) {
  if (Array.isArray(a) && Array.isArray(b)) return a.map((value, axis) => lerp(value, b[axis], t));
  return lerp(a, b, t);
}

/**
 * Linear interpolation deliberately preserves measured foot timing.
 * Accepted frames: {at,point:[x,y]}, {at,value:n}, {at,x,y}, [at,x,y].
 * The array must be sorted by time; out-of-range times hold its endpoint.
 */
export function sampleTrack(track, time, fallback = null) {
  if (!track?.length) return fallback;
  if (!Number.isFinite(time)) throw new TypeError("Track time must be finite");
  if (time <= frameTime(track[0])) return frameValue(track[0]);
  const last = track.length - 1;
  if (time >= frameTime(track[last])) return frameValue(track[last]);
  let left = 0, right = last;
  while (right - left > 1) {
    const middle = (left + right) >>> 1;
    if (frameTime(track[middle]) <= time) left = middle;
    else right = middle;
  }
  const start = frameTime(track[left]), end = frameTime(track[right]);
  const amount = end > start ? clamp((time - start) / (end - start), 0, 1) : 1;
  return interpolate(frameValue(track[left]), frameValue(track[right]), amount);
}

/** Snapshot a DOMRect before calling; no live element is retained here. */
export function targetPoint(target, alignment = [0.5, 0.5]) {
  if (Array.isArray(target) || (Number.isFinite(target?.x) && Number.isFinite(target?.y) && !Number.isFinite(target?.width))) return point(target);
  const box = rect(target);
  return [lerp(box.left, box.right, alignment[0]), lerp(box.top, box.bottom, alignment[1])];
}

/** Source anchor can be a measured track or a constant calibrated point. */
export function clipAnchor(clip, name, time = clip.duration ?? 0) {
  const fallback = clip.anchors?.[name];
  const value = sampleTrack(clip.tracks?.[name], time, fallback);
  if (value !== null && value !== undefined) return point(value);
  if (name === "root") {
    const box = sourceBounds(clip);
    return [(box.left + box.right) / 2, box.bottom];
  }
  throw new TypeError(`Clip is missing the calibrated ${name} anchor`);
}

export function sourceToViewport(sourcePoint, placement) {
  const [x, y] = point(sourcePoint);
  return [placement.x + x * placement.scale, placement.y + y * placement.scale];
}

export function viewportToSource(viewportPoint, placement) {
  if (!(placement.scale > 0)) throw new TypeError("Placement scale must be positive");
  const [x, y] = point(viewportPoint);
  return [(x - placement.x) / placement.scale, (y - placement.y) / placement.scale];
}

export function actorBounds(clip, placement) {
  const box = sourceBounds(clip);
  const [left, top] = sourceToViewport([box.left, box.top], placement);
  const [right, bottom] = sourceToViewport([box.right, box.bottom], placement);
  return rect({ left, top, right, bottom });
}

function paddedViewport(viewport, margin) {
  const box = rect(viewport);
  return rect({ left: box.left + margin, top: box.top + margin, right: box.right - margin, bottom: box.bottom - margin });
}

function overflow(box, viewport) {
  return {
    left: Math.max(0, viewport.left - box.left),
    top: Math.max(0, viewport.top - box.top),
    right: Math.max(0, box.right - viewport.right),
    bottom: Math.max(0, box.bottom - viewport.bottom),
  };
}

function fits(box, viewport) {
  return Object.values(overflow(box, viewport)).every(value => value < 0.05);
}

/**
 * Idle placement may be clamped. A pointing placement must instead be solved by
 * placeAtTarget: clamping its origin afterwards would detach the fingertip.
 */
export function clampPlacement({ clip, placement, viewport, margin = 12 }) {
  const available = paddedViewport(viewport, margin);
  const bounds = actorBounds(clip, placement);
  const axis = (start, end, low, high) => end - start <= high - low
    ? clamp(0, low - start, high - end)
    : (low + high - start - end) / 2;
  const dx = axis(bounds.left, bounds.right, available.left, available.right);
  const dy = axis(bounds.top, bounds.bottom, available.top, available.bottom);
  const result = { ...placement, x: placement.x + dx, y: placement.y + dy };
  result.bounds = actorBounds(clip, result);
  return { ...result, fits: fits(result.bounds, available), shift: [dx, dy], overflow: overflow(result.bounds, available) };
}

/**
 * Position a calibrated fingertip exactly at a DOM target. Only uniform scale
 * changes are allowed. It never cheats by warping an arm or shifting the target.
 * When the target and whole body cannot fit, fits=false is returned explicitly.
 */
export function placeAtTarget({ clip, target, viewport, scale = 0.45, minScale = 0.2, maxScale = scale,
  margin = 12, time = clip.duration ?? 0, anchor = "fingertip", alignment = [0.5, 0.5], offset = [0, 0] }) {
  const local = clipAnchor(clip, anchor, time), destination = targetPoint(target, alignment);
  destination[0] += offset[0]; destination[1] += offset[1];
  const bounds = sourceBounds(clip), available = paddedViewport(viewport, margin);
  let low = Math.max(EPSILON, minScale), high = Math.max(low, maxScale);
  // Each inequality is a * scale >= b. Intersect their valid scale ranges.
  function constrain(a, b) {
    if (Math.abs(a) < EPSILON) { if (b > EPSILON) high = -1; }
    else if (a > 0) low = Math.max(low, b / a);
    else high = Math.min(high, b / a);
  }
  constrain(bounds.left - local[0], available.left - destination[0]);
  constrain(local[0] - bounds.right, destination[0] - available.right);
  constrain(bounds.top - local[1], available.top - destination[1]);
  constrain(local[1] - bounds.bottom, destination[1] - available.bottom);
  const feasible = high >= low;
  const resolvedScale = feasible ? clamp(scale, low, high) : clamp(scale, Math.max(EPSILON, minScale), Math.max(minScale, maxScale));
  const placement = { x: destination[0] - local[0] * resolvedScale, y: destination[1] - local[1] * resolvedScale, scale: resolvedScale };
  const worldBounds = actorBounds(clip, placement);
  return {
    ...placement, bounds: worldBounds, fits: feasible && fits(worldBounds, available),
    anchor: sourceToViewport(local, placement), target: destination,
    anchorError: distance(sourceToViewport(local, placement), destination),
    overflow: overflow(worldBounds, available), scaleRange: [low, high],
  };
}

function pathProgress(clip, time, start, end) {
  const travel = clip.tracks?.travel;
  if (travel?.length) return clamp(sampleTrack(travel, time, 0), 0, 1);
  // Constant speed is the honest default. Ease only when authored into the clip.
  return clamp((time - start) / Math.max(EPSILON, end - start), 0, 1);
}

/**
 * Map a clip's measured root to a world route, removing baked-in root drift.
 * A scalar travel track (0..1) can encode measured stance timing. Do not apply
 * CSS easing to the returned transform: it would slide the planted feet.
 * A route longer than the clip's actual stride still needs more walk cycles;
 * inspectRoute reports that slide rather than claiming arbitrary retargeting.
 */
export function routePose({ clip, time, from, to, scale = 0.45, start = 0, end = clip.duration ?? 1,
  viewport, margin = 12, clampToViewport = false }) {
  const origin = point(from), destination = point(to), t = clamp(time, 0, clip.duration ?? end);
  const progress = pathProgress(clip, t, start, end);
  const root = [lerp(origin[0], destination[0], progress), lerp(origin[1], destination[1], progress)];
  const localRoot = clipAnchor(clip, "root", t);
  let placement = { x: root[0] - localRoot[0] * scale, y: root[1] - localRoot[1] * scale, scale };
  if (viewport && clampToViewport) placement = clampPlacement({ clip, placement, viewport, margin });
  const feet = {};
  for (const name of ["leftFoot", "rightFoot"]) {
    if (clip.tracks?.[name]?.length || clip.anchors?.[name]) feet[name] = sourceToViewport(clipAnchor(clip, name, t), placement);
  }
  const activeContacts = (clip.contacts ?? []).filter(contact => t >= contact.start && t <= contact.end);
  const bounds = actorBounds(clip, placement);
  return {
    ...placement, progress, time: t, root: sourceToViewport(localRoot, placement),
    feet, contacts: activeContacts.map(contact => contact.foot), bounds,
    fits: viewport ? fits(bounds, paddedViewport(viewport, margin)) : true,
  };
}

/**
 * Sample a proposed route to measure contact drift and endpoint accuracy.
 * contacts metadata: [{foot:'leftFoot',start:1.0,end:1.35}, ...].
 * maxStanceDrift is accumulated displacement within each planted interval,
 * not merely a small per-frame delta. A valid geometry report is not visual QA.
 */
export function inspectRoute(options, { fps = 30, contactTolerance = 2 } = {}) {
  const start = options.start ?? 0, end = options.end ?? options.clip.duration ?? 1;
  const count = Math.max(1, Math.ceil((end - start) * fps));
  const poses = Array.from({ length: count + 1 }, (_, i) => routePose({ ...options, time: lerp(start, end, i / count) }));
  const contactReports = (options.clip.contacts ?? []).map(contact => {
    const samples = poses.filter(pose => pose.time >= contact.start && pose.time <= contact.end && pose.feet[contact.foot]);
    const first = samples[0]?.feet[contact.foot];
    return {
      ...contact, samples: samples.length,
      drift: first ? Math.max(0, ...samples.map(pose => distance(first, pose.feet[contact.foot]))) : null,
    };
  });
  const measuredContacts = contactReports.filter(contact => contact.drift !== null);
  const maxStanceDrift = measuredContacts.length ? Math.max(...measuredContacts.map(contact => contact.drift)) : null;
  const requestedEnd = point(options.to), actualEnd = poses.at(-1).root;
  return {
    frames: poses.length, fps, allFinite: poses.every(pose => [pose.x, pose.y, pose.scale, ...pose.root].every(Number.isFinite)),
    allVisible: poses.every(pose => pose.fits), endpointError: distance(requestedEnd, actualEnd),
    maxStanceDrift, contactTolerance, contactsMeasured: measuredContacts.length,
    contactPass: maxStanceDrift === null ? null : maxStanceDrift <= contactTolerance,
    contacts: contactReports,
  };
}
