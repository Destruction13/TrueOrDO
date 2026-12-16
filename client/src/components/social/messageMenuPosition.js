export function messageMenuPosition(anchor, size, viewport) {
  const gap = 8;
  const leftEdge = (viewport.left || 0) + gap;
  const topEdge = (viewport.top || 0) + gap;
  const rightEdge = (viewport.left || 0) + viewport.width - gap;
  const bottomEdge = (viewport.top || 0) + viewport.height - gap;
  const maxHeight = Math.max(0, bottomEdge - topEdge);
  const height = Math.min(size.height, maxHeight);
  let left = anchor.align === "end" ? anchor.x - size.width : anchor.x;
  if (left + size.width > rightEdge) left = anchor.x - size.width;
  let top = anchor.y;
  if (top + height > bottomEdge) top = (anchor.top ?? anchor.y) - height;
  return {
    left: Math.max(leftEdge, Math.min(left, rightEdge - size.width)),
    top: Math.max(topEdge, Math.min(top, bottomEdge - height)),
    maxHeight,
  };
}
