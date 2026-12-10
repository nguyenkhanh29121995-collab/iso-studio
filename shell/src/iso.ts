/** Isometric geometry for the shell's drawings (2:1 dimetric, the projection Iso Draw uses for its blocks). */
export interface P { x: number; y: number }

export interface IsoGrid { cell: number; ox: number; oy: number }
/** Grid cell (gx, gy) at height z, in screen pixels. A cell is `cell` wide and cell/2 tall on screen. */
export const proj = (g: IsoGrid, gx: number, gy: number, z = 0): P => ({
  x: g.ox + (gx - gy) * (g.cell / 2),
  y: g.oy + (gx + gy) * (g.cell / 4) - z,
});
export const pts = (list: P[]) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/** The three visible faces of a box on the grid: top, left (front-left) and right (front-right). */
export function box(g: IsoGrid, gx: number, gy: number, size: number, height: number) {
  const a = proj(g, gx, gy, height), b = proj(g, gx + size, gy, height), c = proj(g, gx + size, gy + size, height), d = proj(g, gx, gy + size, height);
  const b0 = proj(g, gx + size, gy, 0), c0 = proj(g, gx + size, gy + size, 0), d0 = proj(g, gx, gy + size, 0);
  return {
    top: [a, b, c, d],
    right: [b, c, c0, b0],
    left: [d, c, c0, d0],
    centerTop: { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 },
    base: c0,
  };
}

/** SVG matrix that lays a 24×24 icon flat on the top face spanned by left → top → right → bottom corners. */
export function topFaceMatrix(left: P, top: P, bottom: P, inset = 0.18) {
  const ux = (top.x - left.x) / 24, uy = (top.y - left.y) / 24;
  const vx = (bottom.x - left.x) / 24, vy = (bottom.y - left.y) / 24;
  const k = 1 - inset * 2, o = 24 * inset;
  // scale the icon about the face centre so it sits inside the rhombus
  const e = left.x + (ux + vx) * o, f = left.y + (uy + vy) * o;
  return `matrix(${(ux * k).toFixed(4)} ${(uy * k).toFixed(4)} ${(vx * k).toFixed(4)} ${(vy * k).toFixed(4)} ${e.toFixed(2)} ${f.toFixed(2)})`;
}
