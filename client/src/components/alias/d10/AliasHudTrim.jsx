import { useId } from "react";

// These are the straight, stretchable runs in the original 824×103 and 802×47
// drawings. The cuts avoid bolts, mitres, louvers and the seat of the team plate.
const phaseCuts = [0, 104, 190, 318];
const teamCuts = [318, 357, 482, 548];
const endCuts = [548, 570, 614, 628, 668, 700, 714, 768, 770, 824];
const bottomCuts = [0, 89, 153, 190, 283, 321, 380, 411, 436, 499, 580, 608, 664, 743, 758, 802];

function slices(cuts, start, width) {
  const lengths = cuts.slice(1).map((end, i) => end - cuts[i]);
  const fixed = lengths.reduce((total, length, i) => total + (i % 2 === 0 ? length : 0), 0);
  const straight = cuts.at(-1) - cuts[0] - fixed;
  const fixedScale = Math.min(1, width / fixed);
  const straightScale = Math.max(0, width - fixed) / straight;
  let x = start;
  return lengths.map((length, i) => {
    const drawn = length * (i % 2 === 0 ? fixedScale : straightScale);
    const slice = { x, width: drawn, sourceX: cuts[i], sourceWidth: length };
    x += drawn;
    return slice;
  });
}

function Materials({ id }) {
  return <>
    <linearGradient id={id + "-ink"} x2=".4" y2="1">
      <stop stopColor="#100e10"/><stop offset=".55" stopColor="#09090c"/><stop offset="1" stopColor="#0b0b0e"/>
    </linearGradient>
    <linearGradient id={id + "-team"} x2=".8" y2="1">
      <stop stopColor="#290e15"/><stop offset=".34" stopColor="#1c0b10"/><stop offset=".78" stopColor="#180b0f"/>
      <stop offset="1" stopColor="#220c12"/>
    </linearGradient>
    <linearGradient id={id + "-steel"} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="824" y2="0">
      <stop stopColor="#918c88"/><stop offset=".075" stopColor="#4c4546"/>
      <stop offset=".19" stopColor="#756f6b"/><stop offset=".29" stopColor="#555353"/>
      <stop offset=".48" stopColor="#716a69"/><stop offset=".63" stopColor="#827974"/>
      <stop offset=".78" stopColor="#645e5e"/><stop offset=".91" stopColor="#887f77"/>
      <stop offset="1" stopColor="#514e4f"/>
    </linearGradient>
    <linearGradient id={id + "-seam"} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="824" y2="0">
      <stop stopColor="#e21231"/><stop offset=".12" stopColor="#e71935"/>
      <stop offset=".34" stopColor="#cd1633"/><stop offset=".67" stopColor="#ae112a"/>
      <stop offset=".82" stopColor="#631322"/><stop offset="1" stopColor="#f52242"/>
    </linearGradient>
    <linearGradient id={id + "-return"} gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="64">
      <stop stopColor="#c60f2b"/><stop offset=".7" stopColor="#9e2537"/><stop offset="1" stopColor="#928a86"/>
    </linearGradient>
  </>;
}

function Top({ id }) {
  const ink = `url(#${id}-ink)`;
  const steel = `url(#${id}-steel)`;
  const seam = `url(#${id}-seam)`;
  return <>
    {/* The lower contour is open under the two returns. */}
    <path fill={ink} d="M2.7 44.5 45.7 6.3H99l4.1-.9h125.2l10.9-3.1h98.1l8.1 10.4h204.9l18.2 20.6H615l7.6-7.1h59.2l13-6.7h76.1l14 12.8 4.4-7 14.7 2.7 14.8 21.2v53.5H813V63.8l-15.2-15.3H519.7l-29.8 30.2H319.1l-2.7 3.5H50.1L26 103h-1.6V51.3l-7.3 4v47.5h-1.9V85.5L3.2 73.2v29.6H2.5Z"/>
    <g fill="none" strokeLinejoin="miter">
      <path stroke={steel} strokeWidth="1.35" d="M3 103V44.4L45.8 6.6H99.7l3.7-1h126.9"/>
      <path stroke={steel} strokeWidth="1.35" d="M17.3 103V85.6l-1-1V53.9l36-35.3h172.9l15.6-15.5h95.6l4.9 5"/>
      <path stroke="#504c4c" strokeWidth="1.1" d="m2.9 72.9 13.4 12.8M46.5 26.8H217l17.9-18h101.4l12.8 12h117.6l5.5 5.8"/>
      <path stroke="#811520" strokeWidth=".95" d="M78 26.6h106"/>
      <path stroke="#8b1c2a" strokeWidth=".85" d="M294 3.5h24"/>
      <path stroke={`url(#${id}-return)`} strokeWidth="1.25" d="M3.1 64V44.6l14.1-13.5"/>
      <path stroke="#c00c2e" strokeWidth="1.5" d="M348.7 13.4h201.5l18.4 20.2h114.6l12.2-13.8h75.4l14 14h12.6"/>
      <path stroke={steel} strokeWidth="1.15" d="m614.9 33.3 7.5-7.1h59"/>
      <path stroke="#a49a90" strokeWidth=".65" d="M348.7 20.6h118.1"/>
      <path stroke="#716969" strokeWidth="1.4" d="M525.3 42.7H708m57 0h.9l5.2 5.6h27.7l15.1 15.3v39.3"/>
      <path stroke={steel} strokeWidth="1.25" d="M519.7 48.3h285.8l7.1 7v17l1 1V103"/>
      <path stroke="#524749" strokeWidth="1.15" d="m799.2 40.9 5.5.1 13.9 14.2V103"/>
    </g>
    <path fill="#ef1539" d="M16.5 35.9 39.8 9.6h3.7l3.8-3.8h34.6l-3.6 4.6H46.7l-26 24.2-1.8.1 1.5-4.8ZM343 8.2h6.8l6.8 8.4h-7.8Z"/>
    <path fill="#8d142a" d="m18 25 14.8-15.2h2.6L20.2 25ZM677.2 26.3l5.4-6.6h5.5l-5.7 6.6Z"/>
    <path fill="#786f6b" d="M175.5 18.7h39.1l-3.6 3.8h-31.5Z"/>
    <path fill="#f32743" d="m783.6 27.2 5.4.2 2.4-1.7h5.2l2.2 2h5.6l10.9 12.1v4.9l-12.4-12.3h-7l-1.2 1.7h-6.1z"/>
    <path d="m814 44.1 4.6 5.1v33.3l-1-.9V50.2Z" fill="#ef1638"/>
    <path fill={ink} stroke={seam} strokeWidth="1.35"
      d="M25.1 103 35.5 92.8V61.7l19.8-21.2h288.2l-26.7 40.8H50.1Z"/>
    <path fill="#f52343" d="m283.5 67.6 8.8-11.3h5.2l-9.1 11.3Zm9.6 0 8.6-11.3h4.9l-8.6 11.3Zm9.5 0 8.9-11.3h4.9l-9 11.3Z"/>
    <path fill={`url(#${id}-team)`} stroke="#a32137" strokeWidth="1.35"
      d="m318.5 78.1 24.6-37 6.8-7.7H534.5l-44.6 44.7Z"/>
    <path className="d006-hud-art__vents" fill="#da2848"
      d="m715 41 7-10h4l-7 10z m9 0 7-10h4l-7 10z m9 0 7-10h4l-7 10z m9 0 7-10h4l-7 10z m9 0 7-10h4l-7 10z"/>
  </>;
}

