// 五颗山楂糖球挤成上三下二：由距离场生成网格，并预先算好「粘连」「捏成泥」两个目标形状
import * as THREE from 'three';

const { clamp, smoothstep: smooth } = THREE.MathUtils;
//             x     y    z     rx   ry   rz   相位
export const HAWS = [[-1.27, .00, -.56, .65, .62, .67, .4], [.01, .03, -.62, .67, .64, .68, 1.7], [1.28, .00, -.52, .66, .62, .66, 2.9], [-.64, .02, .60, .67, .64, .68, .9], [.67, .01, .63, .68, .63, .67, 2.2]];
export const LIFT = .64, FLOOR = .015 - LIFT;

const wave = (x, y, z) => Math.sin(x * 4.1 + z * 2.3) * Math.sin(y * 3.7 - z * 3.1 + 1) + .5 * Math.sin(z * 7.3 + x * 5.2) * Math.sin(x * 6.1 - y * 6.7);
function sdf(x, y, z, k) {
  let m = 9;
  for (const [cx, cy, cz, rx, ry, rz, p] of HAWS) {
    const u = (x - cx) / rx, v = (y - cy) / ry, w = (z - cz) / rz, len = Math.sqrt(u * u + v * v + w * w);
    if ((len / 1.016 - 1) * .65 - m > k) continue;             // 离得远的那几颗不影响这里
    const lobe = 1 + .016 * Math.cos(5 * Math.atan2(w, u) + p) * Math.min(1, u * u + w * w);
    const d = (len / lobe - 1) * .65, h = Math.max(k - Math.abs(m - d), 0) / k;
    m = Math.min(m, d) - h * h * k / 4;
  }
  return m - .013 * wave(x * 1.2, y * 1.2, z * 1.2);
}
function project(p, k, steps) {
  const e = .004;
  for (let s = 0; s < steps; s++) {
    const d = sdf(p[0], p[1], p[2], k);
    const gx = (sdf(p[0] + e, p[1], p[2], k) - d) / e, gy = (sdf(p[0], p[1] + e, p[2], k) - d) / e, gz = (sdf(p[0], p[1], p[2] + e, k) - d) / e;
    const q = d / Math.max(.2, gx * gx + gy * gy + gz * gz) * .9;
    p[0] -= gx * q; p[1] -= gy * q; p[2] -= gz * q;
  }
  return p;
}

export function build() {
  const H = .045, lo = [-2.06, -.78, -1.46], N = [93, 36, 67], K = .06;
  const at = (i, j, k) => (k * N[1] + j) * N[0] + i, val = new Float32Array(N[0] * N[1] * N[2]);
  for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) val[at(i, j, k)] = sdf(lo[0] + i * H, lo[1] + j * H, lo[2] + k * H, K);
  const cell = new Int32Array(val.length).fill(-1), pts = [], index = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
    let neg = 0; for (let c = 0; c < 8; c++) { v[c] = val[at(i + corner[c][0], j + corner[c][1], k + corner[c][2])]; if (v[c] < 0) neg++; }
    if (!neg || neg === 8) continue;
    let n = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of edges) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]), A = corner[a], B = corner[b]; x += A[0] + (B[0] - A[0]) * t; y += A[1] + (B[1] - A[1]) * t; z += A[2] + (B[2] - A[2]) * t; n++; }
    cell[at(i, j, k)] = pts.length; pts.push(project([lo[0] + (i + x / n) * H, lo[1] + (j + y / n) * H, lo[2] + (k + z / n) * H], K, 2));
  }
  const quad = (a, b, c, d, flip) => flip ? index.push(a, c, b, b, c, d) : index.push(a, b, c, b, d, c);
  for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) {
    const s = val[at(i, j, k)] < 0;
    if (s !== val[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j - 1, k)], cell[at(i, j, k)], !s);
    if (s !== val[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k - 1)], cell[at(i, j, k)], !s);
    if (s !== val[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i - 1, j, k)], cell[at(i, j, k)], !s);
  }
  const count = pts.length, F = n => new Float32Array(count * n), near = Array.from({ length: count }, () => new Set());
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) { const a = index[t + e], b = index[t + (e + 1) % 3]; near[a].add(b); near[b].add(a); }
  const start = new Uint32Array(count + 1), next = []; near.forEach((s, i) => { start[i] = next.length; next.push(...s); }); start[count] = next.length;
  const mesh = { count, index: new Uint32Array(index), start, next: new Uint32Array(next), rest: F(3), loaf: F(3), lump: F(3), fold: F(1), weight: F(1), crevice: F(1) };
  // 捏成泥的目标形状：先把每个点投到球面上，反复匀开消掉果缝处的折叠，再摊成一滩
  let dir = F(3), swap = F(3);
  pts.forEach(([x, y, z], i) => { const a = x / 1.9, b = y / .72, c = (z + .02) / 1.3, q = 1 / Math.hypot(a, b, c); dir.set([a * q, b * q, c * q], i * 3); });
  for (let r = 0; r < 57; r++) {
    for (let i = 0; i < count; i++) {
      let x = 0, y = 0, z = 0; for (let k = start[i]; k < start[i + 1]; k++) { const j = mesh.next[k] * 3; x += dir[j]; y += dir[j + 1]; z += dir[j + 2]; }
      const q = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); swap[i * 3] = x * q; swap[i * 3 + 1] = y * q; swap[i * 3 + 2] = z * q;
    }
    [dir, swap] = [swap, dir];
  }
  pts.forEach((p, i) => {
    const [x, y, z] = p, e = .01, d = sdf(x, y, z, K);
    let nx = sdf(x + e, y, z, K) - d, ny = sdf(x, y + e, z, K) - d, nz = sdf(x, y, z + e, K) - d; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    mesh.rest.set(p, i * 3);
    mesh.crevice[i] = smooth(sdf(x + nx * .2, y + ny * .2, z + nz * .2, K) / .2, .05, .75);
    const s = project([x, y, z], .8, 5); mesh.loaf.set([s[0] * 1.0, s[1] * .88 - .05, s[2] * .99], i * 3);
    // 捏成的泥：摊开、边缘不齐、表面一坨一坨
    const u = dir[i * 3], h = dir[i * 3 + 1], w = dir[i * 3 + 2], t = Math.atan2(w, u), r = Math.pow(Math.hypot(u, w), .8);
    const out = 1 + .07 * Math.sin(3 * t + .8) + .05 * Math.sin(5 * t + 2.1) + .035 * Math.sin(9 * t + .5) + .02 * Math.sin(17 * t);
    const px = Math.cos(t) * r * 1.70 * out, pz = Math.sin(t) * r * 1.12 * out - .04, up = Math.pow(Math.abs(h), .55);
    mesh.lump.set([px, -.24 + Math.sign(h) * up * .36 + (h > 0 ? up * (.10 * wave(px * 1.3, 0, pz * 1.3) + .05 * wave(px * 2.9 + 3, 1, pz * 2.9)) : 0), pz], i * 3);
    mesh.fold[i] = wave(x * 1.1 + 4, y * 1.1, z * 1.1 + 2);
    mesh.weight[i] = clamp((ny - .12) * 3, 0, 1);
  });
  return mesh;
}
