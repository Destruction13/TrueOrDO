import { memo, useId, useLayoutEffect, useRef, useState } from "react";
import AliasHudSpine from "./AliasHudSpine";
import { RoninHardware } from "./RoninHardware";
import AliasHudTrim from "./AliasHudTrim";
import { LobbyFittings, LobbyGuideSocket } from "./AliasLobbyFittings";
import { LobbyMetalFilters } from "./LobbyMetalFilters";

// Work in local drawing units. Both axes use the same scale. Resizing moves the
// ends of the straight runs while the angles, gauges and joints retain shape.
function useDrawingBox(kind, hasGuide) {
  const ref = useRef(null);
  const [box, setBox] = useState(null);
  useLayoutEffect(() => {
    const svg = ref.current;
    const host = svg.parentElement;
    const ruler = kind === "frame" ? host.querySelector(".d10-game__sky")
      : kind === "card" ? host.querySelector(".d10-game__timer") : null;
    const guide = hasGuide ? host.querySelector(".d006-guide-button") : null;

    function measure() {
      const { width, height, left, top } = svg.getBoundingClientRect();
      if (!width || !height) return;
      let unit = height / 60;
      let phase = 0;
      let team = 0;
      if (kind === "frame") {
        unit = ruler.getBoundingClientRect().height / 103;
        const columns = getComputedStyle(ruler).gridTemplateColumns.split(" ").map(parseFloat);
        phase = columns[0] / unit;
        team = columns[1] / unit;
      } else if (kind === "card") {
        unit = ruler.getBoundingClientRect().height / 32;
      }
      if (!unit) return;
      const next = { w: width / unit, h: height / unit, phase, team };
      if (guide) {
        const rect = guide.getBoundingClientRect();
        next.guideX = (rect.left - left) / unit;
        next.guideY = (rect.top - top) / unit;
        next.guideWidth = rect.width / unit;
        next.guideHeight = rect.height / unit;
      }
      setBox(old => old && Object.keys(next).every(key => old[key] === next[key]) ? old : next);
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    if (ruler) observer.observe(ruler);
    if (guide) observer.observe(guide);
    return () => observer.disconnect();
  }, [kind, hasGuide]);
  return [ref, box];
}

function Hatches({ x, y, count = 3, step = 8, length = 6, thickness = 3, fill }) {
  const mark = (index) => `M${index * step} 0l${length} -${length}h${thickness}l-${length} ${length}z`;
  return <path transform={`translate(${x} ${y})`} fill={fill} d={Array.from({ length: count }, (_, i) => mark(i)).join(" ")} />;
}

function GuideSocket({ x, y, w, h, frameWidth }) {
  // Normalise both axes together. The straight sections stretch, the stepped rails
  // and spacings on the slotted tip keep their gauge on a narrow HUD.
  const scale = h / 44;
  const width = w / scale;
  const socket = (frameWidth - x - 11) / scale;
  const shoulder = width * .38;
  const tipWidth = Math.max(23, Math.min(49, width * .29));
  const tip = width - tipWidth;
  const toothCount = Math.max(2, Math.floor((tipWidth - 9) / 7));
  const pitch = (tipWidth - 10) / toothCount;
  const toe = Math.min(6, pitch);
  const ticks = Math.max(2, Math.floor(width * .15 / 3.4));
  return <g className="d006-guide-socket" transform={`translate(${x} ${y}) scale(${scale})`}>
    <path fill="#30282e" stroke="#70555c" strokeWidth=".8"
      d={`M${width-16} -1h12v9l5 5h${socket-width-5}l4 4v3H${width-7}l-9-7Z`}/>
    <path className="d006-guide-socket__face" fill="#20151c"
      d={`M2 36V15l9-10h${shoulder-14}l3-3H${width-11}l8 8v12l-12 13H${shoulder+8}l-4 4H2Z`}/>
    <g fill="none" stroke="#8e7179" strokeWidth="1">
      <path d={`M5 32.5H${shoulder-5}l2-2H${shoulder+4}l5-5M${width*.35} 42H${width-23}l8-9`}/>
      <path d={`M${3+ticks*3.4} 42H${width*.3}l2.5-2.5`}/>
    </g>
    <path fill="#c7b7b6" d={`M1 40.1l4.3-4.5H${shoulder-2}l2.2-2.2H${width-20}l-3.1 3.5H${shoulder+6}l-2 2H${width*.22}l-1.3 1.2Z`}/>
    <path fill="#985866" d={`M${shoulder+6} 31l2.5-2.6H${tip-10}l3.2-3.5h4l-5.6 6.1Z`}/>
    <path className="d006-guide-socket__crest" fill="#ef3757"
      d={`M${tip} 31.3l7-7.8H${width}l-2.4 2.8H${tip+11.2}l-4.6 5Z`}/>
    {Array.from({ length: toothCount }, (_, i) => (
      <path key={i} fill="#d54a65" d={`M${tip+9+i*pitch} 31.3l${toe*.73}-4.4h${pitch-2}l-${toe*.73} 4.4Z`}/>
    ))}
    {Array.from({ length: ticks }, (_, i) => (
      <path key={i} fill="#a07a83" d={`M${i*3.4} 43l2.2-2.3h1.4L${i*3.4+1.4} 43Z`}/>
    ))}
  </g>;
}

function Frame({ w, h, phase: p, team, id, guideX, guideY, guideWidth, guideHeight, fitted }) {
  const face = id + "-face";
  const outline = `M3 54L47 9H${w - 42}l37 38V${h - 31}l-31 28H39L3 ${h - 33}Z`;
  return <>
    <defs>
      <linearGradient id={face} x2=".25" y2="1">
        <stop stopColor="#0c0c10"/><stop offset=".52" stopColor="#09090b"/><stop offset="1" stopColor="#0b0a0d"/>
      </linearGradient>
    </defs>
    <path d={outline} fill={`url(#${face})`}/>
    {fitted && <LobbyMetalFilters id={id}/>}
    <path d={`M${w - 5} 83v46 M${w - 20} ${h - 88}v51l-5 6`} fill="none" stroke="#353036" strokeWidth="1"/>
    <AliasHudSpine w={w} h={h} id={id}/>
    {!fitted && guideWidth > 0 && <GuideSocket x={guideX} y={guideY} w={guideWidth} h={guideHeight} frameWidth={w}/>}
    <AliasHudTrim w={w} h={h} phase={p} team={team}/>
    {fitted ? <LobbyFittings w={w} h={h} phase={p} team={team} id={id}/> : <RoninHardware w={w} h={h}/>}
    {fitted && guideWidth > 0 && <LobbyGuideSocket x={guideX} y={guideY} w={guideWidth} h={guideHeight} id={id}/>}
  </>;
}

function WordCard({ w, h, id }) {
  const plate = id + "-plate";
  const notch = Math.max(75, w * .24);
  const low = Math.max(55, w * .59);
  return <>
    <defs><linearGradient id={plate} x2=".25" y2="1">
      <stop stopColor="#141419"/><stop offset=".51" stopColor="#0c0c10"/><stop offset="1" stopColor="#121116"/>
    </linearGradient></defs>
    <path d={`M3 61l37 -38H${notch - 9}l6 -6H${w - 150}l7 -6H${w - 66}l55 50V${h - 28}l-23 24H${low + 3}l-6 -5H47L3 ${h - 40}Z`}
      fill={`url(#${plate})`} stroke="#4e4b50" strokeWidth="1.4"/>
    <path d={`M10 68l38 -38H${notch - 7}l7 -7H${w - 146}l7 -6H${w - 69}l51 49V${h - 31}l-23 22H${low}l-6 -5H49L10 ${h - 43}Z`}
      fill="none" stroke="#6e6267" strokeWidth="1.1"/>
    <path d={`M10 80V68l38 -38h47 M${w - 135} 18h28 M${w - 82} ${h - 16}h44l20 -20`}
      fill="none" stroke="#f22646" strokeWidth="2.8"/>
    <path d={`M9 ${h * .48}l4 4v${h * .14}l-4 -4Z`} fill="#f02847"/>
    <Hatches x={notch - 3} y={26} length={6} thickness={4} fill="#e62243"/>
    <Hatches x={48} y={h - 12} length={6} thickness={4} fill="#e62243"/>
    <path d={`M${w - 89} 2h83v23l-10 9h-71l-9 -10V11Z`} fill="#141116" stroke="#ec2949" strokeWidth="1.4"/>
    <path d={`M${w - 102} 15h5v6h-5Z`} fill="#f52b49"/>
  </>;
}

function Action({ w, h, kind, id }) {
  const red = kind === "correct";
  const material = id + "-material";
  const cut = Math.min(33, w * .14);
  return <>
    <defs><linearGradient id={material} x2=".85" y2="1">
      <stop stopColor={red ? "#fd324e" : "#29272b"}/><stop offset=".62" stopColor={red ? "#ec2040" : "#1b1a1f"}/>
      <stop offset="1" stopColor={red ? "#d31737" : "#222126"}/>
    </linearGradient></defs>
    {red ? <>
      <path d={`M2 ${h - 2}L${cut + 2} 2H${w - 1}l-8 13h-4l-15 26 -8 10h-27l-7 7Z`} fill={`url(#${material})`}/>
      <path d={`M${w - 70} 58l4 -4h34l18 -26 -12 27 -4 3Z`} fill="#f62a47"/>
      <Hatches x={w - 58} y={47} count={3} length={6} step={8} thickness={4} fill="#260c15"/>
    </> : <>
      <path d={`M2 ${h - 2}L${cut} 10h17l7 -8H${w - 15}l12 14 -18 29h-22l-9 13Z`} fill={`url(#${material})`} stroke="#8f8889" strokeWidth="1.45"/>
      <path d={`M6 ${h - 4}l${cut - 4} -43h17l7 -8`} fill="none" stroke="#aaa09d" strokeWidth=".7"/>
    </>}
  </>;
}

export const AliasHudArt = memo(function AliasHudArt({ kind, hasGuide = false, fitted = false }) {
  const [ref, box] = useDrawingBox(kind, hasGuide);
  const id = useId().replace(/:/g, "");
  const Drawing = kind === "frame" ? Frame : kind === "card" ? WordCard : Action;
  return <svg ref={ref} className={`d006-hud-art d006-hud-art--${kind}`} aria-hidden="true"
    focusable="false" viewBox={box ? `0 0 ${box.w} ${box.h}` : undefined}>
    {box && <Drawing {...box} id={id} kind={kind} fitted={fitted}/>}
  </svg>;
});
