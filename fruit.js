// 桌上和碗里的糖山楂：捏下去糖壳裂开，浓浆从裂口渗出来往下淌；继续揉就塌成泥，和旁边的混到一起
import * as THREE from 'three';
import { jam } from './candy.js';
import * as sound from './sound.js';
import * as haptic from './haptic.js';
import { makeDrops } from './drops.js';
import { drink } from './tea.js';
import { vertexNormals } from './normals.js';
import { bag, overBag } from './bag.js';

const V = THREE.Vector3, { clamp, lerp, smoothstep: smooth } = THREE.MathUtils;
let seed = 7; export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };       // 固定随机，每次打开摆得一样
const rand = (a, b) => a + Math.random() * (b - a);
const COLS = 55, ROWS = 41, N = COLS * ROWS, FINE = (COLS - 1) / 72, SHARE = 4015 / N;       // FINE、SHARE：浆流、渗浆按格子大小换算，换网格不改快慢
export const fruits = [];

const husk = new THREE.MeshStandardMaterial({ color: '#4a2518', roughness: .95, side: THREE.DoubleSide }), pit = new THREE.MeshStandardMaterial({ color: '#1c0b07', roughness: 1 });
function crown(r, flat) {                       // 果蒂：五片干枯的萼片围着一个小坑
  const g = new THREE.Group(), hole = new THREE.Mesh(new THREE.CircleGeometry(r * .17, 14), pit); hole.rotation.x = -Math.PI / 2; hole.position.y = .006; g.add(hole);
  for (let i = 0; i < 5; i++) {
    const L = r * rnd(.17, .25), W = r * rnd(.065, .095), lift = rnd(.25, .7), p = [], a = i * 1.2566 + rnd(-.2, .2);
    const at = (t, w) => { const d = .13 + L * t / r; return [Math.cos(a) * d * r - Math.sin(a) * w, r * flat * (Math.sqrt(1 - d * d) * (1 - .17 * Math.exp(-15 * d * d)) - .83) + r * .035 + L * lift * t * t * .7, Math.sin(a) * d * r + Math.cos(a) * w]; };
    for (let k = 0; k < 5; k++) { const t0 = k / 5, t1 = (k + 1) / 5, w0 = W * Math.pow(1 - t0, .7), w1 = W * Math.pow(1 - t1, .7), A = at(t0, -w0), B = at(t0, w0), C = at(t1, -w1), D = at(t1, w1); p.push(...A, ...B, ...C, ...B, ...D, ...C); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.computeVertexNormals();
    const m = new THREE.Mesh(q, husk); m.userData.tip = new V(...at(1, 0)); g.add(m);
  }
  return g;
}
function normals(g) {                           // 球面网格的接缝和两极要合并，不然会看到一道线
  const n = g.attributes.normal, a = n.array; vertexNormals(g.attributes.position.array, a, g.index.array);
  for (let r = 0; r < ROWS; r++) { const i = r * COLS * 3, j = i + (COLS - 1) * 3; for (let k = 0; k < 3; k++) a[i + k] = a[j + k] = (a[i + k] + a[j + k]) / 2; }
  for (const r of [0, ROWS - 1]) for (let k = 0; k < 3; k++) { let s = 0; for (let c = 0; c < COLS; c++) s += a[(r * COLS + c) * 3 + k]; for (let c = 0; c < COLS; c++) a[(r * COLS + c) * 3 + k] = s / COLS; }
  n.needsUpdate = true;
}

// 浆：像化开的糖稀，薄处透亮、厚处深红褐；光穿过去，在背光那侧聚成一片亮
const syrup = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .32, specularIntensity: .4, clearcoat: 1, clearcoatRoughness: .02, transparent: true });
syrup.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float thick; attribute vec3 under; varying float vT; varying vec3 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = thick; vU = normalMatrix * under;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT; varying vec3 vU;').replace('#include <color_fragment>', `#include <color_fragment>
if (vT < .005) discard;
float deep = smoothstep(.005, .10, vT); diffuseColor.rgb = mix(vec3(.36, .062, .004), vec3(.15, .013, .002), deep); diffuseColor.a = mix(.22, .90, smoothstep(0., .7, deep));`)
    .replace('#include <opaque_fragment>', `vec2 toSun = normalize(directionalLights[0].direction.xy); float glow = smoothstep(.02, .60, -dot(normal.xy - vU.xy, toSun)) * smoothstep(.0, .35, deep);
outgoingLight += vec3(.86, .20, .010) * (glow * .60 + .05); diffuseColor.a = max(diffuseColor.a, clamp(max(outgoingLight.r, outgoingLight.b) - .45, 0., .9));
#include <opaque_fragment>`);
};

const flatSyrup = syrup.clone(); flatSyrup.onBeforeCompile = syrup.onBeforeCompile; flatSyrup.clearcoat = .25; flatSyrup.specularIntensity = .2;      // 摊平的一滩，反光太强会像塑料片

