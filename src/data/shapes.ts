// Outline of a Rajasthani cusped arch (mehrab) as an SVG path. Feet at the bottom corners, crown at the top centre.
const r = (n: number) => Math.round(n * 1000) / 1000;

/**
 * w × h box, `spring` = share of the height taken by the arch itself, `cusps` = scallops per side,
 * `bulge` = how far each scallop swells outwards (share of the width).
 */
export function mehrab(w: number, h: number, { spring = 0.42, cusps = 4, bulge = 0.055, inset = 0.06 } = {}) {
  const top = h * spring, hw = w / 2, ix = w * inset;
  // half of a pointed arch, from the springing (left) to the crown
  const at = (t: number): [number, number] => {
    const x = -hw + ix + (hw - ix) * (1 - Math.cos((t * Math.PI) / 2)) ** 1.02;
    const y = top - (top - w * 0.035) * Math.sin((t * Math.PI) / 2) ** 0.9;
    return [x, y];
  };
  const pts = Array.from({ length: cusps + 1 }, (_, i) => at(i / cusps));
  const seg = (a: number[], b: number[], last: boolean) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), k = w * bulge * 1.9;
    // the last scallop sweeps up into the pointed crown
    const c = last ? [a[0] + dx * 0.55, a[1] + dy * 0.1 - k * 0.2] : [a[0] + dx / 2 + (dy / l) * k, a[1] + dy / 2 - (dx / l) * k];
    return [c, b] as const;
  };
  const L = pts.slice(0, -1).map((p, i) => seg(p, i === cusps - 1 ? [0, 0] : pts[i + 1], i === cusps - 1));
  let d = `M${r(0)} ${r(h)}L0 ${r(top)}L${r(pts[0][0] + hw)} ${r(top)}`;
  for (const [c, b] of L) d += `Q${r(c[0] + hw)} ${r(c[1])} ${r(b[0] + hw)} ${r(b[1])}`;
  const all = [pts[0], ...L.map(([, b]) => b)];
  for (let i = L.length - 1; i >= 0; i--) d += `Q${r(hw - L[i][0][0])} ${r(L[i][0][1])} ${r(hw - all[i][0])} ${r(all[i][1])}`;
  return d + `L${r(w)} ${r(top)}L${r(w)} ${r(h)}Z`;
}
