export interface ScrollCarouselMetrics {
  scrollLeft: number;
  clientWidth: number;
  scrollWidth: number;
  itemOffsets: readonly number[];
  edgeTolerancePx?: number;
}

/**
 * Resolves the active carousel slide index from horizontal scroll metrics
 * and each card's offset relative to the scroll track.
 */
export function resolveScrollCarouselIndex({
  scrollLeft,
  clientWidth,
  scrollWidth,
  itemOffsets,
  edgeTolerancePx = 12,
}: ScrollCarouselMetrics): number {
  const count = itemOffsets.length;
  if (count <= 1) return 0;

  if (scrollLeft <= edgeTolerancePx) {
    return 0;
  }

  if (scrollWidth > 0 && scrollLeft + clientWidth >= scrollWidth - edgeTolerancePx) {
    return count - 1;
  }

  let closestIndex = 0;
  let smallestDistance = Number.POSITIVE_INFINITY;

  for (let i = 0; i < count; i += 1) {
    const distance = Math.abs(itemOffsets[i] - scrollLeft);
    if (distance < smallestDistance) {
      smallestDistance = distance;
      closestIndex = i;
    }
  }

  return closestIndex;
}