export function haw(r, up) {
  const g = new THREE.SphereGeometry(1, COLS - 1, ROWS - 1), p = g.attributes.position, rest = new Float32Array(N * 3), state = new Float32Array(N * 4), v = new V();
  const k = [rnd(0, 6), rnd(0, 6), rnd(0, 6), rnd(.02, .045), rnd(.84, .97), rnd(.95, 1.06)], off = [rnd(0, 30), rnd(0, 30), rnd(0, 30)];
  for (let i = 0; i < N; i++) {
    v.fromBufferAttribute(p, i); const a = Math.atan2(v.z, v.x), rim = 1 - v.y * v.y, d2 = v.x * v.x + v.z * v.z;
    let s = 1 + k[3] * Math.cos(5 * a + k[0]) * rim + .035 * Math.sin(v.x * 2.3 + k[1]) * Math.sin(v.z * 2.7 + k[2]) + .012 * Math.sin(v.x * 7 + k[2]) * Math.sin(v.y * 6 + k[0]) * Math.sin(v.z * 8 + k[1]);
    s -= (v.y > 0 ? .17 * Math.exp(-d2 * 15) : .10 * Math.exp(-d2 * 22));
    v.set(v.x * s * k[5], v.y * s * k[4], v.z * s).multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z);
    rest.set([v.x + off[0], v.y + off[1], v.z + off[2]], i * 3); state[i * 4 + 2] = 1 - .8 * Math.exp(-d2 * 30); state[i * 4 + 3] = 1;
  }
  g.setAttribute('rest', new THREE.BufferAttribute(rest, 3)); g.setAttribute('flow', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('state', new THREE.BufferAttribute(state, 4)); normals(g);
  const m = new THREE.Mesh(g, jam); m.castShadow = m.receiveShadow = true; m.quaternion.setFromUnitVectors(new V(0, 1, 0), up.normalize());
  const c = crown(r, k[4]); c.position.y = r * k[4] * .83; m.add(c);

  const gg = new THREE.BufferGeometry(); gg.setIndex(g.index);
  gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); gg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); gg.setAttribute('under', g.attributes.normal); gg.setAttribute('thick', new THREE.BufferAttribute(new Float32Array(N), 1));
  const goo = new THREE.Mesh(gg, syrup); goo.visible = false; goo.castShadow = goo.receiveShadow = true; goo.frustumCulled = false; m.add(goo);

  // 每个点往四邻流动的坡度，按摆好的朝向算
  const e = new THREE.Matrix4().makeRotationFromQuaternion(m.quaternion).elements, O = p.array.slice(), Y = Float32Array.from({ length: N }, (_, i) => e[1] * O[i * 3] + e[5] * O[i * 3 + 1] + e[9] * O[i * 3 + 2]);
  const to = new Int32Array(N * 4), slope = new Float32Array(N * 4), lump = (i, f) => .5 + .5 * Math.sin(O[i * 3] / r * f + k[0]) * Math.sin(O[i * 3 + 1] / r * f * .85 + k[1]) * Math.sin(O[i * 3 + 2] / r * f * 1.1 + k[2]);
  const runny = Float32Array.from({ length: N }, (_, i) => { const a = Math.atan2(e[2] * O[i * 3] + e[6] * O[i * 3 + 1] + e[10] * O[i * 3 + 2], e[0] * O[i * 3] + e[4] * O[i * 3 + 1] + e[8] * O[i * 3 + 2]); return .2 + 2.4 * Math.pow(.5 + .5 * Math.sin(a * 7 + 2 * Math.sin(a * 3 + k[1]) + 4 * lump(i, 2.6)), 2) * (.35 + .9 * lump(i, 6)); });      // 一道一道往下淌
  const seep = Float32Array.from({ length: N }, (_, i) => Math.pow(lump(i, 8), 5) * 9);                    // 只从几处裂口往外渗
  for (let R = 0; R < ROWS; R++) for (let C = 0; C < COLS - 1; C++) {
    const i = R * COLS + C, near = [R * COLS + (C + 1) % (COLS - 1), R * COLS + (C + COLS - 2) % (COLS - 1), R ? i - COLS : i, R < ROWS - 1 ? i + COLS : i];
    near.forEach((j, q) => { to[i * 4 + q] = j; const l = Math.hypot(O[i * 3] - O[j * 3], O[i * 3 + 1] - O[j * 3 + 1], O[i * 3 + 2] - O[j * 3 + 2]); slope[i * 4 + q] = l > 1e-4 ? (Y[i] - Y[j]) / l * Math.min(1, .05 / l) : 0; });
  }
  Object.assign(m.userData, { r, O, Y, to, slope, runny, seep, goo, rot: e, wob: Float32Array.from({ length: N }, (_, i) => lump(i, 5) - .5), grit: Float32Array.from({ length: N }, (_, i) => lump(i, 10.5) - .5), crown: c, push: new Float32Array(N * 3), T: new Float32Array(N), next: new Float32Array(N), juice: 1, moving: 0, gush: 0, hot: new V(), hits: 0, blast: null, awake: 0, drained: 0, work: 0, soft: 0, puddle: null, mash: null, home: null });
  fruits.push(m); return m;
}
export function shadeBetween(list, floor) {     // 果子之间、果子和碗底之间互相遮光
  const v = new V(), nrm = new V(), d = new V();
  for (const m of list) {
    m.updateMatrix(); const g = m.geometry, P = g.attributes.position, nn = g.attributes.normal, S = g.attributes.state;
    for (let i = 0; i < N; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m.matrix); nrm.fromBufferAttribute(nn, i).applyQuaternion(m.quaternion); let o = 1;
      for (const q of list) if (q !== m) { d.copy(q.position).sub(v); const l = d.length(); o *= 1 - Math.min(.92, Math.max(0, nrm.dot(d) / l + .25) * (q.userData.r / l) ** 2 * .85); }
      o *= lerp(1, smooth(v.y, floor - .1, floor + 1.2), Math.max(0, .55 - nrm.y * .6));
      S.setW(i, o); S.setZ(i, Math.min(S.getZ(i), .12 + .88 * o));
    }
  }
}
export function puddle(m) {                     // 桌上那颗：流下来的浆在桌面摊开
  const n = POOL, idx = [], T = [.070]; for (const [, h] of RINGS) for (let i = 0; i < n; i++) T.push(.034 + h * .036);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + j, 1 + i); for (let k = 0; k < 3; k++) { const a = 1 + k * n; idx.push(a + i, a + j, a + n + i, a + j, a + n + j, a + n + i); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(T.length * 3), 3)); g.setAttribute('thick', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(idx);
  const q = new THREE.Mesh(g, flatSyrup); q.visible = false; q.frustumCulled = false; q.receiveShadow = true; m.userData.puddle = q; m.userData.edge = new Float32Array(n); return q;
}
const POOL = 72, RINGS = [[.55, .92], [.82, .62], [.95, .3], [1, 0]];
function spread(m, dt) {                        // 流到桌上的浆：先慢慢洇开，有的方向快、有的方向慢
  const u = m.userData, { puddle: q, edge, pile: { floor } } = u, P = q.geometry.attributes.position.array, full = Math.min(1.12, .66 * Math.sqrt(u.drained)); let grow = 0, k = 3;
  for (let i = 0; i < POOL; i++) { const a = i / POOL * 6.2832, lobe = .5 + .28 * Math.sin(a * 2 + 1) + .22 * Math.sin(a * 3 + 2.6), goal = full * (.88 + .16 * lobe + .045 * Math.sin(a * 5 + 2) + .025 * Math.sin(a * 9 + 1)), step = Math.max(0, goal - edge[i]) * (1 - Math.exp(-dt * (.22 + .34 * lobe))); edge[i] += step; grow = Math.max(grow, step / dt); }
  const { x: cx, z: cz } = m.position, high = .022 + .022 * Math.min(1, full); P[0] = cx; P[1] = floor(cx, cz) + high; P[2] = cz;
  for (const [ring, h] of RINGS) for (let i = 0; i < POOL; i++) { const a = i / POOL * 6.2832, x = cx + Math.cos(a) * edge[i] * ring, z = cz + Math.sin(a) * edge[i] * ring; P[k++] = x; P[k++] = floor(x, z) + .004 + h * high; P[k++] = z; }
  q.visible = edge[0] > .05; q.geometry.attributes.position.needsUpdate = true; q.geometry.computeVertexNormals(); return grow;
}

