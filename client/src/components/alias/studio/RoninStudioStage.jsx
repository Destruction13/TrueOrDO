import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LobbyScene } from "../d10/AliasD10RoomScenes";
import { RoninHardware, RoninLayoutContext } from "../d10/RoninHardware";
import { RONIN_PARTS } from "../d10/roninLayout";
import { workshopAssets } from "./workshopCatalog";
import { pageSizes } from "./workshopPageSizes";
import "../d10/AliasD10.css";
import "./RoninStudioStage.css";

const previewRoom = {
  settings: { difficulty: "hard", turnSeconds: 60, targetScore: 30, skipPenalty: 0 },
};
const previewTeam = { name: "Ронины" };
const previewDocument = '<!doctype html><html lang="ru" class="ronin-studio-document"><head><meta charset="utf-8"><title>Игровая рама Alias</title></head><body></body></html>';
const noAction = () => {};
const partFormat = "application/x-partychaos-workshop-part";

export function startPartDrag(event, type) {
  event.dataTransfer.setData(partFormat, type);
  event.dataTransfer.effectAllowed = "copy";
  const preview = event.currentTarget.querySelector(".ronin-studio__specimen");
  if (preview) event.dataTransfer.setDragImage(preview, preview.clientWidth / 2, preview.clientHeight / 2);
}

function isPartDrag(event) {
  return Array.from(event.dataTransfer.types).includes(partFormat);
}

// A separate viewport lets the lobby use its own media queries and srcset
// while the editor scales the finished artboard to the space available.
async function prepareFrame(event, setTarget) {
  const iframe = event.currentTarget;
  const frame = iframe.contentDocument;
  if (!frame?.body || !frame.documentElement.classList.contains("ronin-studio-document")) return;
  const styles = Array.from(document.head.querySelectorAll('style, link[rel="stylesheet"]'));
  await Promise.all(styles.map(sheet => {
    const copy = sheet.cloneNode(true);
    const ready = copy.tagName === "LINK" ? new Promise(resolve => {
      copy.addEventListener("load", resolve, { once: true });
      copy.addEventListener("error", resolve, { once: true });
    }) : undefined;
    frame.head.append(copy);
    return ready;
  }));
  if (iframe.isConnected && iframe.contentDocument === frame) setTarget(frame.body);
}

function PreviewLobby({ grid, onHeight }) {
  const page = useRef(null);
  useLayoutEffect(() => {
    const node = page.current;
    // Keep focus and pointer interaction on the hardware being edited.
    node.querySelector(".d10-game__sky").inert = true;
    node.querySelector(".d006-hud__content").inert = true;
    const measure = () => onHeight(Math.ceil(node.getBoundingClientRect().height));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [onHeight]);

  return <div ref={page} className="alias-page alias-game alias-d10 ronin-studio-lobby"
    data-alias-theme="night" data-alias-effects="static" data-show-grid={grid}>
    <LobbyScene room={previewRoom} layoutPreview myTeam={previewTeam} activeMembers={[]} readyCount={0}
      isHost hasTeams onRules={noAction} />
  </div>;
}

export default function RoninStudioStage({ parts, selectedId, onSelect, onMove, onResize, onDropPart, lockRatio, onFrameSize, scene = "lobby", device = "desktop", grid = false }) {
  const stage = useRef(null);
  const viewport = useRef(null);
  const [target, setTarget] = useState(null);
  const [draggingPart, setDraggingPart] = useState(false);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [height, setHeight] = useState(560);
  const page = scene === "page" ? pageSizes[device] : null;
  const width = page?.w ?? (device === "mobile" ? 360 : 840);
  const artHeight = page?.h ?? height;
  const scale = Math.min(1, availableWidth / width);
  const editor = useMemo(() => ({ parts, selectedId, onSelect, onMove, onResize, lockRatio, onFrameSize, viewportScale: scale }),
    [parts, selectedId, onSelect, onMove, onResize, lockRatio, onFrameSize, scale]);

  // A library gesture starts in the outer document. Catch its drop above the iframe;
  // otherwise the two documents disagree on drag targets at their shared boundary.
  useEffect(() => {
    const start = event => { if (isPartDrag(event)) setDraggingPart(true); };
    const end = () => setDraggingPart(false);
    document.addEventListener("dragstart", start);
    document.addEventListener("dragend", end);
    return () => {
      document.removeEventListener("dragstart", start);
      document.removeEventListener("dragend", end);
    };
  }, []);

  function showDropPoint(event) {
    if (!isPartDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    const layer = event.currentTarget;
    const rect = layer.getBoundingClientRect();
    layer.dataset.over = "true";
    layer.style.setProperty("--drop-x", `${event.clientX - rect.left}px`);
    layer.style.setProperty("--drop-y", `${event.clientY - rect.top}px`);
  }

  function placePart(event) {
    if (!isPartDrag(event)) return;
    event.preventDefault();
    setDraggingPart(false);
    const type = event.dataTransfer.getData(partFormat);
    if (!Object.hasOwn(RONIN_PARTS, type) && !Object.hasOwn(workshopAssets, type)) return;
    const svg = target.querySelector("svg[data-ronin-hardware]");
    const matrix = svg?.getScreenCTM();
    if (!matrix) return;
    const iframe = viewport.current;
    const rect = iframe.getBoundingClientRect();
    const point = svg.createSVGPoint();
    point.x = (event.clientX - rect.left) * iframe.clientWidth / rect.width;
    point.y = (event.clientY - rect.top) * iframe.clientHeight / rect.height;
    const local = point.matrixTransform(matrix.inverse());
    onDropPart(type, { x: local.x, y: local.y });
  }

  useLayoutEffect(() => {
    const node = stage.current;
    const measure = () => setAvailableWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return <div ref={stage} className="ronin-studio-stage">
    <div className="ronin-studio-stage__board" style={{ width: width * scale, height: artHeight * scale }}>
      <iframe ref={viewport} title={device === "mobile" ? "Мобильный холст Ронина" : "Настольный холст Ронина"}
        className="ronin-studio-stage__frame" srcDoc={previewDocument}
        style={{ width, height: artHeight, transform: `scale(${scale})` }} onLoad={event => prepareFrame(event, setTarget)} />
      {draggingPart && target && onDropPart && <div className="ronin-studio-stage__drop" aria-hidden="true"
        onDragEnter={showDropPoint} onDragOver={showDropPoint} onDragLeave={event => { delete event.currentTarget.dataset.over; }}
        onDrop={placePart}/>}
    </div>
    {target && createPortal(
      <RoninLayoutContext.Provider value={editor}>
        {page ? <div className="workshop-page-plane" data-show-grid={grid} style={{width, height:artHeight}}>
          <svg viewBox={`0 0 ${width} ${artHeight}`} aria-hidden="true">
            <RoninHardware w={width} h={artHeight} scene="page"/>
          </svg>
        </div> : <PreviewLobby grid={grid} onHeight={setHeight} />}
      </RoninLayoutContext.Provider>, target)}
  </div>;
}
