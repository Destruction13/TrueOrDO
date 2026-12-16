import { useId, useMemo } from "react";
import drawing from "../../../../public/alias-d006/ronin-trims.svg?raw";

const definitions = drawing.split("<defs>")[1].split("</defs>")[0];
const profiles = {
  top: { y: 15, height: 28, cuts: [10, 36, 80, 171, 190, 278] },
  bottom: { y: 18, height: 20, cuts: [14, 28, 48, 248, 268, 282] },
};

// Local coordinates begin at (0, 0). Only the two straight runs lengthen.
// Keep the definitions in the drawing so a serialized frame is a portable SVG.
export function AliasRoninTrim({ position, width }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const markup = useMemo(() => ({ __html: definitions.replaceAll("ronin-", `ronin-${id}-`) }), [id]);
  const { y, height, cuts } = profiles[position];
  if (!(width > 0)) return null;

  const sourceWidth = cuts[5] - cuts[0];
  const fixedScale = Math.min(1, width / sourceWidth);
  const straightWidth = cuts[2] - cuts[1] + cuts[4] - cuts[3];
  const lineScale = (width - (sourceWidth - straightWidth) * fixedScale) / straightWidth;
  let offset = 0;
  return <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}
    aria-hidden="true" focusable="false" pointerEvents="none">
    <defs dangerouslySetInnerHTML={markup}/>
    {cuts.slice(1).map((end, i) => {
      const start = cuts[i];
      const span = end - start;
      const scale = i % 2 ? lineScale : fixedScale;
      const x = offset;
      offset += span * scale;
      // Overlap in solid horizontal runs to avoid raster-rounding hairlines.
      const overlap = i ? Math.min(1, 1 / scale) : 0;
      return <svg key={start} x={x - overlap * scale} width={(span + overlap) * scale} height={height}
        viewBox={`${start - overlap} ${y} ${span + overlap} ${height}`} preserveAspectRatio="none" overflow="hidden">
        <use href={`#ronin-${id}-${position}`}/>
      </svg>;
    })}
  </svg>;
}
