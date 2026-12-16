import { useId } from "react";
import { stageLooks } from "./gameMenuStageLooks";

const width = 1000;
const height = 563;

function ToneFilter({ id, saturation, gain, exponent, offset = 0 }) {
  return (
    <filter id={id} colorInterpolationFilters="sRGB">
      <feColorMatrix type="saturate" values={saturation} />
      <feComponentTransfer>
        <feFuncR type="gamma" amplitude={gain[0]} exponent={exponent} offset={offset} />
        <feFuncG type="gamma" amplitude={gain[1]} exponent={exponent} offset={offset} />
        <feFuncB type="gamma" amplitude={gain[2]} exponent={exponent} offset={offset} />
      </feComponentTransfer>
    </filter>
  );
}

function LightFalloff({ id, at, strength }) {
  const [x, y, radius] = at;
  return (
    <radialGradient id={id} cx={x + "%"} cy={y + "%"} r={radius + "%"}>
      <stop stopColor="white" stopOpacity={strength} />
      <stop offset=".38" stopColor="white" stopOpacity={strength * .76} />
      <stop offset=".76" stopColor="white" stopOpacity={strength * .24} />
      <stop offset="1" stopColor="white" stopOpacity="0" />
    </radialGradient>
  );
}

export default function GameMenuLighting({ game, image, wardrobe }) {
  const id = useId();
  const { moon, bounce, keyColor, accent, accentTone, spill, lamp, beam, outfit } = stageLooks[game];
  const resource = (name) => id + "-" + name;
  const paint = (name) => "url(#" + resource(name) + ")";
  const href = (name) => "#" + resource(name);
  const area = { x: 0, y: 0, width, height };

  return (
    <svg
      className="game-menu-scene__effects"
      viewBox="0 0 1000 563"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <image id={resource("plate")} href={image} width={width} height={height} preserveAspectRatio="none" />
        <image id={resource("outfit")} href={wardrobe} width={width} height={height} preserveAspectRatio="none" />
        <filter id={resource("feather")}>
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <mask id={resource("wardrobe")} maskUnits="userSpaceOnUse" {...area}>
          <path d={outfit} fill="white" filter={paint("feather")} />
        </mask>
        <g id={resource("dressed")}>
          <use href={href("plate")} />
          <use href={href("outfit")} mask={paint("wardrobe")} />
        </g>

        <ToneFilter id={resource("shadow")} saturation=".28" gain={[.14, .17, .21]} exponent="1.2" offset=".006" />
        <ToneFilter id={resource("moonlight")} saturation=".54" gain={keyColor} exponent="1.65" offset=".008" />
        <ToneFilter id={resource("gel")} saturation=".08" gain={accentTone} exponent="2.6" />
        <LightFalloff id={resource("key")} at={moon} strength=".9" />
        <LightFalloff id={resource("bounce")} at={bounce} strength=".43" />
        <mask id={resource("exposure")} maskUnits="userSpaceOnUse" {...area}>
          <rect {...area} fill={paint("key")} />
          <rect {...area} fill={paint("bounce")} />
        </mask>
        {spill.map((at, index) => (
          <LightFalloff key={index} id={resource("spill-" + index)} at={at} strength={index === 0 ? ".81" : ".62"} />
        ))}
        <mask id={resource("spill")} maskUnits="userSpaceOnUse" {...area}>
          {spill.map((_, index) => <rect key={index} {...area} fill={paint("spill-" + index)} />)}
        </mask>

        {lamp && (
          <radialGradient id={resource("lamp")} gradientUnits="userSpaceOnUse" cx={lamp.x} cy={lamp.y} r={lamp.radius}>
            <stop stopColor={lamp.core} stopOpacity=".95" />
            <stop offset=".28" stopColor={accent} stopOpacity=".78" />
            <stop offset=".61" stopColor={accent} stopOpacity=".23" />
            <stop offset="1" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        )}
        {beam && (
          <linearGradient id={resource("beam")}>
            <stop stopColor={accent} stopOpacity=".22" />
            <stop offset=".56" stopColor={accent} stopOpacity=".09" />
            <stop offset="1" stopColor={accent} stopOpacity="0" />
          </linearGradient>
        )}
      </defs>

      <g className="game-menu-scene__day">
        <rect {...area} fill={accent} mask={paint("spill")} opacity=".10" style={{ mixBlendMode: "multiply" }} />
        {lamp && <rect {...area} fill={paint("lamp")} opacity=".28" style={{ mixBlendMode: "multiply" }} />}
      </g>

      <g className="game-menu-scene__night">
        <use href={href("dressed")} filter={paint("shadow")} />
        <use href={href("dressed")} filter={paint("moonlight")} mask={paint("exposure")} />
        <use href={href("dressed")} filter={paint("gel")} mask={paint("spill")} style={{ mixBlendMode: "screen" }} />
        {beam && <path d={beam} fill={paint("beam")} filter={paint("feather")} style={{ mixBlendMode: "screen" }} />}
        {lamp && <rect {...area} fill={paint("lamp")} style={{ mixBlendMode: "screen" }} />}
      </g>
    </svg>
  );
}
