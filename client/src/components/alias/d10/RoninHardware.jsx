import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AliasRoninTrim } from "./AliasRoninTrim";
import { defaultRoninLayout, roninBounds, roninPartSize, roninPartSpec, resizeRoninPart } from "./roninLayout";

export const RoninLayoutContext = createContext(null);
const gameParts = defaultRoninLayout();

function SvgDrawing({ source, width, height }) {
  // Imported art remains a standalone image. Its markup is never inserted into the page DOM.
  const href = useMemo(() => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(source), [source]);
  return <image width={width} height={height} href={href}/>;
}

function RoninPart({ type, width, height: h, artwork, text = "Ваш текст", imageSrc }) {
  if (type === "svg") return <SvgDrawing source={artwork.source} width={width} height={h}/>;
  if (imageSrc) return <image width={width} height={h} href={imageSrc}/>;
  if (type === "text") return <text x="0" y={h/2} dominantBaseline="central" fill="#f0e9df"
    fontFamily="Arial, sans-serif" fontSize={Math.min(27, width / Math.max(1, [...text].length * .63))} fontWeight="600">{text}</text>;
  if (type === "top-trim" || type === "bottom-trim") {
    return <AliasRoninTrim width={width} position={type === "top-trim" ? "top" : "bottom"}/>;
  }
  if (type === "clamp") return <g>
    <path d="M1 2h11l5 5h10v11l-3 3h-6v-9h-6L7 7H1Z" fill="#53333e"/>
    <path d="M1 2h11l5 5h10v3H15l-6-5H1Z" fill="#a08789"/>
    <path d="M19 12h7v5l-2 2h-5Z" fill="#b32d49"/>
  </g>;
  if (type === "brace") return <g fill="#8d4252">
    <path d="M0 6l4-5h7l5 5h4v3h-6l-5-5H5L2 8H0Z"/>
    <path d="M0 16l4-5h7l5 5h4v3h-6l-5-5H5l-3 4H0Z"/>
  </g>;
  if (type === "return") return <g>
    <path d={`M4 0h5v${h*.36}l-5 9v${h*.25}l8 13V${h-16}l3 5V${h}L7 ${h-11}V${h*.64+11}l-6-10V${h*.36+8}l3-6Z`} fill="#74263c"/>
    <path d={`M0 ${h*.70}l4 7V${h-32}l5 8v17l-9-13Z`} fill="#bf2d48"/>
  </g>;
  // Flat adjoining faces, with open mitres between the portions of the blade.
  const upper = h * .32, lower = h * .72;
  return <g>
    <path d={`M5 0h14v${upper-12}L9 ${upper+1}H4v-${upper*.47}l1-3Z`} fill="#c62547"/>
    <path d={`M4 ${upper+6}l15-17v${lower-upper-1}L9 ${lower+1}H3Z`} fill="#ab1c3c"/>
    <path d={`M3 ${lower+7}l15-18v${h-lower-24}l-7 9v17l-5 9H4V${h-13}l-2-4Z`} fill="#b32241"/>
    <path d={`M4 ${upper+6}l3-3v${lower-upper-17}l-4 6Z`} fill="#d83a55"/>
    <path d={`M12 15h2v21l-2 4ZM11 ${lower+11}l2-3v17l-2 4Z`} fill="#581726"/>
  </g>;
}

export function RoninPartPreview({ type }) {
  const spec = roninPartSpec({type});
  if (!spec) return null;
  const upright = type === "blade" || type === "return";
  const height = upright ? 112 : spec.height;
  return <svg aria-hidden="true" focusable="false" viewBox={upright ? `-2 -2 ${height+4} ${spec.width+4}` : `-2 -2 ${spec.width+4} ${height+4}`}>
    <g transform={upright ? `translate(0 ${spec.width}) rotate(-90)` : undefined}>
      <RoninPart type={type} width={spec.width} height={height} imageSrc={spec.src}/>
    </g>
  </svg>;
}

function PartGroup({ part, frame, children, ...rest }) {
  const { width, height, source, cx, cy } = roninBounds(part, frame);
  const sx = part.scale * width / source.width, sy = part.scale * height / source.height;
  const transform = `translate(${cx} ${cy}) rotate(${part.rotation}) scale(${part.flip ? -sx : sx} ${sy}) translate(${-source.width/2} ${-source.height/2})`;
  return <g transform={transform} {...rest}>{children(source.width, source.height)}</g>;
}

