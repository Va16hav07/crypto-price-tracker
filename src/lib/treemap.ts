export interface Tile { x: number; y: number; w: number; h: number }

/** Squarified treemap: fills w by h with one tile per value, keeping tiles close to square. Values must be sorted, largest first. */
export function treemap(values: number[], w: number, h: number): Tile[] {
  const total = values.reduce((s, v) => s + v, 0);
  if (!(total > 0) || w <= 0 || h <= 0) return [];
  const areas = values.map((v) => (v / total) * w * h);
  const out: Tile[] = [];
  let x = 0;
  let y = 0;
  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
  const worst = (row: number[], side: number) =>
    Math.max((side ** 2 * row[0]!) / sum(row) ** 2, sum(row) ** 2 / (side ** 2 * row[row.length - 1]!));

  for (let i = 0; i < areas.length; ) {
    const side = Math.min(w, h);
    const row = [areas[i++]!];
    while (i < areas.length && worst([...row, areas[i]!], side) <= worst(row, side)) row.push(areas[i++]!);
    const depth = sum(row) / side;
    let along = 0;
    for (const area of row) {
      const length = area / depth;
      out.push(w >= h ? { x, y: y + along, w: depth, h: length } : { x: x + along, y, w: length, h: depth });
      along += length;
    }
    if (w >= h) { x += depth; w -= depth; } else { y += depth; h -= depth; }
  }
  return out;
}