const drops = makeDrops(syrup, 260, (p, d) => d.v.y < 0 && (drink(p) || d.age > .15 && fruits.some(m => m.visible && m.getWorldPosition(tmp).distanceTo(p) < m.userData.r)),
  p => { bag.parent.worldToLocal(tmp.copy(p)); return overBag(tmp.x, tmp.z); });
export const splash = drops.mesh;

/* ---------- 一窝果子：共用一摊泥，底下的烂了上面的会落下来 ---------- */
const piles = [];
export function pile(list, mash, floor, dark) { // floor(x,z)：碗里或桌面的真实高度
  const p = { list, mash, floor, dark, awake: 0 }; piles.push(p); for (const m of list) m.userData.pile = p; settle(p, 500); contacts(p);
  for (const m of list) { m.userData.home = m.position.clone(); deform(m, 0); } return p;
}
const d = new V(), RING = []; for (const y of [-1, -.8, -.45, -.1]) for (let k = 0; k < (y > -1 ? 14 : 1); k++) RING.push([Math.cos(k * .4488) * Math.sqrt(1 - y * y), y, Math.sin(k * .4488) * Math.sqrt(1 - y * y)]);
function settle(p, steps) {
  const live = p.list.filter(m => m.visible), size = m => m.userData.r * (1 - .6 * m.userData.soft), { floor } = p;
  for (let s = 0; s < steps; s++) for (const m of live) {
    const o = m.position, R = size(m) * .95; o.y -= .012;
    for (const q of live) if (q !== m) { d.copy(o).sub(q.position); const l = d.length() || 1, gap = (size(m) + size(q)) * .97 - l; if (gap > 0) { d.multiplyScalar(gap / l * .5); o.add(d); q.position.sub(d); } }
    let deep = 0, gx = 0, gz = 0;                // 整圈探一遍碗底和碗壁，陷得最深的那点把它顶出来
    for (const [a, b, c] of RING) { const x = o.x + a * R, z = o.z + c * R, h = floor(x, z), w = h - o.y - b * R; if (w <= 0) continue; const u = (floor(x + .03, z) - floor(x - .03, z)) / .06, v = (floor(x, z + .03) - floor(x, z - .03)) / .06, k = w / (1 + u * u + v * v); if (k > deep) { deep = k; gx = u; gz = v; } }
    if (deep) { o.x -= gx * deep; o.y += deep; o.z -= gz * deep; }
    const t = p.mash.thick(o.x, o.z), low = p.mash.top(o.x, o.z) + m.userData.r * (.6 - .3 * m.userData.soft); if (t > .02 && o.y < low) o.y = low;
  }
}
// 挨着的两颗在中间压出同一个平面，谁也不穿过谁；两颗都碎了就互相揉进去，不再分界
const reach = ({ r, soft }, y) => { const up = y > 0 ? 1 - 1.48 * soft : 1; return r * (Math.hypot((1 + .38 * soft) * Math.sqrt(1 - y * y), Math.max(0, up) * y) + Math.min(0, up) * Math.abs(y)); };
function contacts(p) {
  const live = p.list.filter(m => m.visible);
  for (const m of live) {
    const u = m.userData, e = u.rot, was = u.touch ?? [], list = []; let change = u.at ? u.at.distanceTo(m.position) : 1;
    for (const q of live) if (q !== m) {
      d.copy(q.position).sub(m.position); const l = d.length() || 1; d.divideScalar(l); const a = reach(u, d.y), b = reach(q.userData, -d.y); if (l > (a + b) * 1.25) continue;
      const c = { x: e[0] * d.x + e[1] * d.y + e[2] * d.z, y: e[4] * d.x + e[5] * d.y + e[6] * d.z, z: e[8] * d.x + e[9] * d.y + e[10] * d.z, t: a + (l - a - b) / 2 + .34 * u.r * smooth(Math.min(u.soft, q.userData.soft), .3, .6), q }, old = was.find(w => w.q === q); list.push(c);
      change = Math.max(change, old ? Math.abs(old.t - c.t) + Math.abs(old.x - c.x) + Math.abs(old.y - c.y) + Math.abs(old.z - c.z) : 1);
    }
    if (list.length !== was.length) change = 1;
    if (u.stale || change > .004) { u.touch = list; u.at = m.position.clone(); u.stale = true; }
  }
}
function confine(m, A, skin) {                  // 把表面收在邻居的分界面和碗壁、桌面以内
  const { rot: e, pile: { floor }, touch } = m.userData, o = m.position;
  for (let j = 0; j < A.length; j += 3) {
    let x = A[j], y = A[j + 1], z = A[j + 2];
    for (let k = 0; k < 2; k++) for (const c of touch) { const over = x * c.x + y * c.y + z * c.z - c.t + skin; if (over > 0) { x -= c.x * over; y -= c.y * over; z -= c.z * over; } }
    let X = e[0] * x + e[4] * y + e[8] * z + o.x, Y = e[1] * x + e[5] * y + e[9] * z + o.y, Z = e[2] * x + e[6] * y + e[10] * z + o.z, hit = false;
    for (let k = 0; k < 3; k++) { const h = floor(X, Z) + skin; if (Y >= h) break; const u = (floor(X + .02, Z) - floor(X - .02, Z)) / .04, v = (floor(X, Z + .02) - floor(X, Z - .02)) / .04, w = (h - Y) / (1 + u * u + v * v); X -= u * w; Y += w; Z -= v * w; hit = true; }
    if (hit) { X -= o.x; Y -= o.y; Z -= o.z; x = e[0] * X + e[1] * Y + e[2] * Z; y = e[4] * X + e[5] * Y + e[6] * Z; z = e[8] * X + e[9] * Y + e[10] * Z; }
    A[j] = x; A[j + 1] = y; A[j + 2] = z;
  }
}
function sepals(m) {                            // 萼片会扎进旁边果子或碗壁的就收起来
  const u = m.userData, c = u.crown.position, small = 1 - smooth(u.soft, .08, .34); u.crown.visible = small > .02; u.crown.scale.setScalar(Math.max(.01, small));
  for (const s of u.crown.children) { const t = s.userData.tip; if (!t) continue; const x = t.x + c.x, y = t.y + c.y, z = t.z + c.z; d.set(x, y, z).applyQuaternion(m.quaternion).add(m.position); s.visible = d.y > u.pile.floor(d.x, d.z) + .01 && !u.touch.some(q => x * q.x + y * q.y + z * q.z > q.t - .01); }
}

