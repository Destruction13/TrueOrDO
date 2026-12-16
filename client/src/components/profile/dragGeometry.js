// Widget grips sit outside the card. Keep that gutter inside the drop area,
// and use the pointer's vertical position for cards with different heights.
export function verticalDropTarget(point, bounds, entries, gutter = 44) {
  if (!point || !bounds || point.x < bounds.left - gutter || point.x > bounds.right + gutter || point.y < bounds.top || point.y > bounds.bottom) return null;
  let nearest = null;
  let distance = Infinity;
  for (const { id, rect } of entries) {
    if (!rect) continue;
    const edgeDistance = Math.max(rect.top - point.y, point.y - rect.bottom, 0);
    if (edgeDistance < distance) {
      distance = edgeDistance;
      nearest = id;
    }
  }
  return nearest;
}

export function verticalDragTransform({ transform }) {
  return { ...transform, x: 0 };
}
