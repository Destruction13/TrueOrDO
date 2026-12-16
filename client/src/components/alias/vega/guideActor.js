// Browser renderer adapted from PartyChaos-CharacterLab's accepted 2D Vega pilot.
import { armSurface, forearmBind } from "./armSurface";
import { pointingArm } from "./guidePoint";
import tracks from "./tracks.json";
import faceLayout from "./faceLayout.json";

const { shoulder, wrist } = tracks.bind;
const hip = [482, 799];
const neck = [460, 410];
const toRadians = degrees => degrees * Math.PI / 180;
const lerp = (a, b, amount) => a + (b - a) * amount;
const smooth = t => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

const { clips } = tracks;

const clipDuration = name => clips[name].at(-1).at;

function blendPose(a, b, progress) {
  return Object.fromEntries(Object.keys(a).map(field => [field, lerp(a[field], b[field], progress)]));
}

function actingPose(action, t, idleTime) {
  const sway = Math.sin(idleTime / 740);
  const breath = Math.sin(idleTime / 515);
  const idle = { at: 0, ...tracks.idle, x: sway * 8, turn: sway * 1.5,
    nod: -sway * 2, y: breath * 5, upper: tracks.idle.upper + sway * 2,
    flex: tracks.idle.flex + breath * 1.5, wrist: tracks.idle.wrist + sway * 2 };
  if (!action) return idle;
  const track = clips[action];
  const index = track.findIndex(k => k.at > t);
  if (index <= 0) return idle;
  const a = track[index - 1], b = track[index];
  const progress = smooth((t - a.at) / (b.at - a.at));
  const blend = smooth(t / 125) * smooth((track.at(-1).at - t) / 195);
  return blendPose(idle, blendPose(a, b, progress), blend);
}
function rotate([x, y], [px, py], angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c];
}

function mixPoint(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
}

function bodyTransforms(pose) {
  const bodyAngle = toRadians(pose.turn);
  const headAngle = toRadians(pose.nod);
  const trunk = point => {
    const [x, y] = rotate(point, hip, bodyAngle);
    return [x + pose.x, y + pose.y];
  };
  const head = point => trunk(rotate(point, neck, headAngle));
  const body = point => {
    const [x, y] = point;
    const grounded = smooth((y - 790) / 620);
    const lower = 1 - grounded;
    const leftLeg = 1 - smooth((x - 410) / 104);
    const step = grounded * leftLeg;
    const [tx, ty] = mixPoint(point, trunk(point), lower);
    const headWeight = 1 - smooth((y - 410) / 112);
    return mixPoint([tx + pose.step * step, ty - pose.lift * step], head(point), headWeight);
  };
  return { bodyAngle, headAngle, trunk, head, body };
}

function warpTriangle(ctx, img, uv, xy) {
  const [u, v, w] = uv, [a, b, c] = xy;
  const ux = v[0] - u[0], uy = v[1] - u[1];
  const vx = w[0] - u[0], vy = w[1] - u[1];
  const bx = b[0] - a[0], by = b[1] - a[1];
  const cx = c[0] - a[0], cy = c[1] - a[1];
  const det = ux * vy - vx * uy;
  const m11 = (bx * vy - cx * uy) / det;
  const m21 = (by * vy - cy * uy) / det;
  const m12 = (cx * ux - bx * vx) / det;
  const m22 = (cy * ux - by * vx) / det;

  ctx.save();
  ctx.beginPath();
  // Slightly overlap the triangle clips to cover antialiased raster cracks.
  const normals = xy.map(([x, y], i) => {
    const next = xy[(i + 1) % 3];
    const dx = next[0] - x, dy = next[1] - y;
    const length = Math.hypot(dx, dy);
    return [dy / length, -dx / length];
  });
  xy.forEach(([x, y], i) => {
    const n = normals[i], previous = normals[(i + 2) % 3];
    const amount = 1.6 / Math.max(.13, 1 + n[0] * previous[0] + n[1] * previous[1]);
    ctx.lineTo(x + (n[0] + previous[0]) * amount, y + (n[1] + previous[1]) * amount);
  });
  ctx.closePath();
  ctx.clip();
  ctx.transform(m11, m21, m12, m22,
    a[0] - m11 * u[0] - m12 * u[1], a[1] - m21 * u[0] - m22 * u[1]);
  ctx.drawImage(img, 0, 0, img.width * 2, img.height * 2);
  ctx.restore();
}

