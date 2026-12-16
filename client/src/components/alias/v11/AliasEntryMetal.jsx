import "./AliasEntryMetal.css";

// Inner edges of the three open slots in the supplied 2001 × 786 shell.
const vents = [
  "M1513 669.7 1541 669.7 1504.5 707 1477 707Z",
  "M1566 669.7 1593.5 669.7 1557 707 1530 707Z",
  "M1619.5 669.7 1646 669.7 1610 707 1583 707Z",
];

function MaterialLight({ id, color, strength, height }) {
  return <filter id={id} x="0%" y="0%" width="100%" height="100%"
    primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
    <feColorMatrix in="SourceGraphic" type="luminanceToAlpha" result="facets" />
    <feComponentTransfer in="facets" result="reflectivity">
      <feFuncA type="linear" slope={strength} intercept="-.055" />
    </feComponentTransfer>
    <feDiffuseLighting in="SourceAlpha" surfaceScale="0" diffuseConstant="1" lightingColor={color} result="lamp">
      <feSpotLight x="-.14" y={height} z=".46" pointsAtX=".12" pointsAtY=".5" pointsAtZ="0"
        specularExponent="3" limitingConeAngle="54" />
    </feDiffuseLighting>
    <feComposite in="lamp" in2="reflectivity" operator="in" result="reflection" />
    <feBlend in="reflection" in2="SourceGraphic" mode="screen" result="lit" />
    <feComposite in="lit" in2="SourceGraphic" operator="atop" />
  </filter>;
}

export default function AliasEntryMetal() {
  return <div className="v11-entry-panel__art v11-entry-metal" aria-hidden="true">
    <svg className="v11-entry-metal__lamps" viewBox="0 0 2001 786" preserveAspectRatio="none" focusable="false">
      <defs>
        <MaterialLight id="alias-entry-metal-night" color="#8fc6ff" strength="1.5" height=".27" />
        <MaterialLight id="alias-entry-metal-day" color="#f2e3d5" strength=".7" height="-.15" />
        <linearGradient id="alias-entry-vent-core" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop stopColor="#92152d" /><stop offset=".48" stopColor="#fa304c" />
          <stop offset="1" stopColor="#ff9394" />
        </linearGradient>
        <filter id="alias-entry-vent-bloom" x="-40%" y="-55%" width="180%" height="210%">
          <feGaussianBlur stdDeviation="3.4" />
        </filter>
      </defs>
      {vents.map((shape, index) => <g key={shape} className="v11-entry-metal__vent" style={{ "--vent": index }}>
        <path d={shape} fill="#ff2d49" filter="url(#alias-entry-vent-bloom)" opacity=".75" />
        <path d={shape} fill="url(#alias-entry-vent-core)" />
      </g>)}
    </svg>
  </div>;
}
