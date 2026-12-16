
const mounts = new WeakMap();
let serial = 0;

function spectrum(root) {
  const ns = 'http://www.w3.org/2000/svg';
  const element = (name, attrs) => {
    const node = document.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  };
  const svg = element('svg', { class: 'alias-fx-defs', 'aria-hidden': 'true', focusable: 'false' });
  const defs = element('defs', {});
  const id = 'alias-metal-spectrum-' + ++serial;
  const filter = element('filter', { id, x: '0', y: '0', width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' });
  // Reflection response of the actual texture. Matte black and the dark-red
  // enamel remain dark. The shoulder of a facet splits violet/blue/ice/pearl.
  const luminance = '.2126 .7152 .0722 0 0';
  filter.append(element('feColorMatrix', { type: 'matrix', values: [luminance, luminance, luminance, '0 0 0 1 0'].join(' ') }));
  const transmission = element('feComponentTransfer', {});
  const bands = {
    R: '0 .028 .12 .14 .26 .37 .47 .62 .80 .95 1',
    G: '0 .009 .17 .41 .60 .75 .85 .93 .98 1 1',
    B: '0 .085 .46 .77 .90 .96 1 1 1 1 1'
  };
  for (const [channel, values] of Object.entries(bands)) {
    transmission.append(element('feFunc' + channel, { type: 'table', tableValues: values }));
  }
  filter.append(transmission);
  defs.append(filter);
  svg.append(defs);
  root.append(svg);
  return { svg, id };
}

export function mountAliasRoundEffects(root) {
  if (!root) return () => {};
  if (mounts.has(root)) return mounts.get(root);
  const panel = root.querySelector('.wordpanel');
  const crest = root.querySelector('.crest');
  const guess = root.querySelector('#guess');
  const skip = root.querySelector('#skip');
  if (!panel || !guess || !skip || !Element.prototype.animate) return () => {};

  const { svg, id } = spectrum(root);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const preferenceRoot = root.closest('.alias-page') || root;
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const surfaces = [];
  const textEffects = new Set();
  let hoverOwner = null;
  let pointerX = 0;
  let pointerY = 0;
  let pointerFrame = 0;
  let idleTimer = 0;
  let lastAction = 0;
  let hasEntered = false;
  let inView = true;
  const enabled = () => !reduced.matches && preferenceRoot.dataset.aliasEffects !== 'static' && !document.hidden && inView;

  function makeSurface(owner, kind) {
    if (!owner) return null;
    const layer = document.createElement('i');
    layer.className = 'alias-fx-layer';
    layer.dataset.surface = kind;
    layer.setAttribute('aria-hidden', 'true');
    const make = (cls, parent) => {
      const part = document.createElement('i');
      part.className = cls;
      parent.append(part);
      return part;
    };
    const pass = make('alias-fx-pass', layer);
    const counter = make('alias-fx-counter', pass);
    const ink = make('alias-fx-ink', counter);
    ink.style.filter = 'url(#' + id + ')';
    if (kind === 'skip') ink.style.filter += ' hue-rotate(24deg)';
    if (kind === 'crest') owner.after(layer);
    else owner.prepend(layer);
    const surface = { owner, kind, layer, pass, counter, ink, animations: [], sweeping: false, rect: null };
    surfaces.push(surface);
    return surface;
  }
  const frame = makeSurface(panel, 'frame');
  const blade = makeSurface(crest, 'crest');
  const positive = makeSurface(guess, 'guess');
  const negative = makeSurface(skip, 'skip');

  // Native background-size:contain, mirroring, and nine-slice fill are copied
  // together, so there is no second approximation of the artwork's UV map.
  function measure(surface) {
    const { owner, kind, ink, layer } = surface;
    const style = getComputedStyle(owner);
    const pseudo = getComputedStyle(owner, '::before');
    const rect = owner.getBoundingClientRect();
    surface.rect = rect;
    if (kind === 'crest') {
      if (!owner.offsetParent || !owner.currentSrc) return;
      const bounds = owner.offsetParent.getBoundingClientRect();
      Object.assign(layer.style, {
        inset: 'auto', left: (rect.left - bounds.left) + 'px', top: (rect.top - bounds.top) + 'px',
        width: rect.width + 'px', height: rect.height + 'px', zIndex: style.zIndex
      });
      ink.style.backgroundImage = 'url("' + owner.currentSrc + '")';
      ink.style.backgroundSize = '100% 100%';
      return;
    }
    const nineSlice = kind === 'frame' && pseudo.display !== 'none' && pseudo.borderImageSource !== 'none' && style.backgroundImage === 'none';
    if (nineSlice) {
      ink.style.backgroundImage = 'none';
      ink.style.borderStyle = 'solid';
      ink.style.borderColor = 'transparent';
      ink.style.borderWidth = [pseudo.borderTopWidth, pseudo.borderRightWidth, pseudo.borderBottomWidth, pseudo.borderLeftWidth].join(' ');
      ink.style.borderImage = pseudo.borderImage;
      return;
    }
    ink.style.border = '0';
    ink.style.borderImage = 'none';
    const paint = kind === 'frame' ? style : pseudo;
    ink.style.backgroundImage = paint.backgroundImage;
    ink.style.backgroundSize = paint.backgroundSize;
    ink.style.backgroundPosition = paint.backgroundPosition;
    ink.style.transform = paint === pseudo ? pseudo.transform : 'none';
  }
  const measureAll = () => surfaces.forEach(measure);
  const observer = new ResizeObserver(measureAll);
  surfaces.forEach(s => observer.observe(s.owner));
  if (crest) crest.addEventListener('load', measureAll, options);
  measureAll();

  function clear(surface) {
    surface.sweeping = false;
    for (const animation of surface.animations) animation.cancel();
    surface.animations = [];
    surface.layer.style.opacity = '0';
  }
  const move = x => 'translateX(' + x + '%)';

  function sweep(surface, strength, duration, reverse = false, delay = 0) {
    if (!surface || !enabled()) return;
    clear(surface);
    surface.sweeping = true;
    const ends = reverse ? [70, -70] : [-70, 70];
    const timing = { duration, delay, easing: 'cubic-bezier(.33,.06,.47,1)', fill: 'both' };
    surface.animations.push(surface.pass.animate(ends.map(x => ({ transform: move(x) })), timing));
    surface.animations.push(surface.counter.animate(ends.map(x => ({ transform: move(-x) })), timing));
    const visibility = surface.layer.animate([
      { opacity: 0 }, { opacity: strength, offset: .19 }, { opacity: strength, offset: .70 }, { opacity: 0 }
    ], { duration, delay, fill: 'both' });
    surface.animations.push(visibility);
    visibility.onfinish = () => {
      clear(surface);
      if (hoverOwner) schedulePointer();
    };
  }

  function paintPointer() {
    pointerFrame = 0;
    if (!enabled()) return;
    for (const surface of surfaces) {
      if (surface.sweeping) continue;
      const isHovered = hoverOwner === surface.owner || (hoverOwner === panel && surface === blade);
      if (!isHovered) {
        surface.layer.style.opacity = '0';
        continue;
      }
      const { rect } = surface;
      if (!rect || rect.width <= 0 || rect.height <= 0) continue;
      const x = (pointerX - rect.left) / rect.width;
      const y = Math.min(1, Math.max(0, (pointerY - rect.top) / rect.height));
      const offset = Math.min(65, Math.max(-65, (x - .5) * 87 + (y - .5) * 12));
      surface.pass.style.transform = move(offset);
      surface.counter.style.transform = move(-offset);
      surface.layer.style.opacity = surface === frame ? '.75' : '.88';
    }
  }
  function schedulePointer() {
    if (!pointerFrame) pointerFrame = requestAnimationFrame(paintPointer);
  }
  function handleMove(event) {
    if (!fine.matches || !enabled() || event.pointerType === 'touch') return;
    const owner = event.target.closest('.wordpanel, #guess, #skip');
    if (!owner && !hoverOwner) return;
    if (owner !== hoverOwner && owner) {
      // Offset can change without a resize when the document is scrolled.
      for (const surface of surfaces) surface.rect = surface.owner.getBoundingClientRect();
    }
    hoverOwner = owner;
    pointerX = event.clientX;
    pointerY = event.clientY;
    schedulePointer();
  }
  root.addEventListener('pointermove', handleMove, options);
  root.addEventListener('pointerleave', () => { hoverOwner = null; schedulePointer(); }, options);
  window.addEventListener('scroll', () => { hoverOwner = null; schedulePointer(); }, { ...options, passive: true });
  root.addEventListener('click', event => {
    const button = event.target.closest('#guess, #skip');
    if (!button || button.disabled || !enabled()) return;
    const guessed = button === guess;
    lastAction = performance.now();
    sweep(guessed ? positive : negative, 1, 505, !guessed);
    sweep(blade, .85, 650, !guessed, 65);
    sweep(frame, .88, 800, !guessed, 85);
    const word = root.querySelector('#word');
    if (word) {
      for (const a of textEffects) a.cancel();
      textEffects.clear();
      const a = word.animate([{ opacity: .83 }, { opacity: 1 }], { duration: 145, easing: 'ease-out' });
      textEffects.add(a);
      a.onfinish = () => textEffects.delete(a);
    }
  }, options);

  function idle() {
    clearTimeout(idleTimer);
    if (!enabled()) return;
    idleTimer = setTimeout(() => {
      hasEntered = true;
      if (enabled() && !hoverOwner && !document.querySelector('dialog[open]') && !guess.disabled && (lastAction === 0 || performance.now() - lastAction > 4500)) {
        sweep(blade, .60, 1000);
        sweep(frame, .45, 1460, false, 85);
      }
      idle();
    }, hasEntered ? 17800 : 1650);
  }
  function stateChange() {
    hoverOwner = null;
    cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    surfaces.forEach(clear);
    for (const a of textEffects) a.cancel();
    textEffects.clear();
    idle();
  }
  const visibility = new IntersectionObserver(entries => {
    const next = entries[0].isIntersecting;
    if (next !== inView) { inView = next; stateChange(); }
  });
  visibility.observe(root);
  const preferences = new MutationObserver(stateChange);
  preferences.observe(preferenceRoot, { attributes: true, attributeFilter: ['data-alias-effects'] });
  reduced.addEventListener('change', stateChange, options);
  document.addEventListener('visibilitychange', stateChange, options);
  idle();
  function cleanup() {
    controller.abort();
    observer.disconnect();
    visibility.disconnect();
    preferences.disconnect();
    clearTimeout(idleTimer);
    cancelAnimationFrame(pointerFrame);
    for (const a of textEffects) a.cancel();
    surfaces.forEach(surface => { clear(surface); surface.layer.remove(); });
    svg.remove();
    mounts.delete(root);
  }
  mounts.set(root, cleanup);
  return cleanup;
}
