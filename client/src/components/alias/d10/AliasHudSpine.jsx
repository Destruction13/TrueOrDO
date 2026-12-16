// Coordinates are local to the approved 53 × 476 upright. Only three straight
// spans change length. The diagonal cuts and the two machined sockets are rigid.
function spanY(height) {
  const stretch = Math.max(0, (height - 330) / 146);
  const portion = (y, from, to) => Math.max(0, Math.min(y, to) - from);
  return y => y + (stretch - 1) *
    (portion(y, 143, 198) + portion(y, 250, 272) + portion(y, 307, 376));
}

export default function AliasHudSpine({ w, h, id }) {
  const y = spanY(h - 84);
  const panel = id + "-spine-panel";
  const rim = id + "-spine-rim";
  const mount = id + "-spine-mount";
  const needle = id + "-spine-needle";
  const tail = id + "-spine-tail";
  const tie = id + "-spine-tie";
  // Both ends go under the steel caps; the exposed run is perfectly upright.
  const tiePath = `M29 77l-7 8V${y(381) - 8}l6.4 8v6`;
  return <g className="d006-hud-art__right-spine" transform={`translate(${w - 53} 62)`}>
    <defs>
      <linearGradient id={panel} x1="0" x2="1">
        <stop stopColor="#dc1039"/><stop offset=".12" stopColor="#bc0b30"/>
        <stop offset=".59" stopColor="#af0a2b"/><stop offset=".9" stopColor="#ba0c30"/><stop offset="1" stopColor="#e01b43"/>
      </linearGradient>
      <linearGradient id={rim} x2=".92" y2=".8">
        <stop stopColor="#c0b6b1"/><stop offset=".26" stopColor="#697075"/><stop offset=".55" stopColor="#8c7479"/>
        <stop offset=".78" stopColor="#59545b"/><stop offset="1" stopColor="#9a9492"/>
      </linearGradient>
      <linearGradient id={mount} x2=".35" y2="1">
        <stop stopColor="#413d42"/><stop offset=".4" stopColor="#242329"/><stop offset="1" stopColor="#141318"/>
      </linearGradient>
      <linearGradient id={needle} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#270a13"/><stop offset=".6" stopColor="#a71b3c"/><stop offset=".8" stopColor="#d12649"/><stop offset="1" stopColor="#690924"/>
      </linearGradient>
      <linearGradient id={tail} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#fa1948"/><stop offset=".35" stopColor="#f01943"/><stop offset=".57" stopColor="#8d112d"/><stop offset="1" stopColor="#290c17"/>
      </linearGradient>
      <linearGradient id={tie} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#ce9190"/><stop offset=".08" stopColor="#b55064"/>
        <stop offset=".52" stopColor="#955762"/><stop offset=".91" stopColor="#b95066"/>
        <stop offset="1" stopColor="#d5948f"/>
      </linearGradient>
    </defs>
    <g className="d006-hud-art__socket-tie" fill="none" strokeLinejoin="bevel">
      <path d={tiePath} stroke="#3b202a" strokeWidth="4"/>
      <path d={tiePath} stroke={`url(#${tie})`} strokeWidth="1.65"/>
    </g>
    <path d="M29.2 7l.8 16v39h-1.8V24Z" fill={`url(#${needle})`}/>
    <path d={`M35 54l14 13V${y(213)}l-1 4V${y(290)}l-11 11V${y(424)}l-4 5V${y(305)}l-2 -5V90l9 -1V73l-6 -7Z`}
      fill="#0a090c"/>
    <path d={`M48.5 ${y(218)}V${y(290)}l-11 12V${y(424)}l-4 5`} fill="none" stroke="#70686a" strokeWidth="1.05"/>
    <path d="M34 52l14.5 13.5v44.7l-5 5v6l-12 11.5V92h9V72L34 65Z" fill={`url(#${panel})`}/>
    <path d="M34.5 53.5l13 12.5v44 M32.2 92.5v38.5" fill="none" stroke="#ef1b43" strokeWidth=".8"/>
    <path d={`M31.8 142.2l17.7 -18v${y(208) - 124.2}l-17.7 17.7Z`} fill={`url(#${panel})`}/>
    <path d={`M49.5 125V${y(208)} M32.1 143V${y(223)}`} fill="none" stroke="#ee1f47" strokeWidth=".7"/>
    <path d={`M31.8 ${y(234)}l12 -13.1V${y(289)}l-9.8 10.5 -1 4v${y(381) - y(303.5)}h-2V${y(300)}Z`}
      fill={`url(#${panel})`}/>
    <path d={`M32 ${y(235)}V${y(379)} M43.5 ${y(224)}V${y(288)}`} fill="none" stroke="#e41b43" strokeWidth=".9"/>
    <path d={`M28 ${y(398)}h1.2V${y(451)}l-.6 13Z`} fill={`url(#${tail})`}/>
    <path d={`M32 ${y(398)}l3 -1V${y(426)}l-1.5 3.5V${y(468)}H32Z`} fill={`url(#${tail})`}/>
    <g className="d006-hud-art__socket--upper">
      <path d="M17.7 65.1h9.1l10.9 10v13.3H26.1l-8.4 -8Z" fill="#09090b" stroke="#09090b" strokeWidth="3.5"/>
      <path d="M18.7 65.4h8.1l10 9.9v11.2H27l-8.3 -7.4Z" fill={`url(#${mount})`} stroke={`url(#${rim})`} strokeWidth="1.05"/>
      <path d="M22.4 70.8h3.3l6.8 6.4v4.4h-3.2l-6.9 -6.4Z" fill="#100f13" stroke="#676268" strokeWidth=".82"/>
      <path d="M18.7 78.9l8.3 7.6" fill="none" stroke="#b32a42" strokeWidth="1"/>
    </g>
    <g className="d006-hud-art__socket--lower" transform={`translate(0 ${y(381) - 381})`}>
      <path d="M14 392.9l11.4 -11.5h8.8v12.5l-11 8H14Z" stroke="#09090b" strokeWidth="3.5"/>
      <path d="M14.8 392.8l10.8 -10.7h7.5v10.6l-10.9 8.2h-7.4Z" fill={`url(#${mount})`} stroke={`url(#${rim})`} strokeWidth="1.05"/>
      <path d="M18.8 393.2l7.6 -6.7h2v3.9l-7.1 6.4h-2.5Z" fill="#121116" stroke="#716b70" strokeWidth=".82"/>
      <path d="M15.2 392.3l10.4 -10.3h6.6" fill="none" stroke="#cd3453" strokeWidth="1"/>
    </g>
  </g>;
}