function drawArm(ctx, sprite, { rows }) {
  const width = sprite.width * 2, height = sprite.height * 2;
  ctx.save();
  // Clip once at the continuous outline. Triangle overlap only affects the
  // opaque paint inside it, so a second translucent edge cannot build up.
  ctx.beginPath();
  ctx.moveTo(...rows[0].inner);
  for (const row of rows) ctx.lineTo(...row.inner);
  for (let i = rows.length - 1; i >= 0; i--) ctx.lineTo(...rows[i].outer);
  ctx.closePath();
  ctx.clip();
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    const u = a.u * width, v = b.u * width;
    warpTriangle(ctx, sprite, [[u, 0], [v, 0], [v, height]], [a.inner, b.inner, b.outer]);
    warpTriangle(ctx, sprite, [[u, 0], [v, height], [u, height]], [a.inner, b.outer, a.outer]);
  }
  ctx.restore();
}

function mesh(rows, columns) {
  const points = rows.flatMap(y => columns.map(x => [x, y]));
  const triangles = [];
  for (let row = 0; row < rows.length - 1; row++) {
    for (let col = 0; col < columns.length - 1; col++) {
      const a = row * columns.length + col;
      const b = a + 1;
      const d = a + columns.length;
      const c = d + 1;
      triangles.push([a, b, c], [a, c, d]);
    }
  }
  return { points, triangles };
}

const bodyMesh = mesh([0, 410, 470, 540, 740, 850, 1020, 1190, 1360, 1536], [0, 410, 514, 1024]);
function skin(ctx, sprite, topology, project) {
  const points = topology.points.map(project);
  for (const tri of topology.triangles) {
    warpTriangle(ctx, sprite, tri.map(i => topology.points[i]), tri.map(i => points[i]));
  }
}

function animateMouth(ctx, atlas, closed) {
  if (closed <= .001) return;
  const columns = 5;
  const gutter = 2;
  const strideX = atlas.width / columns;
  const strideY = atlas.height / columns;
  const width = strideX - 2 * gutter;
  const height = strideY - 2 * gutter;
  const frame = closed * (columns ** 2 - 1);
  const first = Math.floor(frame);
  const fraction = frame - first;
  const draw = index => ctx.drawImage(
    atlas, (index % columns) * strideX + gutter, Math.floor(index / columns) * strideY + gutter,
    width, height, 292, 228, width * 2, height * 2,
  );
  draw(first);
  if (fraction <= .001) return;
  ctx.save();
  ctx.globalAlpha = fraction;
  draw(first + 1);
  ctx.restore();
}

const eyes = [
  {
    outline: new Path2D('M 296 255 C 301 240 326 226 354 223 C 373 221 390 231 403 247 C 377 255 343 270 309 269 C 303 268 298 264 296 255 Z'),
    iris: [370, 236, 15, 7], texture: 'iris-left', sclera: [351, 246, 63],
    patch: 'lid-left', hinge: [248, 420, 280, 258],
  },
  {
    outline: new Path2D('M 476 225 C 476 210 480 193 490 181 C 501 169 517 164 526 171 C 533 178 537 190 537 199 C 535 209 509 219 476 225 Z'),
    iris: [492, 201, 10, 6], texture: 'iris-right', sclera: [509, 196, 41],
    patch: 'lid-right', hinge: [453, 575, 242, 199],
  },
];

