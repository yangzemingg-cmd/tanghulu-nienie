// 防穿模：碗、杯、碟、桌布、袋子的真实表面高度，果子、浆、泥和水滴都照它挡住
import * as THREE from 'three';

const solids = [];                              // 每项是 (x, z) => 该处表面的高度
export const solid = fn => solids.push(fn);
export const groundAt = (x, z) => { let y = 0; for (const f of solids) y = Math.max(y, f(x, z)); return y; };
export const inGroup = (g, fn) => (x, z) => { const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y), a = x - g.position.x, b = z - g.position.z; return fn(a * c - b * s, a * s + b * c); };

export class Relief {                           // 把模型从上往下拍成一张高度图
  constructor(half, n) { this.half = half; this.n = n; this.D = 2 * half / n; this.h = new Float32Array((n + 1) ** 2); }
  add(group) {
    group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), M = new THREE.Matrix4(), v = [0, 1, 2].map(() => new THREE.Vector3()), { half, n, D, h } = this;
    group.traverse(m => {
      if (!m.isMesh || !m.userData.solid) return; M.multiplyMatrices(inv, m.matrixWorld); const p = m.geometry.attributes.position, idx = m.geometry.index;
      for (let k = 0; k < (idx ? idx.count : p.count); k += 3) {
        v.forEach((q, i) => q.fromBufferAttribute(p, idx ? idx.getX(k + i) : k + i).applyMatrix4(M)); const [a, b, c] = v, det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(det) < 1e-9) continue;
        const lo = (i, j, l) => Math.max(0, Math.ceil((Math.min(i, j, l) + half) / D)), hi = (i, j, l) => Math.min(n, Math.floor((Math.max(i, j, l) + half) / D));
        for (let r = lo(a.z, b.z, c.z); r <= hi(a.z, b.z, c.z); r++) for (let q = lo(a.x, b.x, c.x); q <= hi(a.x, b.x, c.x); q++) {
          const x = q * D - half - c.x, z = r * D - half - c.z, s = ((b.z - c.z) * x + (c.x - b.x) * z) / det, t = ((c.z - a.z) * x + (a.x - c.x) * z) / det;
          if (s > -1e-6 && t > -1e-6 && s + t < 1.000001) { const i = r * (n + 1) + q; h[i] = Math.max(h[i], s * a.y + t * b.y + (1 - s - t) * c.y); }
        }
      }
    });
    return this;
  }
  at(x, z) {
    const { half, n, D, h } = this, u = (x + half) / D, v = (z + half) / D; if (!(u >= 0 && v >= 0 && u < n && v < n)) return 0;
    const a = u | 0, b = v | 0, i = b * (n + 1) + a, s = u - a, t = v - b; return (h[i] * (1 - s) + h[i + 1] * s) * (1 - t) + (h[i + n + 1] * (1 - s) + h[i + n + 2] * s) * t;
  }
}
