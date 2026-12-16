/* D09 — native-vector geometry reconstructed from the SIX supplied crops.
 * Intermediate helper for the Figma owner. No text, raster, bevel or shadow.
 * All roles match d08-native-kit/tokens.json exactly. Coordinates are pixels.
 * Corners/couplers stay fixed; straight runs grow when size changes.
 */
(function (root) {
  'use strict';
  const R = {
    bottomRail: '{F7544B5E-4C91-4BDE-B894-B96EAF0AE267}.png',
    headerIdentity: '{85E78184-8231-49EA-9D76-4C8CF525218B}.png',
    gameTop: '{7D846B74-038F-4816-A8FE-3F5FDE03BE2E}.png',
    actions: '{B97A396D-B73C-4E4F-BFEA-BF7011EA9FD4}.png',
    wordTimer: '{F96660D0-B02F-44A1-BC2F-988AD360408F}.png',
    rightSpine: '{B615C093-BDFA-44DF-ADF8-33FE0BBD966D}.png'
  };
  const n = x => Math.round(x * 10) / 10;
  const P = (name, role, path, mode = 'stroke', strokeWidth = 1) =>
    ({name, role, path, mode, strokeWidth: mode === 'fill' ? 0 : strokeWidth});
  const F = (name, role, path) => P(name, role, path, 'fill');
  function hatch(name, x, y, count = 3, role = 'accent/default', height = 7) {
    let path = '';
    for (let i = 0; i < count; i++) {
      const a = x + i * 9;
      path += `M ${a} ${y + height} l ${height} ${-height} h 4 l ${-height} ${height} Z `;
    }
    return F(name, role, path.trim());
  }
  function dot(name, x, y, radius = 1.8, role = 'accent/default') {
    return F(name, role, `M ${x - radius} ${y} a ${radius} ${radius} 0 1 0 ${2 * radius} 0 a ${radius} ${radius} 0 1 0 ${-2 * radius} 0 Z`);
  }
  function result(kind, w, h, body, overlay, safeArea, anchors = {}) {
    return {kind, width:w, height:h, reference:R[kind] || R.actions, body, overlay, safeArea, anchors};
  }

  function gameTop(w = 1000, h = 116) {
    if (w < 720 || h < 108) throw new Error('gameTop minimum 720 x 108');
    const s = n(w * .28), t = n(w * .40), right = n(w * .69), teamW = Math.min(260, n(w * .28));
    const low = h - 10;
    return result('gameTop',w,h,[
      F('Body / top structural strip','surface/inset',
        `M 18 ${h} V 59 L 54 23 H ${s - 18} l 15 -13 H ${t - 27} l 13 13 H ${right - 18} l 22 22 H ${w - 46} l 30 30 V ${h} Z`),
      F('Body / phase ribbon','surface/base',
        `M 52 51 H ${t + 14} L ${t - 17} ${low} H 50 L 31 ${h} V 76 Z`),
      F('Body / team blade','accent/subtle',
        `M ${t + 12} 44 H ${t + teamW - 14} l 17 17 h -17 L ${t + teamW - 61} ${low} H ${t - 20} Z`)
    ],[
      P('Frame / primary stepped skyline','line/base',
        `M 3 ${h - 2} V 60 L 47 16 H ${s - 18} l 14 -14 H ${t - 24} l 16 16 H ${right - 32} l 24 24 H ${right + 42} l 9 -9 H ${w - 162} l 10 -10 H ${w - 50} l 18 18 h 14 l 15 15 V ${h - 3}`),
      P('Frame / inner broken skyline','line/highlight',
        `M 17 ${h - 2} V 66 L 57 26 H ${s - 22} M ${s + 1} 18 H ${t - 28} l 14 14 H ${right - 27} M ${right + 1} 50 H ${w - 48} l 28 28 V ${h - 11}`),
      P('Frame / thin third trace','line/dim',
        `M 24 74 L 64 34 H ${s - 32} l 10 -10 H ${t - 30} M ${t + 27} 27 H ${right - 48} l 9 9 M ${right + 61} 39 H ${w - 180}`),
      P('Phase / open outline','accent/default',
        `M 31 ${h} V 76 L 52 51 H ${t - 4} M 48 ${low} H ${t - 20}`),
      P('Team / slanted outline','accent/default',
        `M ${t - 20} ${low} L ${t + 12} 44 H ${t + teamW - 14} l 17 17 h -17 L ${t + teamW - 61} ${low} H ${t - 20}`),
      P('Team / continuation seam','line/highlight',
        `M ${t + teamW + 5} 61 H ${w - 67}`),
      F('Overlay / left angular cap','accent/default',
        'M 20 53 L 54 19 h 34 l -5 5 H 58 L 25 57 Z'),
      F('Overlay / shoulder notch','line/highlight',
        `M ${s - 42} 24 h 42 l 8 -8 h 22 l -4 4 h -15 l -8 8 h -39 Z`),
      F('Overlay / mid signal','accent/default',
        `M ${t - 25} 13 h 11 l 9 9 h -12 Z`),
      F('Overlay / far right contact','accent/default',
        `M ${w - 38} 32 h 12 l 19 19 v 16 h -4 V 53 l -17 -17 h -7 Z`),
      hatch('Overlay / fine skyline slots',w - 118,36,3,'line/base',8),
      hatch('Phase / short hatch',t - 62,70,3,'accent/default',7)
    ], {x:62,y:61,width:t-142,height:32}, {
      phase:{x:65,y:63,width:t-142,height:30},
      team:{x:t+28,y:54,width:teamW-95,height:40},
      contentStart:{x:28,y:h+8}
    });
  }

  function wordTimer(w = 880, h = 330) {
    if (w < 620 || h < 250) throw new Error('wordTimer minimum 620 x 250');
    const split = n(w * .39), mid = n(w * .60), lower = h - 15;
    const timerX = w - 112;
    return result('wordTimer',w,h,[
      F('Body / word face','surface/inset',
        `M 48 28 H ${timerX - 23} l 12 -8 H ${w - 42} l 29 29 V ${h - 61} l -25 25 H ${w - 73} l -11 11 H 31 L 12 ${h - 34} V 70 Z`),
      F('Body / timer satellite','surface/base',
        `M ${timerX + 16} 1 H ${w - 6} V 29 L ${w - 17} 40 H ${timerX + 8} L ${timerX - 4} 28 V 14 Z`)
    ],[
      P('Frame / outer segmented contour','line/base',
        `M 5 82 V 66 L 45 26 H ${split - 17} l 8 -6 H ${timerX - 25} l 10 -9 H ${timerX + 8} M ${w - 38} 41 l 31 31 V ${h - 57} l -35 35 H ${mid + 6} l -6 -6 H ${split + 8} l -8 6 H 32 L 5 ${h - 48} V 101`),
      P('Frame / second broken contour','line/highlight',
        `M 12 87 V 74 L 51 35 H 153 M 189 28 H ${timerX - 38} M ${w - 28} 56 l 13 13 V ${h - 61} l -28 28 H ${mid + 14} M ${split - 7} ${h - 24} H 39 L 18 ${h - 45} V ${h - 92}`),
      P('Frame / slim right trace','line/dim',
        `M ${w - 20} 56 l 11 11 V ${h - 49} l -35 35 H ${w - 201}`),
      P('Frame / lower inner rail','line/dim',
        `M 65 ${h - 30} H ${split - 11} M ${split + 15} ${h - 29} H ${mid - 13} M ${mid + 21} ${h - 27} H ${w - 107}`),
      F('Overlay / upper-left long elbow','accent/default',
        'M 13 77 L 51 39 h 99 l 6 -5 H 49 L 13 70 Z'),
      F('Overlay / lower-left heel','accent/default',
        `M 12 ${h - 55} v 10 l 22 22 h 50 l -5 -4 H 37 L 16 ${h - 48} v -7 Z`),
      F('Overlay / lower-right stepped corner','accent/default',
        `M ${w - 17} ${h - 75} v 18 l -28 28 h -47 l -12 11 h -11 l 14 -15 h 51 l 29 -29 v -13 Z`),
      F('Overlay / left edge break','accent/default',
        `M 12 132 l 4 4 v 39 l -4 -4 Z`),
      F('Overlay / timer connector square','accent/default',
        `M ${timerX - 19} 23 h 7 v 7 h -7 Z`),
      P('Timer / angular satellite outline','accent/default',
        `M ${timerX + 16} 1 H ${w - 6} V 29 L ${w - 17} 40 H ${timerX + 8} L ${timerX - 4} 28 V 14 Z`),
      P('Timer / short docking seam','line/dim',
        `M ${timerX - 30} 25 h 6 l 7 -7 h 14 M ${w - 16} 43 l 8 8`),
      hatch('Overlay / upper-left edge slots',151,26,4,'accent/default',7),
      hatch('Overlay / lower-left edge slots',48,h-31,4,'accent/default',7),
      P('Overlay / tiny right markers','accent/default',
        `M ${w - 3} 144 l -4 5 M ${w - 3} 154 l -4 5 M ${w - 3} 164 l -4 5`,'stroke',2)
    ], {x:46,y:60,width:w-99,height:h-110}, {
      timer:{x:timerX+12,y:7,width:88,height:25},
      label:{x:90,y:62,width:w-180,height:29},
      word:{x:48,y:108,width:w-99,height:h-200},
      helper:{x:88,y:h-87,width:w-176,height:30}
    });
  }

  function rightSpine(w = 40, h = 470) {
    if (w < 40 || h < 360) throw new Error('rightSpine minimum 40 x 360');
    const x=w-20, edge=w-6, a=n(h*.29), b=n(h*.51), c=h-155, low=h-76;
    return result('rightSpine',w,h,[
      F('Body / thin spine carrier','surface/raised',
        `M ${x-6} 51 H ${edge+5} V ${c+11} l -13 13 V ${h-42} H ${x-5} V 82 l -6 -6 V 59 Z`),
      F('Body / upper articulated blade','accent/default',
        `M ${x} 48 l 16 16 V ${a-16} l -16 16 V 99 l -4 -4 V 55 Z`),
      F('Body / middle blade','accent/pressed',
        `M ${x} ${a+9} l 16 -16 V ${b-16} l -16 16 Z`),
      F('Body / lower blade','accent/subtle',
        `M ${x} ${b+10} l 16 -16 V ${c-5} l -13 13 V ${low-8} h -3 Z`),
      F('Body / upper clamp','surface/base',
        `M 0 66 H 10 l 6 -6 h 9 l 10 10 v 16 H 25 L 13 74 H 0 Z`),
      F('Body / lower clamp','surface/base',
        `M 0 ${low+6} h 11 l 9 -9 h 12 v 15 l -10 10 H 0 Z`)
    ],[
      P('Frame / long left conductor','accent/default',
        `M ${x-6} 2 V 51 M ${x-6} 93 V ${low-9} M ${x-6} ${low+26} V ${h-2}`),
      P('Frame / parallel left conductor','line/base',
        `M ${x-11} 94 V ${low-11} M ${x-11} ${low+25} V ${h-19}`),
      P('Frame / segmented right trace','line/dim',
        `M ${edge+4} 65 V ${c+11} l -13 13 V ${h-49}`),
      P('Blade / continuous fine boundary','accent/default',
        `M ${x} 48 l 16 16 V ${c-5} l -13 13 V ${low-8}`),
      P('Clamp / top articulated outline','line/highlight',
        'M 0 62 h 11 l 9 -9 h 10 l 9 9 v 25 H 25 L 13 77 H 0 M 0 68 h 10'),
      P('Clamp / top inner polygon','line/dim',
        'M 20 61 h 7 l 8 8 v 12 h -8 l -7 -7 Z'),
      P('Clamp / bottom articulated outline','line/highlight',
        `M 0 ${low+2} h 10 l 11 -11 h 14 v 20 l -11 13 H 0 M 0 ${low+19} h 19`),
      P('Clamp / bottom inner polygon','line/dim',
        `M 21 ${low+1} l 6 -6 h 5 v 11 l -8 8 h -5 Z`),
      F('Clamp / tiny top contact','accent/default','M 0 72 h 11 v 3 H 0 Z'),
      F('Clamp / tiny bottom contact','accent/default',
        `M ${x-1} ${low+23} h 4 v 26 h -4 Z`)
    ], {x:0,y:0,width:0,height:0}, {upperClamp:{x:22,y:64},lowerClamp:{x:26,y:low+4}});
  }

  function bottomRail(w = 1000, h = 60) {
    if (w < 650 || h < 48) throw new Error('bottomRail minimum 650 x 48');
    const a=n(w*.22), b=n(w*.39), c=n(w*.58), d=n(w*.76), y=h-12;
    return result('bottomRail',w,h,[
      F('Body / shallow bottom band','surface/inset',
        `M 6 3 l 28 28 H ${a-16} l 12 -12 H ${b-15} l 18 15 H ${c-22} l 8 -8 h 43 l 8 8 H ${d-5} l 14 -14 H ${w-30} l 22 -22 v 11 l -25 28 H ${d+8} l -12 11 H ${b+5} l -18 -16 H ${a+6} l -20 20 H 41 L 6 15 Z`)
    ],[
      P('Frame / angular upper seam','line/highlight',
        `M 9 0 l 33 33 H ${a-23} l 12 -12 H ${b-17} l 17 16 H ${c-25} l 8 -8 h 45 l 8 8 H ${d-6} l 13 -13 H ${w-36} l 24 -24 H ${w-6}`),
      P('Frame / lower continuous broken track','line/base',
        `M 2 0 v 14 l 38 38 H ${a-12} l 20 -20 H ${b-10} l 16 16 H ${d+2} l 11 -11 H ${w-30} l 29 -29`),
      P('Frame / short middle seam','line/dim',
        `M ${a+17} 24 H ${b-20} M ${b+29} 43 H ${c-29} M ${d+41} 31 H ${w-128}`),
      F('Overlay / left lower elbow','accent/default',
        `M 3 12 l 36 36 H ${a-11} l 17 -17 h 28 l -4 -4 H ${a+6} l -17 17 H 41 L 6 9 Z`),
      F('Overlay / quiet center inlay','accent/default',
        `M ${c+57} 36 h 86 l -6 5 h -74 Z`),
      F('Overlay / far right angular cap','accent/default',
        `M ${w-11} 2 v 10 l -28 28 H ${w-185} l 4 3 H ${w-34} l 29 -29 V 2 Z`),
      hatch('Overlay / right slot bank',w-146,28,6,'accent/default',8),
      dot('Detail / left dot 1',49,44),dot('Detail / left dot 2',61,44),dot('Detail / left dot 3',73,44),
      dot('Detail / center dot 1',c-3,41,1.5,'line/base'),dot('Detail / center dot 2',c+8,41,1.5),dot('Detail / center dot 3',c+19,41,1.5)
    ], {x:0,y:0,width:0,height:0});
  }

  function correctAction(w = 310, h = 56) {
    if (w < 210 || h < 48) throw new Error('correctAction minimum 210 x 48');
    return result('correctAction',w,h,[
      F('Body / Ronin action blade','accent/default',
        `M 31 3 H ${w-4} l -6 9 h -5 L ${w-35} ${h-14} H ${w-60} l -9 9 H 3 Z`)
    ],[
      P('Frame / detached trailing heel','accent/default',
        `M ${w-61} ${h-6} H ${w-26} L ${w-7} 23`,'stroke',2),
      hatch('Detail / three dark inset slots',w-57,h-23,3,'text/on-accent',7)
    ], {x:39,y:10,width:w-100,height:h-20}, {label:{x:39,y:10,width:w-100,height:h-20}});
  }
  function skipAction(w = 310, h = 56) {
    if (w < 210 || h < 48) throw new Error('skipAction minimum 210 x 48');
    const shell=`M 19 5 H ${w-11} l 6 6 V ${n(h/2)-5} h -7 v 10 h 7 V ${h-11} l -6 6 H 19 l -6 -6 H 7 V 18 Z`;
    return result('skipAction',w,h,[F('Body / new quiet skip','surface/inset',shell)],[
      P('Frame / open precise outline','line/highlight',shell),
      P('Frame / short inner top run','line/dim',`M 30 11 H ${w-62}`),
      P('Frame / lower secondary seam','line/dim',`M 48 ${h-12} H ${w-49}`),
      F('State / tiny left signal','accent/default','M 7 25 h 3 v 11 H 7 Z')
    ],{x:29,y:12,width:w-65,height:h-24},{label:{x:29,y:12,width:w-65,height:h-24}});
  }

  function headerIdentity(w = 460, h = 64) {
    if (w < 370 || h < 56) throw new Error('headerIdentity minimum 370 x 56');
    const split=176;
    return result('headerIdentity',w,h,[
      F('Body / Alias solid slash','accent/default',
        `M 29 6 H ${split-8} l 6 5 h 18 L ${split-8} ${h-13} H 3 Z`),
      F('Body / code joined blade','surface/inset',
        `M ${split+20} 7 H ${w-7} V ${h-25} l -15 16 H ${split-10} Z`)
    ],[
      P('Frame / code upper-right outline','accent/default',
        `M ${split+20} 7 H ${w-7} V ${h-25} l -15 16 H ${split-10}`),
      P('Frame / small leading stair','accent/default','M 0 39 h 14 l 16 -18 h 13'),
      P('Frame / lower header signal','accent/default',
        `M 0 ${h-2} H 63 l 7 -5 H ${w-34} l 8 -7 h 24`),
      P('Frame / second lower trace','line/dim',
        `M 20 ${h-1} H 57 l 7 -5 H ${w-40}`),
      F('Detail / Alias upper chip','text/on-accent',`M ${split-25} 7 h 10 l 4 3 h -10 Z`),
      F('Detail / Alias lower chip','text/on-accent',`M 16 ${h-17} h 11 l 4 3 H 13 Z`)
    ],{x:42,y:13,width:120,height:h-29},{
      alias:{x:42,y:12,width:118,height:h-27},
      code:{x:split+32,y:13,width:w-split-91,height:h-30},
      copy:{x:w-47,y:16,width:22,height:22}
    });
  }

  const builders={gameTop,wordTimer,rightSpine,bottomRail,correctAction,skipAction,headerIdentity};
  function buildReferencePart(kind,w,h) {
    if (!builders[kind]) throw new Error('Unknown D09 family '+kind);
    return builders[kind](w,h);
  }
  const fidelityChecklist=[
    'Bottom rail: long lower perimeter is stepped, not straight; asymmetric lower-left elbow, central raised section, right diagonal cap, three tiny left dots and separate six-slot bank remain distinct vectors.',
    'Header identity: solid ALIAS slash and adjacent outlined code blade share one diagonal joint; code copy is separate content; thin under-header rail includes its own step.',
    'Game top: three offset interrupted skyline contours; phase ribbon sits left, separate team blade overlaps it with a pronounced long diagonal and small upper-right step; top caps are not a full bevel.',
    'Actions: Correct retains the long Ronin slash, notched trailing heel and three dark inset slots; Skip is a calmer independent outline variant with matching height, not a recolored copy.',
    'Word/timer: timer is a small separate top-right satellite, connected by a tiny square; word frame has upper-left long elbow, doubled broken outlines, right edge ticks and stepped lower-right cap; center is quiet.',
    'Right spine: two main narrow colored blade sections are split by diagonal gaps; parallel thin conductor and two asymmetric clamping couplers are independently editable; it is never a plain red vertical rectangle.'
  ];
  const api={...builders,buildReferencePart,referenceFiles:R,fidelityChecklist};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.D09Geometry=api;
})(typeof globalThis!=='undefined'?globalThis:this);