export function RoninDrawing({ parts, frame, embedded, links = false }) {
  return parts.map(part => {
    const spec = roninPartSpec(part);
    const item = <PartGroup key={part.id} part={part} frame={frame} id={links ? `${frame.w}-${part.id}` : undefined}>
      {(width, height) => <RoninPart type={part.type} artwork={part.artwork} text={part.text}
        imageSrc={embedded?.[part.type] || spec.src} width={width} height={height}/>}
    </PartGroup>;
    if (!links || !part.link) return item;
    const href = part.link.startsWith("#") && parts.some(p => "#" + p.id === part.link) ? `#${frame.w}-${part.link.slice(1)}` : part.link;
    return <a key={part.id} href={href} aria-label={part.text || spec.label}>{item}</a>;
  });
}

function localPoint(event) {
  const svg = event.currentTarget.ownerSVGElement;
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  return point.matrixTransform(svg.getScreenCTM().inverse());
}

// The signs identify both the dragged sides and the opposite sides that stay fixed.
const resizeGrips = [
  {key:"nw", x:-1, y:-1}, {key:"n", x:0, y:-1}, {key:"ne", x:1, y:-1},
  {key:"e", x:1, y:0}, {key:"sw", x:-1, y:1}, {key:"s", x:0, y:1},
  {key:"w", x:-1, y:0}, {key:"se", x:1, y:1},
];
function gripCursor({x,y}, rotation) {
  const angle = Math.atan2(y,x) + rotation * Math.PI / 180;
  return ["ew-resize","nwse-resize","ns-resize","nesw-resize"][(Math.round(angle / (Math.PI/4)) % 4 + 4) % 4];
}