function gaze(ctx, eye, texture, x, y) {
  ctx.save();
  ctx.clip(eye.outline);
  const [cx, cy, r] = eye.sclera;
  const white = ctx.createRadialGradient(cx, cy - 5, 2, cx, cy, r);
  white.addColorStop(0, '#fff3df');
  white.addColorStop(.72, '#ebd3b8');
  white.addColorStop(1, '#bf9576');
  ctx.fillStyle = white;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const [bx, by, dx, dy] = eye.iris;
  ctx.drawImage(texture, bx + x * dx - texture.width / 2, by + y * dy - texture.height / 2);
  ctx.restore();
}
function face(ctx, images, { look, blink }) {
  for (const eye of eyes) {
    if (blink < 1) gaze(ctx, eye, images[eye.texture], ...look);
    if (blink <= 0) continue;
    const img = images[eye.patch];
    const [ox, oy] = faceLayout.patches[eye.patch];
    ctx.save();
    if (blink < 1) {
      const [left, right, lowerLeft, lowerRight] = eye.hinge;
      const level = -110 * (1 - blink);
      ctx.beginPath();
      ctx.moveTo(left - 10, oy);
      ctx.lineTo(right + 10, oy);
      ctx.lineTo(right + 10, lowerRight + level);
      ctx.quadraticCurveTo((left + right) / 2, (lowerRight + lowerLeft) / 2 + 18 + level,
        left - 10, lowerLeft + level);
      ctx.closePath();
      ctx.clip();
    }
    ctx.drawImage(img, ox, oy, img.width * 2, img.height * 2);
    ctx.restore();
  }
}

async function sprite(name) {
  const img = new Image();
  img.src = "/mascots/vega/guide/" + name + ".webp";
  await img.decode();
  return img;
}

function drawHand(ctx, arm, sprite) {
  ctx.save();
  ctx.translate(...arm.wrist);
  ctx.rotate(arm.palm - forearmBind);
  ctx.drawImage(sprite, 680 - wrist[0], 42 - wrist[1], sprite.width * 2, sprite.height * 2);
  ctx.restore();
}

export async function createGuideActor(canvas) {
  const names = ["iris-left", "iris-right", "lid-left", "lid-right", "body", "arm-strip",
    "mouth-atlas", "hand-open", "hand-relaxed", "hand-point"];
  const images = Object.fromEntries(await Promise.all(names.map(async name => [name, await sprite(name)])));
  const ctx = canvas.getContext("2d");

  return {
    waveDuration: clipDuration("wave"),
    render({ waveTime, exitWaveTime, idleTime, pointTarget, pointAmount, look, blink }) {
      const idle = actingPose(null, 0, idleTime);
      const pose = waveTime !== null ? actingPose("wave", waveTime, idleTime)
        : exitWaveTime !== null && exitWaveTime !== undefined && pointAmount < 1
          ? blendPose(actingPose("wave", exitWaveTime, idleTime), idle, pointAmount)
          : idle;
      const transforms = bodyTransforms(pose);
      const root = transforms.body(shoulder);
      let upper = toRadians(pose.upper) + transforms.bodyAngle;
      let flex = toRadians(pose.flex), bend = toRadians(pose.wrist);
      if (pointTarget && pointAmount > 0) {
        const aim = pointingArm(root, pointTarget);
        upper = lerp(upper, aim.upper, pointAmount);
        flex = lerp(flex, aim.flex, pointAmount);
        bend = lerp(bend, aim.wrist, pointAmount);
      }
      const arm = armSurface(root, upper, flex, bend, lerp(pose.handOpen, 1, pointAmount));
      const hand = pointAmount >= .38 ? "hand-point" : pose.handOpen > .5 ? "hand-open" : "hand-relaxed";
      ctx.setTransform(.5, 0, 0, .5, 0, 0);
      ctx.clearRect(0, 0, 1024, 1536);
      ctx.translate(25, 144);
      ctx.scale(.875, .875);
      drawArm(ctx, images["arm-strip"], arm);
      drawHand(ctx, arm, images[hand]);
      skin(ctx, images.body, bodyMesh, transforms.body);
      ctx.save();
      const [hx, hy] = transforms.head([0, 0]);
      ctx.translate(hx, hy);
      ctx.rotate(transforms.bodyAngle + transforms.headAngle);
      animateMouth(ctx, images["mouth-atlas"], pose.smile * (1 - pointAmount * .72));
      ctx.translate(-20, 0);
      face(ctx, images, { look, blink });
      ctx.restore();
    },
  };
}
