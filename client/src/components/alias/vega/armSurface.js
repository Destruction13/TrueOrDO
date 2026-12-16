import tracks from './tracks.json';

const { surface, bind } = tracks;
const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const upperLength = distance(bind.shoulder, bind.elbow);
const forearmLength = distance(bind.elbow, bind.wrist);
export const forearmBind = Math.atan2(bind.wrist[1] - bind.elbow[1], bind.wrist[0] - bind.elbow[0]);

function move([x, y], angle, amount) {
  return [x + Math.cos(angle) * amount, y + Math.sin(angle) * amount];
}

function widths(station) {
  const first = surface.sections[0];
  if (station <= surface.capCenter) {
    const t = (station - surface.capCenter) / (surface.capCenter - surface.start);
    const extent = Math.max(.004, Math.sqrt(Math.max(0, 1 - t*t)));
    return [first[1] * extent, first[2] * extent];
  }
  const index = surface.sections.findIndex(([end]) => station <= end);
  const [from, inner, outer] = surface.sections[index - 1];
  const [to, nextInner, nextOuter] = surface.sections[index];
  const t = (station - from) / (to - from);
  const mix = t*t*(3 - 2*t);
  return [inner + (nextInner - inner) * mix, outer + (nextOuter - outer) * mix];
}

const count = Math.ceil((surface.end - surface.start) / 5);
const sections = Array.from({ length: count + 1 }, (_, index) => {
  const u = index / count;
  const station = surface.start + (surface.end - surface.start) * u;
  return { u, station, width: widths(station) };
});

function fillet(joint, station, before, after, radius) {
  const angle = after - before;
  const side = Math.sign(angle);
  const trim = radius * Math.tan(Math.abs(angle) / 2);
  const start = move(joint, before, -trim);
  const circle = move(start, before + side * Math.PI / 2, radius);

  return {
    entry: station - trim,
    at(s) {
      if (s <= station - trim) return [move(joint, before, s - station), before];
      if (s >= station + trim) return [move(joint, after, s - station), after];
      // The arc meets both segments tangentially. Its inner radius exceeds
      // the thickness of the skin even at the tightest bend.
      const tangent = before + angle * (s - station + trim) / (2 * trim);
      return [move(circle, tangent - side * Math.PI / 2, radius), tangent];
    },
  };
}

export function armSurface(root, upper, flex, wristBend, handOpen) {
  const lower = upper - flex;
  const elbow = move(root, upper, upperLength);
  const wrist = move(elbow, lower, forearmLength);
  const palm = lower + wristBend;
  const wristStation = upperLength + forearmLength;
  const elbowCurve = fillet(elbow, upperLength, upper, lower, surface.radius);
  const wristCurve = fillet(wrist, wristStation, lower, palm, 43);

  const rows = sections.map(({ u, station, width }) => {
    const [center, tangent] = (station < wristCurve.entry ? elbowCurve : wristCurve).at(station);
    // The relaxed drawing is narrower on one side at its wrist anchor.
    // Narrow the last section into the shared overlap before drawing it.
    const t = Math.min(1, Math.max(0, (station - wristStation + 24) / 19));
    const relax = (1 - handOpen) * t*t*(3 - 2*t);
    return {
      u, station,
      inner: move(center, tangent - Math.PI / 2, width[0] + 2 * relax),
      outer: move(center, tangent + Math.PI / 2, width[1] - 5 * relax),
    };
  });
  return { rows, wrist, palm };
}
