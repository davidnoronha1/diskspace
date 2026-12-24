import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";

/** A tile's place inside its parent, in 0..1 coordinates, so that a layout is computed once
 *  per folder and holds at any zoom level. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Squarified treemap layout of one folder's children, in the order given, which should be
 *  largest first.
 *
 *  `aspect` is the width/height of the box the tiles will be drawn into. The layout runs in an
 *  (aspect x 1) box and is normalised afterwards: laying out in a unit square and stretching
 *  that would turn every carefully squared tile into a sliver. */
export function squarify(weights: number[], aspect: number): Rect[] {
  if (weights.length === 0) return [];
  const root = hierarchy<{ weight: number; children?: { weight: number }[] }>({
    weight: 0,
    children: weights.map((weight) => ({ weight })),
  }).sum((d) => d.weight);
  const { children } = treemap<typeof root.data>().tile(treemapSquarify.ratio(1)).size([aspect, 1])(root);
  return children!.map(({ x0, y0, x1, y1 }) => ({ x: x0 / aspect, y: y0, w: (x1 - x0) / aspect, h: y1 - y0 }));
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
