// The workshop artwork supplies the silhouettes, bevels and engraving.
// The colours below come from the D006 mounts, steel trim and lacquered right flank.
const materials = {
  armor:     { face: "#29252a", bevel: "#19161b", edge: "#827679" },
  rail:      { face: "#413d42", bevel: "#242329", edge: "#93898a" },
  face:      { face: "var(--d006-signal-face)", bevel: "#151115", edge: "#78676c" },
  oxblood:   { face: "#84102d", bevel: "#480d20", edge: "#dc2147" },
  lacquer:   { face: "#bc0b30", bevel: "#690924", edge: "#fa1948" },
  edgeSteel: { face: "#989094", bevel: "#59545b", edge: "#c0b6b1" },
};

function Metal({ id, material }) {
  return <filter id={id} colorInterpolationFilters="sRGB">
    <feColorMatrix in="SourceGraphic" type="luminanceToAlpha" result="sourceInk"/>
    <feComponentTransfer in="sourceInk" result="midAndLightInk">
      <feFuncA type="linear" slope="7" intercept="-3.4"/>
    </feComponentTransfer>
    <feComponentTransfer in="sourceInk" result="lightInk">
      <feFuncA type="linear" slope="7" intercept="-5.2"/>
    </feComponentTransfer>
    <feFlood floodColor="var(--pc-d10-surface-raised)" result="engraving"/>
    <feFlood floodColor={material.bevel}/>
    <feComposite in2="midAndLightInk" operator="in" result="bevel"/>
    <feFlood floodColor={material.face}/>
    <feComposite in2="lightInk" operator="in" result="panel"/>
    <feMerge>
      <feMergeNode in="engraving"/><feMergeNode in="bevel"/><feMergeNode in="panel"/>
    </feMerge>
    <feComposite in2="SourceAlpha" operator="in" result="metal"/>
    {/* Machine the upper lip inside the original silhouette and its slots. */}
    <feOffset in="SourceAlpha" dx=".65" dy=".85" result="inset"/>
    <feComposite in="SourceAlpha" in2="inset" operator="out" result="rim"/>
    <feFlood floodColor={material.edge}/>
    <feComposite in2="rim" operator="in"/>
    <feComposite in2="metal" operator="atop"/>
  </filter>;
}

export function LobbyMetalFilters({ id, only }) {
  const names = only ? [only].flat() : Object.keys(materials);
  return <defs>{names.map(name =>
    <Metal key={name} id={`${id}-ronin-${name}`} material={materials[name]} />
  )}</defs>;
}