/* ---------- 捏 ---------- */
const presses = new Map(), tmp = new V(); let spare = 0;
export const pick = ray => ray.intersectObjects([...fruits.filter(m => m.visible), ...piles.map(p => p.mash.mesh).filter(m => m.visible)], false).find(h => !h.object.userData.mash || h.object.userData.mash.thick(...flat(h)) > .03);
const flat = h => { const c = h.object.worldToLocal(tmp.copy(h.point)); return [c.x, c.z]; };
function aim(f, hit) { f.m = hit.object; f.mash = f.m.userData.mash; f.c = f.m.worldToLocal(hit.point.clone()); f.dir = f.c.clone().normalize().negate(); f.at = hit.point.clone(); }
export function press(id, hit, pan) { const f = { pan, held: true, depth: 0, time: 0, next: .3, drag: 0, shift: new V(), wait: .45, rubbed: 0, smear: new V() }; aim(f, hit); presses.set(id, f); if (!f.mash) strike(f); }
export function move(id, ray) {                 // 手指滑到旁边那颗或那摊泥上，就接着揉那边
  const f = presses.get(id); if (!f?.held) return false; const hit = pick(ray); if (!hit) return true;
  const step = hit.point.distanceTo(f.at);
  if (hit.object === f.m) { f.drag += step; f.shift.add(f.m.worldToLocal(hit.point.clone())).sub(f.m.worldToLocal(f.at.clone())); const c = f.c; aim(f, hit); if (!f.mash) f.c.copy(c.lerp(f.c, .6)); }
  else { if (!f.mash) presses.set(`old${spare++}`, { ...f, held: false }); f.depth = 0; f.time = Math.min(f.time, .1); f.drag += Math.min(.2, step); f.shift.set(0, 0, 0); aim(f, hit); if (!f.mash) strike(f); }
  return true;
}
// 每按一下都算数：一下裂开冒浆，两下碎一大片，三下整颗碎、浆全爆出来
function strike(f) {
  const u = f.m.userData; u.awake = 7; u.hot.copy(f.c); f.rubbed = 0; f.wait = .45;
  if (u.hits === 3) {                           // 已经碎了：再按只是把碎壳往果肉里压，一下比一下烂
    u.work += .06; u.gush += .08; sound.press(.8, f.pan); haptic.knead(.8); if (u.soft < .8) sound.crackle(2, .7 * (1 - u.soft), f.pan);
    if (u.juice > .1) drops.spray(f.at, 4 + (Math.random() * 5 | 0), 2, 2.4, .055, d.copy(f.dir).negate().applyQuaternion(f.m.quaternion)); return;
  }
  const n = ++u.hits; u.blast = { c: f.c.clone(), n, left: 1 };
  u.gush += [0, .5, .35, .5][n]; if (n === 3) u.juice = Math.max(u.juice, .5);
  sound.snap([0, .7, .9, 1][n], f.pan); haptic.crack([0, .5, .75, 1][n]); sound.press([0, .7, .9, 1][n], f.pan); if (n > 1) sound.crackle(n * 2, .8, f.pan);
  drops.spray(f.at, [0, 14, 24, 48][n] + (Math.random() * 6 | 0), 2.5 + n * .5, 3.2 + n * .4, .07 + n * .016, d.copy(f.dir).negate().applyQuaternion(f.m.quaternion), .08 + n * .09);
}
function shatter(m, dt) {
  const u = m.userData, b = u.blast; if (!b) return; const go = Math.min(b.left, dt * (b.left > [0, .72, .93, .95][b.n] ? 8 : .8)), S = m.geometry.attributes.state.array, { O, r, wob } = u, R = r * [0, .9, 1.45, 9][b.n], most = [0, 1.1, 1.4, 1.62][b.n], add = go * [0, 1.35, 1.7, 2.4][b.n];
  for (let i = 0; i < N; i++) { const x = O[i * 3] - b.c.x, y = O[i * 3 + 1] - b.c.y, z = O[i * 3 + 2] - b.c.z, q = (x * x + y * y + z * z) / (R * R), D = S[i * 4]; if (q < 4) S[i * 4] = Math.max(D, Math.min(most, D + add * Math.exp(-q * q) * (.75 + .5 * (wob[i] + .5)))); }
  b.left -= go; if (b.left <= 0) u.blast = null;
}
function rub(f, dt, drag) {                     // 碎壳、果肉和浆一起揉：揉多少，烂多少
  const u = f.m.userData, { mash } = u.pile; u.work += drag * .07 + dt * .03; if (u.soft < .5) return;
  f.m.parent.worldToLocal(tmp.copy(f.at)); d.copy(f.smear).applyQuaternion(f.m.quaternion); mash.knead(tmp.x, tmp.z, dt * .7, d.x, d.z);
}
export const holding = id => !!presses.get(id)?.held;
export function release(id) { const f = presses.get(id); if (f) f.held = false; }

