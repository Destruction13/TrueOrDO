import tracks from './tracks.json';

const radians = degrees => degrees * Math.PI / 180;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const { shoulder, elbow } = tracks.bind;
const upperLength = Math.hypot(elbow[0] - shoulder[0], elbow[1] - shoulder[1]);

/** Aim the forearm and index finger along a line to a desktop control.
 * The shoulder is in rig units and the target is in 512×768 canvas pixels.
 * Targets may be outside the canvas. Angles are absolute and in radians.
 */
export function pointingArm(root, target) {
  // Match the camera transform in acting.mjs.
  const x = (target[0] * 2 - 25) / .875;
  const y = (target[1] * 2 - 144) / .875;
  const dx = x - root[0], dy = y - root[1];
  const slope = Math.atan2(dy, Math.max(dx, 100));
  const reach = clamp((465 - target[0]) / 65, 0, 1);
  const upper = clamp(radians(55 + 12 * reach) + .51 * slope, radians(27), radians(79));
  const elbowX = root[0] + Math.cos(upper) * upperLength;
  const elbowY = root[1] + Math.sin(upper) * upperLength;
  const aim = Math.atan2(y - elbowY, Math.max(1, x - elbowX));
  const flex = clamp(upper - aim, radians(13), radians(106));
  const wrist = clamp(aim - (upper - flex), radians(-13), radians(13));
  return { upper, flex, wrist };
}
