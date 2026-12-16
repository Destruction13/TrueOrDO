export const FACE_CHANNELS = Object.freeze({
  eyeBlinkLeft: ["eyeBlinkLeft", "BlinkL"],
  eyeBlinkRight: ["eyeBlinkRight", "BlinkR"],
  jawOpen: ["jawOpen", "MouthOpen"],
  mouthClose: ["mouthClose"],
  mouthSmileLeft: ["mouthSmileLeft"],
  mouthSmileRight: ["mouthSmileRight"],
  mouthFunnel: ["mouthFunnel"],
  mouthPucker: ["mouthPucker"],
  browInnerUp: ["browInnerUp"],
  browDownLeft: ["browDownLeft"],
  browDownRight: ["browDownRight"],
  lookLeft: ["lookLeft", "LookLeft"],
  lookRight: ["lookRight", "LookRight"],
});

const clampWeight = value => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

export function createFacialController(model) {
  const targets = new Map();
  model.traverse(object => {
    if (!object.morphTargetDictionary || !object.morphTargetInfluences) return;
    for (const [name, index] of Object.entries(object.morphTargetDictionary)) {
      if (!targets.has(name)) targets.set(name, []);
      targets.get(name).push({ weights: object.morphTargetInfluences, index });
    }
  });

  const bindings = Object.fromEntries(
    Object.entries(FACE_CHANNELS).map(([channel, aliases]) => [
      channel,
      aliases.flatMap(name => targets.get(name) ?? []),
    ]),
  );
  const available = Object.keys(bindings).filter(channel => bindings[channel].length > 0);
  const state = {};

  function write(slots, value) {
    for (const { weights, index } of slots) weights[index] = value;
  }

  function apply(values = {}, dt = 0) {
    const blend = dt > 0 ? -Math.expm1(-22 * dt) : 1;
    for (const channel of available) {
      if (!Object.hasOwn(values, channel)) continue;
      const desired = clampWeight(values[channel]);
      const current = state[channel] ?? bindings[channel][0].weights[bindings[channel][0].index];
      state[channel] = current + (desired - current) * blend;
      write(bindings[channel], state[channel]);
    }
    for (const [channel, corrective] of [
      ["eyeBlinkLeft", "BlinkCorrectL"],
      ["eyeBlinkRight", "BlinkCorrectR"],
    ]) {
      if (!Object.hasOwn(values, channel)) continue;
      const amount = state[channel] ?? 0;
      write(targets.get(corrective) ?? [], 4 * amount * (1 - amount));
    }
  }

  return { available, apply };
}