// 返回这一帧浆和泥搅动的强弱（交给揉捏声），以及画面还在不在动
export function update(dt) {
  let wet = 0, pan = 0, live = presses.size > 0;
  for (const [id, f] of presses) {
    f.time += dt; const drag = f.drag; f.drag = 0;
    if (f.mash) {
      if (f.held) { f.mash.knead(f.c.x, f.c.z, dt, f.shift.x, f.shift.z); f.stir = lerp(f.stir ?? .5, Math.min(1, .3 + drag / dt * .5), 1 - Math.exp(-dt * 12)); wet = Math.max(wet, f.stir); pan = f.pan; haptic.knead(f.stir); wake(f.mash);
        for (const m of fruits) { const u = m.userData, l = Math.hypot(m.position.x - f.c.x, m.position.z - f.c.z) / u.r; if (m.visible && u.hits === 3 && u.pile.mash === f.mash && l < 1.7) { u.work += (drag * .07 + dt * .03) * (1 - smooth(l, .8, 1.7)); u.awake = 7; } }      // 揉到泥里还没化开的碎块
      } else presses.delete(id);
      f.shift.set(0, 0, 0); continue;
    }
    const u = f.m.userData, old = f.depth, r = u.r; u.awake = 7; f.smear.copy(f.shift); f.shift.set(0, 0, 0);
    f.depth += ((f.held ? (.40 + .18 * u.soft) * r : 0) - f.depth) * (1 - Math.exp(-dt * (f.held ? 13 : 9)));
    const down = Math.max(0, f.depth - old) / r; let power = f.held ? down * 4.4 + drag * .9 : 0;
    if (f.held && f.time > f.next) { power += rand(.05, .15); f.next = f.time + rand(.07, .16); }
    const S = f.m.geometry.attributes.state.array, O = u.O; let fresh = 0, total = 0; const most = [0, 1.1, 1.4, 1.4 + .6 * u.soft][u.hits];
    if (power) for (let i = 0; i < N; i++) {
      const x = O[i * 3] - f.c.x, y = O[i * 3 + 1] - f.c.y, z = O[i * 3 + 2] - f.c.z, n2 = (x * x + y * y + z * z) / (r * r * (.62 + .5 * smooth(f.time, .3, 1.6))), add = power * Math.exp(-n2 * n2) * (.75 + .5 * (u.wob[i] + .5)); if (add < .002) continue;
      total += add; fresh += add * clamp(1 - (S[i * 4] - .9) / 1.7, 0, 1); S[i * 4] = Math.max(S[i * 4], Math.min(most, S[i * 4] + Math.min(add, dt * 2)));
    }
    const v = total ? fresh / total * (1 - u.soft) : 0;
    if (v > .1 && Math.random() < .45) { sound.crackle(1 + (Math.random() * 2 | 0), v, f.pan); haptic.crumble(1, v); }
    if (f.held) {
      u.hot.copy(f.c); u.gush += dt * .15; f.rubbed += drag; if (u.hits === 3) rub(f, dt, drag); else if ((f.wait -= dt) < 0 || f.rubbed > .9) strike(f);      // 按住不放、来回揉，也一样越来越碎
      wet = Math.max(wet, Math.min(1, .25 + .5 * u.soft + drag / dt * .3)); pan = f.pan; if (u.soft > .2) haptic.knead(.4 + .5 * u.soft);
    }
    if (!f.held && f.depth < .004) presses.delete(id);
  }
  for (const m of fruits) if (m.visible && m.userData.awake > 0) { live = true; m.userData.awake -= dt * (m.userData.moving < .02 && m.userData.gush < .01 && !m.userData.blast ? 4 : 1); melt(m, dt); if (m.visible) { shatter(m, dt); ooze(m, dt); m.userData.stale = true; } wet = Math.max(wet, m.userData.moving * .3); }
  for (const p of piles) {
    if (p.dark) p.dark.opacity = Math.max(0, 1 - p.mash.volume * 1.2); if (p.awake > 0) { p.awake -= dt; settle(p, 2); }
    if (p.awake > 0 || p.list.some(m => m.userData.stale)) { contacts(p); for (const m of p.list) if (m.visible && m.userData.stale) deform(m, dt); } if (p.awake > 0 || p.mash.awake > 0) live = true; p.mash.update(dt);
  }
  live = drops.update(dt) || live;
  return [Math.min(1, wet), pan, live];
}
const wake = mash => { for (const p of piles) if (p.mash === mash) p.awake = 2.5; };
function ooze(m, dt) {                          // 浆从裂口慢慢往外冒，越到后面越缓
  const u = m.userData, give = Math.min(u.juice, u.gush, dt * (.09 + .24 * u.gush)); if (give < 1e-5) return; u.gush -= give; u.juice -= give * .6;
  const S = m.geometry.attributes.state.array, { O, T, seep, r, hot: c } = u;
  for (let i = 0; i < N; i++) { if (S[i * 4] < .25 || seep[i] < .05) continue; const x = O[i * 3] - c.x, y = O[i * 3 + 1] - c.y, z = O[i * 3 + 2] - c.z; T[i] += give * .22 * seep[i] * smooth(S[i * 4], .25, .9) * Math.exp(-(x * x + y * y + z * z) / (r * r * .7)); }
}
const PULP = 2.3, STAGE = [0, .05, .18, .40], given = s => smooth(s, .12, 1);
function melt(m, dt) {                          // 捏碎只塌到四成；剩下的要靠揉，揉一点化一点，体积和浆同步倒进泥里
  const u = m.userData, goal = u.hits < 3 ? STAGE[u.hits] : lerp(STAGE[3], 1, Math.min(1, u.work)), left = goal - u.soft; if (left < 1e-4) return;
  const was = u.soft, { mash } = u.pile, { x, z } = m.position; u.soft += Math.min(left, Math.max(dt * .06, left * (1 - Math.exp(-dt * (u.work ? 5 : 1.1))))); wake(mash);
  mash.add(x, z, (given(u.soft) - given(was)) * PULP * u.r ** 3, u.r * (1.15 + .3 * u.soft)); mash.pour(x, z, u.r * 1.1, (smooth(u.soft, .45, 1) - smooth(was, .45, 1)) * 1.3);
  if (u.soft > .995) m.visible = false;         // 这时已经整个沉在泥面下，看不出切换
}
function deform(m, dt) {
  const u = m.userData, { O, push, T, next, to, slope, runny, r, rot: e, wob, grit, soft } = u, g = m.geometry, P = g.attributes.position.array, S = g.attributes.state.array, W = g.attributes.flow.array, chunk = r * .34 * smooth(soft, .15, .5) * (1 - smooth(soft, .75, 1)), list = [...presses.values()].filter(f => f.m === m), fast = 1 - Math.exp(-dt * 26), slow = 1 - Math.exp(-dt * (.12 + (list.length ? 2.5 * smooth(soft, .4, .8) : 0))), flat = smooth(soft, .15, .45);
  for (const f of list) (f.way ??= new V()).copy(f.dir).lerp(d.set(-e[1], -e[5], -e[9]), flat).normalize();      // 碎了以后是往桌面方向压，不再从侧面掏坑
  if (soft > 0) u.shade ??= S.slice();
  for (let i = 0, j = 0; i < N; i++, j += 3) {
    let tx = 0, ty = 0, tz = 0;
    for (const f of list) {
      const x = O[j] - f.c.x, y = O[j + 1] - f.c.y, z = O[j + 2] - f.c.z, d2 = (x * x + y * y + z * z) / (r * r * .42), a = f.depth * Math.exp(-d2), b = f.depth * .16 * Math.exp(-((Math.sqrt(d2) - 1.6) ** 2) * 2.5) / r;      // 指头压下去，旁边鼓起来
      tx += f.way.x * a + O[j] * b; ty += f.way.y * a + O[j + 1] * b; tz += f.way.z * a + O[j + 2] * b;
      if (u.hits === 3 && f.held) {             // 手指拖到哪，碎壳和果肉就被带到哪
        const w = Math.exp(-d2 * .4), l = f.smear.length(); if (l * w > 1e-4) {
          push[j] += f.smear.x * w * .14; push[j + 1] += f.smear.y * w * .14; push[j + 2] += f.smear.z * w * .14; const n = Math.hypot(push[j], push[j + 1], push[j + 2]) / (r * .24); if (n > 1) { push[j] /= n; push[j + 1] /= n; push[j + 2] /= n; }
          W[j] = clamp(W[j] + f.smear.x * w * .4, -.35, .35); W[j + 1] = clamp(W[j + 1] + f.smear.y * w * .4, -.35, .35); W[j + 2] = clamp(W[j + 2] + f.smear.z * w * .4, -.35, .35); S[i * 4 + 1] = Math.min(.92, S[i * 4 + 1] + l * w * .35); S[i * 4] = Math.max(S[i * 4], Math.min(1.4 + .6 * soft, S[i * 4] + l * w * .5));
        }
      }
    }
    const k = tx * tx + ty * ty + tz * tz > push[j] ** 2 + push[j + 1] ** 2 + push[j + 2] ** 2 ? fast : slow;       // 捏瘪了就弹不回来
    push[j] += (tx - push[j]) * k; push[j + 1] += (ty - push[j + 1]) * k; push[j + 2] += (tz - push[j + 2]) * k;
    let x = O[j] + push[j], y = O[j + 1] + push[j + 1], z = O[j + 2] + push[j + 2];
    if (soft > 0) {                             // 顺着重力方向塌扁、往四周摊
      const w = 1 + .22 * wob[i] * soft, wide = (1 + .38 * soft) * w, X = (e[0] * x + e[4] * y + e[8] * z) * wide, Z = (e[2] * x + e[6] * y + e[10] * z) * wide, h = e[1] * x + e[5] * y + e[9] * z + .9 * r;
      const H = -.9 * r + h * (1 - .78 * soft) * w + chunk * (wob[i] + .45 * grit[i]) * Math.min(1, h / r) - .25 * r * smooth(soft, .4, .9) * Math.min(1.6, (X * X + Z * Z) / (r * r));      // 边缘先沉进泥里
      x = e[0] * X + e[1] * H + e[2] * Z; y = e[4] * X + e[5] * H + e[6] * Z; z = e[8] * X + e[9] * H + e[10] * Z; S[i * 4 + 1] = Math.max(S[i * 4 + 1], soft * .3); S[i * 4 + 2] = lerp(u.shade[i * 4 + 2], 1, soft); S[i * 4 + 3] = lerp(u.shade[i * 4 + 3], 1, soft);
    }
    P[j] = x; P[j + 1] = y; P[j + 2] = z;
  }
  if (soft > .4) for (let i = 0; i < N; i++) {  // 揉软了的地方慢慢匀开，不留尖棱和破口
    const k = soft * .3 * FINE * FINE, a = to[i * 4] * 3, b = to[i * 4 + 1] * 3, c = to[i * 4 + 2] * 3, d = to[i * 4 + 3] * 3; for (let q = 0; q < 3; q++) push[i * 3 + q] += ((push[a + q] + push[b + q] + push[c + q] + push[d + q]) / 4 - push[i * 3 + q]) * k;
  }
  u.stale = false; confine(m, P, .008);
  g.attributes.position.needsUpdate = g.attributes.state.needsUpdate = g.attributes.flow.needsUpdate = true; normals(g);
  u.crown.position.set(P[0], P[1], P[2]); sepals(m);

  let sum = 0, moved = 0; next.set(T);
  for (let i = 0; i < N; i++) {                 // 稠浆顺坡往下爬：越厚流得越快，薄的挂在糖衣上
    if (soft > .1) { const d = T[i] * Math.min(.5, dt * (.12 + 1.4 * smooth(soft, .4, .8))); T[i] -= d; next[i] -= d; u.drained += d * .5 * SHARE; }      // 碎开以后，浆渗进果肉和裂缝里
    const h = T[i]; if (h < .0015 || i % COLS === COLS - 1) continue; sum += h * SHARE;
    const speed = Math.min(.22, 30 * FINE * Math.pow(Math.max(0, h - .009), .7) * runny[i] * dt);
    for (let q = 0; q < 4; q++) { const j = to[i * 4 + q]; if (j === i) continue; const s = slope[i * 4 + q], out = h * Math.min(.24, speed * Math.max(0, s) + Math.max(0, h - T[j]) * dt * (h > .010 ? 7 * FINE * FINE : 0)); next[i] -= out; next[j] += out; if (s > 0) moved += out * SHARE / FINE; }
    if (u.Y[i] < -.72 * r) { const d = next[i] * Math.min(1, dt * 2.5); next[i] -= d; u.drained += d * SHARE; }
  }
  for (const R of [0, ROWS - 1]) { let s = 0; for (let c = 0; c < COLS - 1; c++) s += next[R * COLS + c]; next.fill(s / (COLS - 1), R * COLS, R * COLS + COLS); }
  for (let R = 0; R < ROWS; R++) next[R * COLS + COLS - 1] = next[R * COLS];
  T.set(next); u.moving = sum ? Math.min(1, moved / sum * 9) : 0; if (u.puddle && u.drained > .002 && spread(m, dt) > .01) u.awake = Math.max(u.awake, 1);
  const thin = 1 - smooth(soft, .45, .95); u.goo.visible = sum * thin > .01; if (!u.goo.visible) return;
  const G = u.goo.geometry, Q = G.attributes.position.array, H = G.attributes.thick.array, n = g.attributes.normal.array;
  for (let i = 0, j = 0; i < N; i++, j += 3) { const t = H[i] = T[i] * thin, d = t > .005 ? .006 + .26 * Math.pow(t - .005, .6) : 0; Q[j] = P[j] + n[j] * d; Q[j + 1] = P[j + 1] + n[j + 1] * d; Q[j + 2] = P[j + 2] + n[j + 2] * d; }
  confine(m, Q, .003); G.attributes.position.needsUpdate = G.attributes.thick.needsUpdate = true; normals(G);
}
export function resetFruits() {
  presses.clear(); drops.clear();
  for (const p of piles) { p.mash.clear(); p.awake = .05; }
  for (const m of fruits) {
    const u = m.userData, S = m.geometry.attributes.state; if (!u.pile?.list.some(q => q.userData.hits)) continue;
    for (let i = 0; i < N; i++) { S.array[i * 4] = S.array[i * 4 + 1] = 0; if (u.shade) { S.array[i * 4 + 2] = u.shade[i * 4 + 2]; S.array[i * 4 + 3] = u.shade[i * 4 + 3]; } }
    m.geometry.attributes.flow.array.fill(0); S.needsUpdate = m.geometry.attributes.flow.needsUpdate = true; u.push.fill(0); u.T.fill(0); u.juice = 1; u.gush = u.drained = u.work = u.soft = u.hits = 0; u.blast = null; u.stale = true; u.goo.visible = false; m.visible = true; m.position.copy(u.home); if (u.puddle) { u.puddle.visible = false; u.edge.fill(0); }
  }
}
