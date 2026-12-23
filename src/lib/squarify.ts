/** A tile's place inside its parent, in 0..1 coordinates, so that a layout is computed once
 *  per folder and holds at any zoom level. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Squarified treemap layout (Bruls, Huizing, van Wijk 2000) of one folder's children, in the
 *  order given, which should be largest first. The result may be shorter than `weights` when
 *  rounding leaves no room for the last ones.
 *
 *  `aspect` is the width/height of the box the tiles will be drawn into. The layout runs in an
 *  (aspect x 1) box and is normalised afterwards: laying out in a unit square and stretching
 *  that would turn every carefully squared tile into a sliver. */
export function squarify(weights: number[], aspect: number): Rect[] {
  const total = weights.reduce((a, b) => a + b, 0);
  const areas = weights.map((v) => (v * aspect) / total);
  const out: Rect[] = [];
  let x = 0;
  let y = 0;
  let w = aspect;
  let h = 1;

  let start = 0;
  while (start < areas.length && w > 0 && h > 0) {
    const side = Math.min(w, h);

    // Grow the row for as long as that doesn't worsen its worst aspect ratio. The areas
    // are descending, so the worst tile is always the row's first or last.
    let end = start + 1;
    let sum = areas[start];
    let worst = worstRatio(areas[start], areas[start], sum, side);
    while (end < areas.length) {
      const next = worstRatio(areas[start], areas[end], sum + areas[end], side);
      if (next > worst) break;
      worst = next;
      sum += areas[end++];
    }

    const thickness = sum / side;
    let offset = 0;
    for (const area of areas.slice(start, end)) {
      const length = area / thickness;
      out.push(
        w >= h
          ? { x: x / aspect, y: y + offset, w: thickness / aspect, h: length }
          : { x: (x + offset) / aspect, y, w: length / aspect, h: thickness },
      );
      offset += length;
    }
    if (w >= h) {
      x += thickness;
      w -= thickness;
    } else {
      y += thickness;
      h -= thickness;
    }
    start = end;
  }
  return out;
}

function worstRatio(largest: number, smallest: number, sum: number, side: number): number {
  const thickness = sum / side;
  return Math.max(largest / thickness ** 2, thickness ** 2 / smallest);
}

// Displayed area is proportional to size^GAMMA. A folder is often dominated by one entry
// (node_modules at 94%), which squashes every sibling into an unreadable sliver. Capping the
// biggest tile is the wrong fix: the freed area goes to whatever is left, so an 88.5 MB binary
// next to a 24 B stub gave the stub 40% of the canvas. A power keeps area strictly monotonic in
// size while shrinking big gaps: 94% vs 199 others becomes about 50% vs 50%. 1 would be exactly
// proportional; lower flattens more.
const GAMMA = 0.7;

export function compressAreas(sizes: number[]): { weight: number; shrunk: boolean }[] {
  const total = sizes.reduce((a, b) => a + b, 0);
  // Normalised before the power, so the unit of the sizes doesn't matter.
  const weights = sizes.map((v) => (v / total) ** GAMMA);
  const weightSum = weights.reduce((a, b) => a + b, 0);
  return weights.map((weight, i) => {
    const share = sizes[i] / total;
    // Drawn materially smaller than its true share, the only case a viewer is likely to misread.
    const shrunk = share > 0.05 && weight / weightSum < share * 0.75;
    return { weight, shrunk };
  });
}
