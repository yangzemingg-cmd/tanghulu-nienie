// 一摊能揉的泥：高度场。果子捏烂后把体积倒进来，几颗的泥自然连成一片
import * as THREE from 'three';
import { jam } from './candy.js';

const { clamp, smoothstep: smooth } = THREE.MathUtils, G = 72, ROW = G + 1, N = ROW * ROW, SIDE = [-1, 1, -ROW, ROW], SLANT = [-ROW - 1, -ROW + 1, ROW - 1, ROW + 1], AROUND = [...SIDE, ...SLANT];
export class Mash {
  // half：半边长；stiff：能堆多陡
  constructor(half, seed, stiff) {
    const F = n => new Float32Array(N * n);
    Object.assign(this, { half, stiff, sink: F(1), D: 2 * half / G, t: F(1), t2: F(1), base: F(1), bump: F(1), pit: F(1), dent: F(1), wet: F(1), y: F(1), lvl: F(1).fill(-9), lvl2: F(1).fill(-9), awake: 0, volume: 0 });
    const g = new THREE.PlaneGeometry(2 * half, 2 * half, G, G).rotateX(-Math.PI / 2), p = g.attributes.position, rest = F(3);
    this.state = F(4); this.flow = F(3);
    for (let i = 0; i < N; i++) {
      const x = p.getX(i), z = p.getZ(i); rest.set([x + seed, seed * .7, z + seed * 1.3], i * 3);
      this.bump[i] = Math.sin(x * 5.1 + z * 2.2 + seed) * Math.sin(z * 4.6 - x * 1.7) + .55 * Math.sin(x * 11 - z * 6 + seed) * Math.sin(z * 12 + x * 5) + .3 * Math.sin(x * 23 + z * 9) * Math.sin(z * 21 - x * 13);
      this.state.set([1.9, 0, 1, 1], i * 4);
    }
    g.setAttribute('rest', new THREE.BufferAttribute(rest, 3)); g.setAttribute('flow', new THREE.BufferAttribute(this.flow, 3)); g.setAttribute('state', new THREE.BufferAttribute(this.state, 4));
    this.mesh = new THREE.Mesh(g, jam); this.mesh.receiveShadow = true;      // 自己不投影：单层曲面背光坡会打出网格状黑斑
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.userData.mash = this;
  }
  // floor(x,z)：碗底或桌面的高度；rim：高过它就算到了碗口，泥只留在里面
  lay(floor, rim) {
    const g = this.mesh.geometry, p = g.attributes.position, { base, sink, D } = this; this.full ??= g.index.array.slice();
    for (let i = 0; i < N; i++) { const x = p.getX(i), z = p.getZ(i); base[i] = floor(x, z); sink[i] = .12 + .05 * Math.hypot(floor(x + D, z) - floor(x - D, z), floor(x, z + D) - floor(x, z - D)) / (2 * D); }
    if (this.mesh.visible) this.awake = Math.max(this.awake, .1);      // 转屏换了位置，泥面跟着重算
    if (!rim) return; const out = this.out = new Uint8Array(N).fill(1), todo = [G / 2 * ROW + G / 2], keep = []; out[todo[0]] = 0;
    while (todo.length) { const i = todo.pop(); for (const j of [i - 1, i + 1, i - ROW, i + ROW]) if (out[j] && base[j] < rim && j % ROW && j % ROW < G && j > ROW && j < N - ROW) { out[j] = 0; todo.push(j); } }
    for (let k = 0; k < this.full.length; k += 3) { const [a, b, c] = this.full.subarray(k, k + 3); if (!(out[a] && out[b] && out[c])) keep.push(a, b, c); }
    g.setIndex(keep);
  }
  cell(x, z) { const a = clamp(Math.round((x + this.half) / this.D), 0, G), b = clamp(Math.round((z + this.half) / this.D), 0, G); return b * ROW + a; }
  thick(x, z) { return this.t[this.cell(x, z)]; }
  top(x, z) { const i = this.cell(x, z); return this.base[i] + this.t[i]; }
  each(x, z, r, fn) {
    const D = this.D, h = this.half, a0 = Math.max(1, Math.floor((x - r + h) / D)), a1 = Math.min(G - 1, Math.ceil((x + r + h) / D)), b0 = Math.max(1, Math.floor((z - r + h) / D)), b1 = Math.min(G - 1, Math.ceil((z + r + h) / D));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const dx = a * D - h - x, dz = b * D - h - z; fn(b * ROW + a, dx, dz, dx * dx + dz * dz); }
  }
  add(x, z, volume, r) { const k = 2 * volume / (Math.PI * r * r), low = this.base[this.cell(x, z)] + r * .8; this.each(x, z, r * 1.3, (i, dx, dz, d2) => { const a = Math.atan2(dz, dx), q = r * (1 + .11 * Math.sin(a * 3 + x * 9) + .08 * Math.sin(a * 5 - z * 7) + .05 * Math.sin(a * 8 + x * 4)), w = 1 - d2 / (q * q); if (w > 0 && this.base[i] < low && !this.out?.[i]) this.t[i] += k * w; }); this.volume += volume; this.awake = 3; this.mesh.visible = true; }
  pour(x, z, r, k) {                            // 爆出来的浆渐渐渗到泥面上，几滩深浅不一
    this.each(x, z, r * 1.5, (i, u, v, d2) => { const w = Math.exp(-d2 / (r * r) * 1.4) * (1.15 + .8 * this.bump[i]); this.wet[i] = clamp(this.wet[i] + Math.max(0, w) * k, 0, 1); });
  }
  // 指头按下去：中间压薄，挤出来的堆到四周；拖动时把泥和碎渣一起带走
  knead(x, z, dt, dx, dz) {
    const R = .30, drag = Math.hypot(dx, dz); let out = 0, ring = 0;
    this.each(x, z, R * 2.6, (i, u, v, d2) => {
      const q = d2 / (R * R), g = Math.exp(-q), e = Math.sqrt(q) - 1.55, w = Math.exp(-e * e * 5) * smooth(this.t[i], .01, .08); ring += w;
      const cut = Math.max(0, this.t[i] - .09) * g * Math.min(.3, dt * 1.6); this.t[i] -= cut; out += cut;
      const mark = Math.min(.17, this.t[i] * .6) * (g - .34 * Math.exp(-e * e * 6)), near = Math.exp(-q * .3); this.dent[i] += (mark - this.dent[i]) * near * Math.min(1, dt * 14);      // 指印单独记，塌平了也看得见
      const k = Math.exp(-q * .5); this.wet[i] *= 1 - Math.min(.5, k * (dt * .5 + drag * .5)); this.state[i * 4 + 1] = Math.min(.92, this.state[i * 4 + 1] + k * (dt * .22 + drag * .5)); this.state[i * 4] = Math.min(3, this.state[i * 4] + k * (dt * .5 + drag * .8));
      for (const [a, d] of [[0, dx], [2, dz]]) this.flow[i * 3 + a] = clamp(this.flow[i * 3 + a] + d * k * .32, -.26, .26);
    });
    if (ring > .1) this.each(x, z, R * 2.6, (i, u, v, d2) => { const e = Math.sqrt(d2) / R - 1.55; this.t[i] += out * Math.exp(-e * e * 5) * smooth(this.t[i], .01, .08) / ring; });
    this.awake = 3;
  }
  update(dt) {
    if (this.awake <= 0) return; this.awake -= dt;
    const { t, t2, base, bump, pit, y, state, D } = this, P = this.mesh.geometry.attributes.position, Q = this.mesh.geometry.attributes.normal, stiff = D * this.stiff;
    for (let s = 0; s < 4; s++) {               // 太陡就往低处塌，塌到站得住为止
      t2.set(t);
      for (let b = 1; b < G; b++) for (let a = 1, i = b * ROW + 1; a < G; a++, i++) {
        if (t[i] < .002) continue; const h = base[i] + t[i];
        for (let q = 0; q < 4; q++) { const j = i + SIDE[q], d = h - base[j] - t[j] - stiff; if (d > 0 && !this.out?.[j]) { const m = Math.min(t[i] * .11, d * .10); t2[i] -= m; t2[j] += m; } }
        for (let q = 0; q < 4; q++) { const j = i + SLANT[q], d = h - base[j] - t[j] - stiff * 1.414; if (d > 0 && !this.out?.[j]) { const m = Math.min(t[i] * .08, d * .07); t2[i] -= m; t2[j] += m; } }
      }
      t.set(t2);
    }
    for (let i = 0; i < N; i++) y[i] = base[i] - this.sink[i] * (1 - smooth(t[i] + (this.out ? 0 : .05 * (bump[i] - .2)), .0, .09)) + t[i] - this.dent[i] * smooth(t[i], .02, .2) + .028 * bump[i] * smooth(t[i], .02, .3);
    for (let k = 0; k < 4; k++) {               // 泥面平着往碗壁里伸几格，边缘才不会出锯齿
      const from = k ? this.lvl : null; const to = this.lvl2;
      for (let b = 1; b < G; b++) for (let a = 1, i = b * ROW + 1; a < G; a++, i++) {
        if (!k) { to[i] = t[i] > .05 ? base[i] + t[i] : -9; continue; }
        let m = from[i]; if (m < -8) for (let q = 0; q < 8; q++) if (from[i + AROUND[q]] > m) m = from[i + AROUND[q]];
        to[i] = m;
      }
      [this.lvl, this.lvl2] = [this.lvl2, this.lvl];
    }
    for (let i = 0; i < N; i++) if (this.lvl[i] > -8 && (this.out ? t[i] < .09 : t[i] <= .05 && base[i] > this.lvl[i])) y[i] = this.out ? Math.max(y[i], this.lvl[i]) : this.lvl[i];
    for (let b = 3, w = 3 * ROW; b <= G - 3; b++) for (let a = 3; a <= G - 3; a++) { const i = b * ROW + a, lo = (y[i - 3] + y[i + 3] + y[i - w] + y[i + w]) / 4 - y[i]; pit[i] += (Math.max(smooth(lo, .004, .11), smooth(this.dent[i], .03, .13)) - pit[i]) * Math.min(1, dt * 8); state[i * 4 + 3] = 1 - .5 * pit[i]; state[i * 4 + 2] = 1 + this.wet[i]; }       // 比四周低的地方积浆
    for (let b = 0, i = 0; b <= G; b++) for (let a = 0; a <= G; a++, i++) {
      const l = y[a ? i - 1 : i], r = y[a < G ? i + 1 : i], u = y[b ? i - ROW : i], d = y[b < G ? i + ROW : i], nx = clamp((l - r) / (2 * D), -3, 3), nz = clamp((u - d) / (2 * D), -3, 3), q = 1 / Math.hypot(nx, 1, nz);
      P.setY(i, y[i]); Q.setXYZ(i, nx * q, q, nz * q);
    }
    P.needsUpdate = Q.needsUpdate = this.mesh.geometry.attributes.state.needsUpdate = this.mesh.geometry.attributes.flow.needsUpdate = true;
  }
  clear() { this.t.fill(0); this.pit.fill(0); this.dent.fill(0); this.wet.fill(0); this.flow.fill(0); this.volume = 0; for (let i = 0; i < N; i++) { this.state[i * 4] = 1.9; this.state[i * 4 + 1] = 0; this.state[i * 4 + 2] = 1; } this.mesh.visible = false; this.awake = 0; }
}
