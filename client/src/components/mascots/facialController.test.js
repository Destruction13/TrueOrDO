import assert from "node:assert/strict";
import { test } from "node:test";
import { createFacialController } from "./facialController.js";

const mesh = names => ({
  morphTargetDictionary: Object.fromEntries(names.map((name, index) => [name, index])),
  morphTargetInfluences: names.map(() => 0),
});

test("binds left and right independently and reaches each inspection level", () => {
  const left = mesh(["BlinkL", "BlinkCorrectL"]);
  const right = mesh(["eyeBlinkRight", "BlinkCorrectR"]);
  const controller = createFacialController({ traverse: fn => [left, right].forEach(fn) });

  for (const weight of [0, .25, .50, .75, 1]) {
    controller.apply({ eyeBlinkLeft: weight, eyeBlinkRight: 1 - weight });
    assert.deepEqual(left.morphTargetInfluences, [weight, 4 * weight * (1 - weight)]);
    assert.deepEqual(right.morphTargetInfluences, [1 - weight, 4 * weight * (1 - weight)]);
  }
});

test("binds the same expression across meshes and reports only authored channels", () => {
  const head = mesh(["MouthOpen", "mouthSmileLeft", "browInnerUp"]);
  const crease = mesh(["MouthOpen"]);
  const controller = createFacialController({ traverse: fn => [head, crease].forEach(fn) });
  controller.apply({ jawOpen: .55, mouthSmileLeft: .4, browInnerUp: .2, mouthClose: 1 });
  assert.deepEqual(head.morphTargetInfluences, [.55, .4, .2]);
  assert.deepEqual(crease.morphTargetInfluences, [.55]);
  assert.deepEqual(controller.available, ["jawOpen", "mouthSmileLeft", "browInnerUp"]);
  controller.apply({ jawOpen: 3 }, .03);
  assert(head.morphTargetInfluences[0] > .55 && head.morphTargetInfluences[0] < 1);
  assert.equal(head.morphTargetInfluences[0], crease.morphTargetInfluences[0]);
  controller.apply({ jawOpen: Infinity });
  assert.equal(head.morphTargetInfluences[0], 0);
});
