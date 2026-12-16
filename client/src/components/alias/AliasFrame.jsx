import { useId } from "react";
import { GAME_IDS, useSettings } from "../../context/SettingsContext";
import { useGameMenuTheme } from "../mascots/GameMenuArtwork";
import "./AliasFrame.css";

const positions = ["start", "middle", "end"];
// The crop is the rightmost tile of the 1280 × 298 top ornament strip.
const ornamentViewBox = "0 0 328.205 298";
const nightFramePieces = [
  { position: "start", asset: "corner-start", width: 152, height: 98 },
  { position: "end", asset: "corner-end", width: 166, height: 92 },
  { position: "lower-start", asset: "corner-lower", width: 144, height: 76 },
  { position: "lower-end", asset: "corner-lower", width: 144, height: 76 },
  { position: "top-center", asset: "torii", width: 154, height: 76 },
  { position: "bottom-center", asset: "sakura", width: 132, height: 46 },
];

function SunReflection({ id }) {
  return (
    <svg className="alias-frame__inlay" viewBox={ornamentViewBox} focusable="false">
      <defs>
        <clipPath id={`${id}-gold-curl`}>
          <path d="M266 49 C264 40 274 34 285 36 C301 38 310 53 310 67 C311 85 297 101 270 104 L268 96 C289 94 301 83 302 68 C302 55 294 45 284 43 C277 41 272 44 273 49 Z" />
        </clipPath>
        <radialGradient id={`${id}-sun`}>
          <stop offset="0" stopColor="#fffef2" />
          <stop offset=".24" stopColor="#fff9df" />
          <stop offset=".49" stopColor="#ffd473" stopOpacity=".97" />
          <stop offset=".74" stopColor="#db8c27" stopOpacity=".74" />
          <stop offset="1" stopColor="#d18225" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g clipPath={`url("#${id}-gold-curl")`}>
        <ellipse
          className="alias-frame__sun"
          cx="279" cy="42" rx="25" ry="27"
          fill={`url("#${id}-sun")`}
        />
      </g>
    </svg>
  );
}

function NightReadout({ id, number, active, motion }) {
  // The top-right corner piece and the readout use the same coordinate space.
  const glass = "M40 17H109L119 31H29Z";

  return (
    <svg className="alias-frame__hud-readout" viewBox="27 15 96 18" focusable="false">
      <defs>
        <linearGradient id={`${id}-glass`} x2="0" y2="100%">
          <stop stopColor="#512247" stopOpacity=".8" />
          <stop offset="1" stopColor="#1a0d1d" stopOpacity=".88" />
        </linearGradient>
        <linearGradient id={`${id}-scan`}>
          <stop stopColor="#ff5169" stopOpacity="0" />
          <stop offset=".62" stopColor="#ff9767" stopOpacity=".58" />
          <stop offset=".88" stopColor="#fff2ab" />
          <stop offset="1" stopColor="#ff82dc" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}-glass-clip`}>
          <path d={glass} />
        </clipPath>
      </defs>
      <path d={glass} fill={`url("#${id}-glass")`} />
      <g clipPath={`url("#${id}-glass-clip")`}>
        <path className="alias-frame__hud-grid" d="M29 19H119M29 22H119M29 28H119" />
        <path className="alias-frame__hud-status" data-active={active} d="M99 22h4l-3 5h-4Z" />
        {motion && <path className="alias-frame__scan" fill={`url("#${id}-scan")`} d="M4 17H25L34 31H13Z" />}
        <text
          className="alias-frame__digits"
          data-resolve={motion || undefined}
          data-active={active}
          x="69"
          y="24.5"
          dominantBaseline="central"
          textAnchor="middle"
        >
          {number}
        </text>
      </g>
    </svg>
  );
}

function NightFrame({ id, number, sequence, active, motion }) {
  return (
    <div className="alias-frame alias-frame--japan" data-frame-theme="night" aria-hidden="true">
      <span className="alias-frame__word-rail alias-frame__word-rail--top" />
      <span className="alias-frame__word-rail alias-frame__word-rail--bottom" />
      {nightFramePieces.map(({ position, asset, width, height }) => (
        <span key={position} className={`alias-frame__word-piece alias-frame__word-piece--${position}`}>
          <img
            src={`/illustrations/alias/japan/word-${asset}.svg`}
            alt=""
            width={width}
            height={height}
            draggable={false}
          />
          {position === "end" && (
            <NightReadout key={sequence} id={id} number={number} active={active} motion={motion} />
          )}
        </span>
      ))}
    </div>
  );
}

export default function AliasFrame({ active, sequence = 0 }) {
  const { theme } = useGameMenuTheme();
  const { isShadersDisabled } = useSettings();
  const id = useId();
  const motion = active && !isShadersDisabled(GAME_IDS.ALIAS);
  if (theme === "night") {
    return <NightFrame id={id} sequence={sequence} number={String(sequence + 1).padStart(2, "0")} active={active} motion={motion} />;
  }

  return (
    <div className="alias-frame" data-frame-theme={theme} aria-hidden="true">
      {["top", "bottom"].map((edge) => (
        <span className={`alias-frame__rail alias-frame__rail--${edge}`} key={edge}>
          {positions.map((position) => (
            <span
              className={`alias-frame__art alias-frame__art--${position}`}
              key={position}
            >
              {edge === "top" && position === "end" && motion && (
                <SunReflection key={Math.floor(sequence / 4)} id={id} />
              )}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}
