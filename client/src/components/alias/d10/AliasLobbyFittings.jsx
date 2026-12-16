import layout from "./lobbyWorkshopLayout.json";
import { roninBounds, roninPartSpec } from "./roninLayout";

// The export uses top-left bounds after rotation, just like RoninDrawing.
// On a taller field only the long rails stretch between their mounting points.
const design = { w: 824, h: 580.5, phase: 318, team: 230, scene: "lobby" };
const guide = layout.parts.find(part => part.type === "signal-triangle-frame");
const fittings = layout.parts.filter(part => [
  "signal-rail-ribs", "signal-receiver", "signal-chevron", "frame-slotted-guide",
  "signal-rail-bus", "frame-notched-sill", "signal-barcode-tab", "signal-folded",
].includes(part.type));

// These masks follow the seams of the original parts, in each file's own viewBox.
// They pick an existing piece of metal; cutouts and small engraved marks come from the SVG itself.
const finishes = {
  "signal-rail-ribs": {
    base: "rail",
    lacquer: "M0 30H169l5-3h47l-2 14H0Z M226 7h32l7 6h60v5h-90Z",
    edgeSteel: "M99 28l6-7h57l-7 7Z M259 0h65v10h-54Z",
  },
  "signal-receiver": {
    base: "oxblood",
    armor: "M44 53l12-10h74l35-35 26 26v9h-22l-10 10h-48l-10 8H43Z",
    lacquer: "M118 0h81v33h-8L166 8H127Z",
    edgeSteel: "M8 30V18l8-5h18l7-6h17L46 18H32L20 30Z",
  },
  "signal-chevron": {
    base: "armor",
    lacquer: "M42 1l32 31.5L29 80v31L0 80l41-40.5Z",
    edgeSteel: "M102.5 13.4 116 0h6v26h-19.5Z M33 0h7v39l-7 7Z",
  },
  "frame-slotted-guide": {
    base: "armor",
    rail: "M0 37l9-11h88l2-2h14l2-2h84l-5 6H108l-3 3H69l-4 3Z",
    edgeSteel: "M228 19l10-10h6l-10 10Z M246 19l10-10h6l-10 10Z M264 19l10-10h6l-10 10Z",
  },
  "signal-rail-bus": {
    base: "armor",
    rail: "M0 6h209v10h-49l-6 7H68l9-10H0Z M224 15h98v7H224Z",
  },
  "frame-notched-sill": {
    base: "rail",
    edgeSteel: "M6 13V5h45v8Z M222 13V5h45v8Z",
    lacquer: "M111 9h52l-7 7h-39Z",
  },
  "signal-barcode-tab": {
    base: "armor",
    oxblood: "M128 8h161v29H141l-13-12Z",
    edgeSteel: "M0 7h127v11H0Z",
    lacquer: "M213 8l8-8h68l-8 9h-51l-8 7h-20Z",
  },
  "signal-folded": {
    base: "oxblood",
    lacquer: "M94 103l18-19h20l-22 23H98Z",
    edgeSteel: "M0 78l52-52V5l7-5v42L0 100Z",
  },
  "signal-triangle-frame": {
    base: "armor",
    edgeSteel: "M0 50h184v8H0Z",
    lacquer: "M10.5 47.5 29.5 14v33.5Z",
  },
};

function FinishedPart({ part, frame, id }) {
  const { width, height, source, cx, cy } = roninBounds(part, frame);
  const { base, ...inserts } = finishes[part.type];
  const artId = id + "-" + part.type;
  const filter = name => `url(#${id}-ronin-${name})`;
  // The frame and the editor use the same bounds and pivot. Each finish stays
  // in the source coordinate system even as a vertical rail changes length.
  return <g transform={`translate(${cx} ${cy}) rotate(${part.rotation}) scale(${part.flip ? -part.scale : part.scale} ${part.scale})`}>
    <svg x={-width / 2} y={-height / 2} width={width} height={height}
      viewBox={`0 0 ${source.width} ${source.height}`} preserveAspectRatio="none">
      <defs>{Object.entries(inserts).map(([name, shape]) =>
        <clipPath key={name} id={artId + "-" + name}><path d={shape}/></clipPath>
      )}</defs>
      <g filter={filter(base)}><image id={artId} href={roninPartSpec(part).src} width={source.width} height={source.height}/></g>
      {Object.keys(inserts).map(name => <g key={name} clipPath={`url(#${artId}-${name})`}>
        <use href={"#" + artId} filter={filter(name)}/>
      </g>)}
    </svg>
  </g>;
}

function fitPart(part, frame, phase, team) {
  const dx = frame.w - design.w;
  const dy = frame.h - design.h;
  switch (part.type) {
    case "signal-rail-ribs":
    case "frame-slotted-guide":
      return { ...part, width: Math.max(120, (part.width ?? roninPartSpec(part).width) + dy) };
    case "signal-chevron":
      return { ...part, y: part.y + dy };
    case "signal-rail-bus":
      return { ...part, x: part.x + dx, width: Math.max(100, part.width + dy) };
    case "frame-notched-sill":
      return { ...part, x: part.x + dx, width: Math.max(100, part.width + dy * .56) };
    case "signal-barcode-tab":
      return { ...part, x: phase + part.x - design.phase, width: part.width * team / design.team };
    case "signal-folded":
      return { ...part, x: phase + team + part.x - design.phase - design.team };
    default:
      return part;
  }
}

export function LobbyFittings({ w, h, phase, team, id }) {
  const frame = { w, h, scene: "lobby" };
  const bounds = id + "-lobby-crop";
  return <g clipPath={`url(#${bounds})`}>
    <defs><clipPath id={bounds}><rect width={w} height={h}/></clipPath></defs>
    {fittings.map(part => <g data-workshop-part={part.type} key={part.id}>
      <FinishedPart part={fitPart(part, frame, phase, team)} frame={frame} id={id}/>
    </g>)}
  </g>;
}

export function LobbyGuideSocket({ x, y, w, h, id }) {
  const height = Math.min(guide.height, h * .84);
  const part = { ...guide, x, y: y + (h - height) / 2, width: w, height };
  return <g className="d006-guide-socket d006-guide-socket__face" data-workshop-part={guide.type}>
    {/* The plaque replaces just the rail ink beneath its face. Keep the louvers above it. */}
    <path transform={`translate(${part.x} ${part.y}) scale(${w / 184} ${height / 58})`}
      d="M2 55 34 3h141l8 9v32l-7 12Z" fill="var(--pc-d10-surface-inset)"/>
    <FinishedPart part={part} frame={design} id={id}/>
  </g>;
}