function Bottom({ id }) {
  const steel = `url(#${id}-steel)`;
  return <>
    <path fill={`url(#${id}-ink)`} d="M2 0h6.2v7l22.3 22.1h49.2l4.3 3.8h71.5l9-9.6h134.3l3.9 3h140.7l6.7 7.1h40.1l5.1-6H591l9.5-10.1h154.2L771.7 0h26.9v6.7l-5.9 6.9v3.2l-12 12.6-9 .4-12.3 11.7H317L306.8 31h-130L162 45.5H37L2 10.3Z"/>
    <g fill="none" strokeLinejoin="miter">
      <path stroke={steel} strokeWidth="1.5" d="M8.5 0v7.2l22.4 22.4h48.7l4.1 3.4h71.9l9.1-9.6h133.5l3.5 3.2h141.5l7 7h40.2l5.5-6.1h94.8l10-10.1h165.6l17.6-17.4"/>
      <path stroke="#494547" strokeWidth="1.2" d="m755 17.4 16.9-17.3M181.7 30.7h125m267.2 5.7h27.5l9-9h52.9"/>
      <path stroke={steel} strokeWidth="1.1" d="m298.3 23.6 18.4 17.7h321.4"/>
      <path stroke="#d30c2d" strokeWidth="1.55" d="M2.1 0V9.5l35.5 35.2h124.2l21.4-21h115.1l4.4 4.5M638.2 40.6h121.7l15.9-16.5"/>
      <path stroke="#831428" strokeWidth="1.4" d="m769.7 29.1 10.5.3 12.6-13.2v-5"/>
    </g>
    <path fill="#ef1738" d="m502.8 33.2 76.9-.1-4.1 4.8H508Z"/>
    <path fill="#fc1d40" d="m671.2 35 10.5-10.7h5.4L677 35Zm11.5 0 10.2-10.7h5.6L688.3 35Zm11.4 0 10.1-10.7h5.5L699.5 35Zm11.2 0 10-10.7h5.7L710.8 35Zm11.3 0 10-10.7h5.6L722 35Zm11.3 0 10.1-10.7h5.6L733.4 35ZM764.8 29.4 794.7 0h3.8v5l-25.4 24.4Z"/>
    <g fill="#f0203f">
      <circle cx="47.1" cy="37.3" r="2.35"/><circle cx="58.4" cy="37.3" r="2.35"/><circle cx="69.9" cy="37.3" r="2.35"/>
      <circle cx="396.6" cy="35.1" r="2.1"/><circle cx="407.2" cy="35.1" r="2.1"/>
    </g>
    <circle cx="386.7" cy="35.1" r="1.95" fill="none" stroke="#bd1e36" strokeWidth="1"/>
  </>;
}

function Strip({ id, y, height, sections }) {
  return <g transform={`translate(0 ${y})`}>
    {sections.filter(part => part.width > 0).map(part => (
      <svg key={part.sourceX} x={part.x} width={part.width} height={height}
        viewBox={`${part.sourceX} 0 ${part.sourceWidth} ${height}`} preserveAspectRatio="none" overflow="hidden">
        <use href={`#${id}`}/>
      </svg>
    ))}
  </g>;
}

export default function AliasHudTrim({ w, h, phase, team, position }) {
  const id = useId().replace(/:/g, "");
  const top = position !== "bottom";
  const bottom = position !== "top";
  return <g aria-hidden="true">
    <defs>
      <Materials id={id}/>
      {top && <g id={id + "-top"}><Top id={id}/></g>}
      {bottom && <g id={id + "-bottom"}><Bottom id={id}/></g>}
    </defs>
    {top && <Strip id={id + "-top"} y={0} height={103} sections={[
      ...slices(phaseCuts, 0, phase), ...slices(teamCuts, phase, team),
      ...slices(endCuts, phase + team, w - phase - team),
    ]}/>}
    {bottom && <Strip id={id + "-bottom"} y={h - 47} height={47} sections={slices(bottomCuts, 0, w)}/>}
  </g>;
}