export function RoninHardware({ w, h, scene = "lobby" }) {
  const edit = useContext(RoninLayoutContext);
  const base = useRef(null);
  const drag = useRef(null);
  const [ghost, setGhost] = useState(null);
  const [host, setHost] = useState(null);
  const onFrameSize = edit?.onFrameSize;
  const parts = edit?.parts ?? gameParts;
  const frame = { w, h, scene };
  useLayoutEffect(() => {
    setHost(base.current?.ownerSVGElement?.parentElement);
  }, []);
  useLayoutEffect(() => { onFrameSize?.({ w, h, scene }); }, [w, h, scene, onFrameSize]);

  function coordinates(part, dx, dy) {
    const adjust = (start, delta) => Math.round(Math.max(-4096, Math.min(4096, start + delta)));
    return { id: part.id, x: adjust(part.x, part.anchor.endsWith("right") ? -dx : dx),
      y: adjust(part.y, part.anchor.startsWith("bottom") ? -dy : dy) };
  }
  function begin(event, part, handle) {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { part, handle, start: localPoint(event) };
    edit.onSelect(part.id);
  }
  function moved(event) {
    if (!drag.current || !event.isPrimary) return null;
    const { part, handle, start } = drag.current;
    const point = localPoint(event);
    const dx = point.x - start.x, dy = point.y - start.y;
    if (!handle) return coordinates(part, dx, dy);
    const size = roninPartSize(part, frame);
    const angle = part.rotation * Math.PI / 180;
    const c = Math.cos(angle), s = Math.sin(angle);
    const dw = (c * dx + s * dy) * handle.x, dh = (-s * dx + c * dy) * handle.y;
    const corner = handle.x !== 0 && handle.y !== 0;
    const byWidth = !handle.y || (corner && Math.abs(dw / size.width) >= Math.abs(dh / size.height));
    let next = resizeRoninPart(part, byWidth ? "width" : "height", byWidth ? size.width + dw : size.height + dh, edit.lockRatio, frame);
    if (!edit.lockRatio && corner) next = resizeRoninPart(next, byWidth ? "height" : "width", byWidth ? size.height + dh : size.width + dw, false, frame);
    // Keep the opposite edge/corner fixed even for rotated layers and far-edge anchors.
    const before = roninBounds(part, frame), after = roninBounds(next, frame), endSize = roninPartSize(next, frame);
    const halfW = (endSize.width-size.width)/2 * handle.x, halfH = (endSize.height-size.height)/2 * handle.y;
    return { ...next, ...coordinates(next, before.cx + c*halfW - s*halfH - after.cx, before.cy + s*halfW + c*halfH - after.cy) };
  }
  function cancel() { drag.current = null; setGhost(null); }
  function end(event) {
    const next = moved(event);
    if (next && drag.current.handle) edit.onResize?.(next.id, next);
    else if (next && (next.x !== drag.current.part.x || next.y !== drag.current.part.y)) edit.onMove(next.id, next.x, next.y);
    cancel();
  }
  function keyboard(event, part) {
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault(); edit.onSelect(part.id); return;
    }
    const delta = { ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    const next = coordinates(part, delta[0]*step, delta[1]*step);
    edit.onSelect(part.id);
    edit.onMove(next.id, next.x, next.y);
  }
  const drawingPart = part => ghost?.id === part.id ? { ...part, ...ghost } : part;
  const selected = parts.find(part => part.id === edit?.selectedId);
  const active = selected && drawingPart(selected);
  const selection = active && roninBounds(active, frame);
  const size = active && roninPartSize(active, frame);
  // Sizes below are visible screen pixels, including the outer preview's fit-to-width transform.
  const unitsPerPixel = host?.clientWidth && edit?.viewportScale ? w / (host.clientWidth * edit.viewportScale) : 1;
  const grips = size ? resizeGrips.filter(grip => {
    if (grip.key === "se") return true;
    // Small parts still need a clear patch in their centre for moving.
    if (size.width < 28 * unitsPerPixel && grip.x !== 1) return false;
    if (size.height < 28 * unitsPerPixel && grip.y !== 1) return false;
    return true;
  }) : [];
  const handleEvents = (part, handle) => ({
    onPointerDown: e => begin(e,part,handle),
    onPointerMove: e => { const next = moved(e); if (next) setGhost(next); },
    onPointerUp: end, onLostPointerCapture: cancel, onPointerCancel: cancel,
  });
  return <>
    <g ref={base}/>
    {host && createPortal(<svg aria-hidden="true" focusable="false" data-ronin-hardware=""
      viewBox={`0 0 ${w} ${h}`} style={{position:"absolute",inset:0,width:"100%",height:"100%",zIndex:2,pointerEvents:"none"}}>
        <RoninDrawing parts={ghost ? parts.map(drawingPart) : parts} frame={frame}/>
      </svg>, host)}
    {edit && host && createPortal(<svg className="ronin-edit-overlay" viewBox={`0 0 ${w} ${h}`}
      aria-label="Детали на холсте" style={{position:"absolute",inset:0,width:"100%",height:"100%",zIndex:5,pointerEvents:"none",overflow:"hidden"}}>
      {parts.map(part => <PartGroup key={part.id} part={drawingPart(part)} frame={frame}>
        {(width, height) => <rect role="button" tabIndex="0" aria-label={roninPartSpec(part).label}
          aria-pressed={edit.selectedId === part.id} data-part-id={part.id}
          x={-2} y={-2} width={width+4} height={height+4} fill="transparent"
          style={{pointerEvents:"all",touchAction:"none",cursor:ghost ? "grabbing" : "grab"}}
          {...handleEvents(part)} onKeyDown={e => keyboard(e,part)}/>}
      </PartGroup>)}
      {active && edit.onResize && <g transform={`translate(${selection.cx} ${selection.cy}) rotate(${active.rotation})`}>
        <rect x={-size.width/2} y={-size.height/2} width={size.width} height={size.height}
          fill="none" stroke="#ff879d" strokeWidth={unitsPerPixel} pointerEvents="none"/>
        {grips.map(grip => (
          <g key={grip.key} transform={`translate(${grip.x * size.width/2} ${grip.y * size.height/2}) scale(${unitsPerPixel})`} data-size-handle={grip.key}
            style={{pointerEvents:"all",touchAction:"none",cursor:gripCursor(grip,active.rotation)}}
            {...handleEvents(active,grip)}>
            <title>{grip.x && grip.y ? "Изменить ширину и высоту" : grip.x ? "Изменить ширину" : "Изменить высоту"}</title>
            <rect x={grip.x * 4 - 9} y={grip.y * 4 - 9} width="18" height="18" fill="transparent"/>
            <rect x="-4" y="-4" width="8" height="8" fill="#fff4f6" stroke="#97273f" strokeWidth="1.5"/>
          </g>
        ))}
      </g>}
    </svg>, host)}
  </>;
}
