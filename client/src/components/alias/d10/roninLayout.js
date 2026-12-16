import baseline from "./roninLayout.json";
import { workshopAssets } from "../studio/workshopCatalog";
import { pageSizes } from "../studio/workshopPageSizes";

export const RONIN_PARTS = {
  blade: { label: "Клинок Ронина", width: 21, height: 414 },
  return: { label: "Ступенчатая пластина", width: 15, height: 411 },
  brace: { label: "Парные рёбра", width: 20, height: 20 },
  clamp: { label: "Верхний зажим", width: 29, height: 21 },
  "top-trim": { label: "Верхняя накладка", width: 296, height: 28 },
  "bottom-trim": { label: "Нижняя накладка", width: 296, height: 20 },
  text: { label: "Надпись", width: 180, height: 38 },
};

export function defaultRoninLayout() {
  return baseline.parts.map(part => ({ ...part }));
}

const svgLimit = 256 * 1024;

function svgDimensions(source) {
  if (typeof source !== "string" || !source.length || source.length > svgLimit || source.includes("<!ENTITY")) return null;
  const doc = new DOMParser().parseFromString(source, "image/svg+xml");
  const root = doc.documentElement;
  if (root.localName !== "svg" || root.namespaceURI !== "http://www.w3.org/2000/svg" ||
      doc.querySelector("parsererror, script, foreignObject, image, feImage, iframe, animate, animateTransform, animateMotion, set")) return null;
  const viewBox = (root.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  const pixels = key => {
    const value = root.getAttribute(key) || "";
    return /^(?:\d+(?:\.\d*)?|\.\d+)(?:px)?$/i.test(value) ? parseFloat(value) : 0;
  };
  let width = pixels("width"), height = pixels("height");
  if (!(width && height) && viewBox.length === 4) [, , width, height] = viewBox;
  if (![width,height].every(n => Number.isFinite(n) && n > 0)) return null;
  const fit = Math.min(1, 300 / Math.max(width, height));
  return { width: width * fit, height: height * fit };
}

export async function readRoninSvg(file) {
  if (file.size > svgLimit) throw new Error("Выберите SVG размером до 256 КБ.");
  const source = await file.text();
  const size = svgDimensions(source);
  if (!size) throw new Error("Нужен статический векторный SVG с viewBox или размерами, без встроенных картинок.");
  const label = file.name.replace(/\.svg$/i, "").trim().slice(0, 80) || "Своя деталь";
  return { type: "svg", artwork: { label, ...size, source } };
}

export function roninPartSpec(part) {
  return part.type === "svg" ? part.artwork : RONIN_PARTS[part.type] ?? workshopAssets[part.type];
}

export function validWorkshopLink(value) {
  if (!value) return true;
  if (typeof value !== "string" || value.length > 2048) return false;
  const url = value.trim();
  if (url.startsWith("#")) return true;
  try { return ["http:", "https:", "mailto:"].includes(new URL(url).protocol); } catch { return false; }
}

function validArtwork(art) {
  if (!art || typeof art.label !== "string" || !art.label.trim() || art.label.length > 80) return false;
  const size = svgDimensions(art.source);
  return !!size && size.width === art.width && size.height === art.height;
}

export function validRoninLayout(value) {
  if (value?.version !== 1 || value.frame !== "alias-ronin" || !Array.isArray(value.parts) || value.parts.length > 256 ||
      (value.scene !== undefined && !["page", "lobby"].includes(value.scene))) return false;
  const ids = new Set();
  const within = (n, low, high) => Number.isFinite(n) && n >= low && n <= high;
  const validPosition = p => ["top-left","top-right","bottom-left","bottom-right"].includes(p.anchor) &&
    within(p.x, -4096, 4096) && within(p.y, -4096, 4096) && within(p.scale, .15, 4) &&
    within(p.rotation, -360, 360) && typeof p.flip === "boolean" &&
    [p.width, p.height].every(n => n === undefined || within(n, .24, 27307));
  return value.parts.every(part => {
    if (!part || !(part.type === "svg" ? validArtwork(part.artwork) : Object.hasOwn(RONIN_PARTS, part.type) || Object.hasOwn(workshopAssets, part.type)) ||
        typeof part.id !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(part.id) || ids.has(part.id) ||
        !validPosition(part) || (part.mobile !== undefined && (!part.mobile || typeof part.mobile !== "object" ||
          Object.keys(part.mobile).some(key => !geometryKeys.includes(key)) || !validPosition({...part, ...part.mobile}))) ||
        (part.text !== undefined && (typeof part.text !== "string" || part.text.length > 240)) ||
        !validWorkshopLink(part.link)) return false;
    ids.add(part.id);
    return true;
  });
}

function sourceSize(part, frame) {
  const { width, height: nominalHeight } = roninPartSpec(part);
  // The two long plates follow the frame between its sockets. All other parts have fixed gauges.
  const height = (part.type === "blade" || part.type === "return") && frame.scene !== "page"
    ? Math.max(100, nominalHeight + frame.h - 550) : nominalHeight;
  return { width, height };
}

export function roninPartSize(part, frame) {
  const natural = sourceSize(part, frame || {h:550, w:824});
  return { width: (part.width ?? natural.width) * part.scale, height: (part.height ?? natural.height) * part.scale };
}

export function resizeRoninPart(part, axis, value, lock, frame) {
  const size = roninPartSize(part, frame);
  const other = axis === "width" ? "height" : "width";
  const clip = n => Math.max(1, Math.min(4096, n));
  let target = clip(value);
  if (lock) {
    const min = Math.max(1 / size[axis], 1 / size[other]);
    const max = Math.min(4096 / size[axis], 4096 / size[other]);
    target = size[axis] * Math.max(min, Math.min(max, target / size[axis]));
  }
  return { ...part, [axis]: target / part.scale,
    ...(lock ? { [other]: clip(size[other] * target / size[axis]) / part.scale } : {}) };
}

export function roninBounds(part, frame) {
  const source = sourceSize(part, frame);
  const width = part.width ?? source.width;
  const height = part.height ?? source.height;
  const radians = part.rotation * Math.PI / 180;
  const c = Math.abs(Math.cos(radians)), s = Math.abs(Math.sin(radians));
  const bw = (width * c + height * s) * part.scale;
  const bh = (width * s + height * c) * part.scale;
  const x = part.anchor.endsWith("right") ? frame.w - part.x - bw : part.x;
  const y = part.anchor.startsWith("bottom") ? frame.h - part.y - bh : part.y;
  return { source, width, height, bw, bh, x, y, cx: x + bw / 2, cy: y + bh / 2 };
}

export function reanchorRoninPart(part, anchor, frame) {
  const { x, y, bw, bh } = roninBounds(part, frame);
  const offset = n => Math.max(-4096, Math.min(4096, Math.round(n)));
  return { ...part, anchor,
    x: offset(anchor.endsWith("right") ? frame.w - x - bw : x),
    y: offset(anchor.startsWith("bottom") ? frame.h - y - bh : y) };
}

const geometryKeys = ["x", "y", "width", "height", "scale", "rotation", "flip", "anchor"];
const isPhonePage = frame => frame?.scene === "page" && frame.w === pageSizes.mobile.w;

export function workshopViewPart(part, frame) {
  if (!isPhonePage(frame)) return part;
  const desktop = roninBounds(part, pageSizes.desktop);
  const fit = Math.min(1, frame.w / desktop.bw, frame.h / desktop.bh);
  const place = (pos, measured, smaller, from, to) => {
    const ratio = measured >= from ? to / from : (to - smaller) / (from - measured);
    return Math.max(-4096, Math.min(4096, Math.round(pos * ratio)));
  };
  return { ...part,
    ...(fit < 1 ? {width:desktop.width*fit, height:desktop.height*fit} : {}),
    x: place(part.x, desktop.bw, desktop.bw*fit, pageSizes.desktop.w, frame.w),
    y: place(part.y, desktop.bh, desktop.bh*fit, pageSizes.desktop.h, frame.h), ...part.mobile };
}

export function editWorkshopPart(original, patch, frame) {
  if (!isPhonePage(frame)) return { ...original, ...patch };
  const view = workshopViewPart(original, frame);
  const mobile = { ...original.mobile };
  for (const key of geometryKeys) {
    if (patch[key] !== undefined && patch[key] !== view[key]) mobile[key] = patch[key];
  }
  const next = { ...original, mobile };
  if (patch.text !== undefined) next.text = patch.text;
  if (patch.link !== undefined) next.link = patch.link;
  return next;
}
