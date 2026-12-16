/* D10 narrow patch over D09. Only action pairing + word-frame fidelity.
 * All colors remain semantic; D10 Figma variables own the new materials.
 * Load D09 before this file in a browser, or require this file from Node.
 */
(function (root) {
  'use strict';
  const base = (typeof module !== 'undefined' && module.exports)
    ? require('./d09-reference-geometry.js') : root.D09Geometry;
  if (!base) throw new Error('Load D09Geometry before D10Geometry');
  const n = x => Math.round(x * 10) / 10;
  function patch(parts, name, values) {
    const item=parts.find(p=>p.name===name);
    if(!item) throw new Error('Missing D09 path: '+name);
    Object.assign(item,values);
  }

  function correctAction(w=360,h=56) {
    const p=base.correctAction(w,h);
    // D10 uses light on-accent text, while the reference's cut-in slots stay dark.
    patch(p.overlay,'Detail / three dark inset slots',{role:'surface/inset'});
    // Same optical label center/baseline for both controls.
    p.safeArea={x:43,y:10,width:w-86,height:h-20};
    p.anchors.label={...p.safeArea};
    return p;
  }
  function skipAction(w=340,h=56) {
    // Intentionally use the SAME Ronin constructor, including heel and slots.
    const p=correctAction(w,h);
    p.kind='skipAction';
    p.body[0].name='Body / Ronin secondary blade';
    p.body[0].role='surface/inset';
    p.overlay.unshift({
      name:'Frame / matching Ronin secondary outline',role:'line/highlight',
      path:p.body[0].path,mode:'stroke',strokeWidth:1.25
    });
    patch(p.overlay,'Frame / detached trailing heel',{role:'line/highlight',strokeWidth:1.5});
    patch(p.overlay,'Detail / three dark inset slots',{
      name:'Detail / three neutral inset slots',role:'line/base'
    });
    return p;
  }

  function wordTimer(w=848,h=330) {
    const p=base.wordTimer(w,h);
    const split=n(w*.39), mid=n(w*.60), tx=w-100;
    const timerPath=`M ${tx+14} 1 H ${w-6} V 30 L ${w-17} 41 H ${tx+8} L ${tx-3} 29 V 14 Z`;

    // The reference's TOP shoulder is beside the first hatch at x~150.
    // D09 incorrectly reused the BOTTOM shoulder at 39% of total width.
    patch(p.overlay,'Frame / outer segmented contour',{
      path:`M 5 82 V 66 L 45 26 H 145 l 8 -6 H ${tx-25} l 10 -9 H ${tx+8} M ${w-38} 41 l 31 31 V ${h-57} l -35 35 H ${mid+6} l -6 -6 H ${split+8} l -8 6 H 32 L 5 ${h-48} V 101`
    });
    patch(p.overlay,'Frame / second broken contour',{
      path:`M 12 87 V 74 L 51 35 H 153 M 189 28 H ${tx-38} M ${w-28} 56 l 13 13 V ${h-61} l -28 28 H ${mid+14} M ${split-7} ${h-24} H 39 L 18 ${h-45} V ${h-92}`
    });
    // A fine bright elbow, not the broad dusty-pink strip of D09.
    patch(p.overlay,'Overlay / upper-left long elbow',{
      path:'M 13 78 L 60 31 H 149',mode:'stroke',strokeWidth:2.4
    });
    patch(p.overlay,'Overlay / lower-left heel',{
      path:`M 12 ${h-55} V ${h-45} L 34 ${h-23} H 86`,mode:'stroke',strokeWidth:2
    });

    // Compact 100px-class timer satellite, kept completely separate.
    patch(p.body,'Body / timer satellite',{path:timerPath});
    patch(p.overlay,'Timer / angular satellite outline',{path:timerPath});
    patch(p.overlay,'Overlay / timer connector square',{
      path:`M ${tx-19} 23 h 7 v 7 h -7 Z`
    });
    patch(p.overlay,'Timer / short docking seam',{
      path:`M ${tx-30} 25 h 6 l 7 -7 h 14 M ${w-16} 43 l 8 8`
    });
    patch(p.body,'Body / word face',{
      path:`M 48 28 H ${tx-23} l 12 -8 H ${w-42} l 29 29 V ${h-61} l -25 25 H ${w-73} l -11 11 H 31 L 12 ${h-34} V 70 Z`
    });
    // Very short neutral glints in the bottom broken metal trace.
    p.overlay.push({
      name:'Frame / two short neutral bottom glints',role:'line/highlight',
      path:`M ${n(w*.26)} ${h-22} h 18 M ${n(w*.75)} ${h-22} h 18`,
      mode:'stroke',strokeWidth:1
    });
    p.anchors.timer={x:tx+11,y:7,width:80,height:27};
    p.anchors.word={x:48,y:108,width:w-99,height:h-200};
    return p;
  }

  function headerIdentity(w=460,h=64) {
    const p=base.headerIdentity(w,h);
    patch(p.overlay,'Detail / Alias upper chip',{role:'surface/inset'});
    patch(p.overlay,'Detail / Alias lower chip',{role:'surface/inset'});
    return p;
  }

  const builders={
    gameTop:base.gameTop,wordTimer,rightSpine:base.rightSpine,
    bottomRail:base.bottomRail,correctAction,skipAction,
    headerIdentity
  };
  function buildReferencePart(kind,w,h) {
    if(!builders[kind]) throw new Error('Unknown D10 family '+kind);
    return builders[kind](w,h);
  }
  const fidelityChecklist=[...base.fidelityChecklist];
  fidelityChecklist[3]='Both actions use the identical Ronin profile and trailing heel; Skip is dark with neutral outline and neutral slots, Correct is saturated primary with dark slots. Widths340/360, height56, gap32, same label center/baseline. No D09 stepped rectangular Skip remains.';
  const proofLayout={
    word:{kind:'wordTimer',width:848,height:330},
    actionRow:{width:732,height:56,gap:32,xWithinWord:58},
    skip:{kind:'skipAction',width:340,height:56,xWithinWord:58},
    correct:{kind:'correctAction',width:360,height:56,xWithinWord:430},
    typography:{wordWidthFraction:[.58,.62],textIsSeparate:true}
  };
  const api={...base,...builders,buildReferencePart,fidelityChecklist,proofLayout};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.D10Geometry=api;
})(typeof globalThis!=='undefined'?globalThis:this);
