import * as THREE from 'three';
import { loaded } from './pack.js';
import * as sound from './sound.js';
import * as haptic from './haptic.js';
import { candy, candyUniforms } from './candy.js';
import { build, LIFT, FLOOR } from './haws.js';
import { bag, bake, inBag, overBag, keepIn, drape, filmAt, fleshAt } from './bag.js';
import { table, arrange, hooks } from './table.js';
import * as fruit from './fruit.js';
import * as tea from './tea.js';
import { inGroup, solid } from './ground.js';
import { vertexNormals } from './normals.js';

const V = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);
const { clamp, lerp, smoothstep: smooth } = THREE.MathUtils;
const $ = id => document.getElementById(id);

/* ---------- 场景与灯光 ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
let sharp = Math.min(devicePixelRatio, 2), ready = false; renderer.setPixelRatio(sharp);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#2a1a12');
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

hooks.arrived = t => renderer.initTexture(t);
const lit = new Promise(done => new THREE.TextureLoader().load('assets/studio.jpg', tex => {      // 实拍影棚环境光，窗户会映在糖衣上；亮度取对数存成小图（2^-9 到 2^6.5），在显卡里还原
  tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const pmrem = new THREE.PMREMGenerator(renderer), hdr = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, depthBuffer: false }), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { map: { value: tex } }, depthTest: false, toneMapped: false,
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D map; varying vec2 v; void main() { gl_FragColor = vec4(exp2(texture2D(map, v).rgb * 15.5 - 9.), 1.); }' }));
  sheet.frustumCulled = false; renderer.setRenderTarget(hdr); renderer.render(sheet, camera); renderer.setRenderTarget(null);
  hdr.texture.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(hdr.texture).texture;
  // 把窗户转到左上方，正好映在果子顶上
  scene.environmentRotation.setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(.57, .27, .78).normalize(), new V(-.42, .86, -.3).normalize()));
  scene.environmentIntensity = .6;
  tex.dispose(); pmrem.dispose(); hdr.dispose(); sheet.geometry.dispose(); sheet.material.dispose(); done();
}, undefined, e => { console.error('环境光加载失败', e); done(); }));
const sun = new THREE.DirectionalLight('#fff0dc', 2.5);
sun.position.set(-4.5, 7, -3.5); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 7;
Object.assign(sun.shadow.camera, { left: -7.5, right: 7.5, top: 7.5, bottom: -7.5, near: .5, far: 22 });
sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
scene.add(sun);

scene.add(table);

/* ---------- 袋子里的山楂 ---------- */
const { count: COUNT, index, start, next, rest, loaf, lump, fold, weight, crevice } = build();
const toy = new THREE.Group(); scene.add(toy); toy.add(bag); solid(inGroup(toy, (x, z) => overBag(x, z) ? filmAt(x, z) : 0));
const F = n => new Float32Array(n);
const base = F(COUNT * 3), push = F(COUNT * 3), flow = F(COUNT * 3), melt = F(COUNT), sag = F(COUNT), harm = F(COUNT), grit = F(COUNT);
const state = F(COUNT * 4);                    // 碎裂程度（慢慢追上 harm）、揉匀程度、果缝、凹坑遮蔽
for (let i = 0; i < COUNT; i++) { grit[i] = rand(.85, 1.15); state[i * 4 + 2] = crevice[i]; state[i * 4 + 3] = 1; }
const totalWeight = weight.reduce((a, b) => a + b, 0);
const geo = new THREE.BufferGeometry(), attr = (name, array, n) => { const at = new THREE.BufferAttribute(array, n); geo.setAttribute(name, at); return at; };
const pos = attr('position', F(COUNT * 3), 3), nor = attr('normal', F(COUNT * 3), 3), stateAttr = attr('state', state, 4), flowAttr = attr('flow', flow, 3);
attr('rest', rest, 3);
geo.setIndex(new THREE.BufferAttribute(index, 1)); geo.boundingSphere = new THREE.Sphere(new V(), 4);
const body = new THREE.Mesh(geo, candy);
body.position.y = LIFT; body.castShadow = body.receiveShadow = true; body.frustumCulled = false; toy.add(body);

/* 贴地的软阴影 */
const contact = (() => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  g.filter = 'blur(13px)'; g.fillStyle = 'rgba(12,10,22,.85)'; g.beginPath(); g.ellipse(64, 128, 34, 84, 0, 0, 7); g.fill();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.set(-Math.PI / 2, 0, Math.PI / 2); m.position.set(.06, .035, .05); toy.add(m); return m;
})();

const home = .28; let span = 1;
const grain = () => span / (innerHeight * sharp) + .0004;           // 一个像素盖住桌面上多长
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h); camera.aspect = w / h;
  const half = Math.tan(THREE.MathUtils.degToRad(14)), wide = lerp(2.83, 4.75, clamp((camera.aspect - .7) / .63, 0, 1)), dist = Math.max(wide / camera.aspect, 3.2) / half;      // 屏幕越宽，袋子四周留得越多
  toy.rotation.y = -.05; toy.position.z = home;
  camera.position.set(0, dist * .98, dist * .2); camera.lookAt(0, .2, 0); camera.updateProjectionMatrix();
  arrange(dist * half * camera.aspect, dist * half); span = 2 * dist * half; if (ready) bake(renderer, grain());
}
addEventListener('resize', resize); resize();

/* ---------- 糖渣 ---------- */
const CRUMBS = 220, crumbs = [], dummy = new THREE.Object3D();
const crumbMesh = (() => {
  const g = new THREE.CylinderGeometry(.05, .042, .014, 5, 1).toNonIndexed(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + .45 * Math.sin(a * 2 + 1) + .2 * Math.cos(a * 3); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals();
  const m = new THREE.InstancedMesh(g, new THREE.MeshPhysicalMaterial({ color: '#a80c0c', roughness: .12, clearcoat: 1 }), CRUMBS);
  m.castShadow = true; m.frustumCulled = false; m.count = 0; toy.add(m); return m;
})();
let nextCrumb = 0;
function spit(at, n) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.28), v = rand(.8, 2.6);
    crumbs[nextCrumb] = { p: at.clone(), v: new V(Math.cos(a) * v, rand(.2, .8), Math.sin(a) * v), r: new V(rand(0, 6), rand(0, 6), rand(0, 6)), s: rand(.4, 1.5), rest: false };
    nextCrumb = (nextCrumb + 1) % CRUMBS;
  }
  crumbMesh.count = crumbs.length;
}
function moveCrumbs(dt) {
  let moved = false;
  crumbs.forEach((c, i) => {
    if (c.rest) {                                // 粘住的碎渣跟着泥面起伏
      const y = fleshAt(c.p.x, c.p.z) + .006; if (Math.abs(y - c.p.y) < .003) return;
      c.p.y = y; moved = true; dummy.position.copy(c.p); dummy.rotation.set(c.r.x, c.r.y, c.r.z); dummy.scale.setScalar(c.s); dummy.updateMatrix(); crumbMesh.setMatrixAt(i, dummy.matrix); return;
    }
    moved = true;
    c.v.y -= 9 * dt; c.p.addScaledVector(c.v, dt); c.r.x += dt * 9; c.r.z += dt * 7;
    if (!inBag(c.p.x, c.p.z)) { c.p.x -= c.v.x * dt; c.p.z -= c.v.z * dt; c.v.x *= -.3; c.v.z *= -.3; }           // 碎渣都留在袋子里
    const top = filmAt(c.p.x, c.p.z) - .012, low = fleshAt(c.p.x, c.p.z) + .006; if (c.p.y > top) { c.p.y = Math.max(low, top); c.v.y = Math.min(c.v.y, 0); }
    if (c.p.y <= low) { c.p.y = low; c.r.set(rand(-.15, .15), c.r.y, rand(-.15, .15)); c.rest = true; }
    dummy.position.copy(c.p); dummy.rotation.set(c.r.x, c.r.y, c.r.z); dummy.scale.setScalar(c.s); dummy.updateMatrix(); crumbMesh.setMatrixAt(i, dummy.matrix);
  });
  if (moved) crumbMesh.instanceMatrix.needsUpdate = true; return moved;
}

/* ---------- 捏与揉 ---------- */
const R = .5, DEPTH = .58;
const dipping = new Map(), fingers = new Map();                     // 支持多指同时捏
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = new V();
const aim = (x, y) => { ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(ndc, camera); };
function touch(f) {
  aim(f.x, f.y);
  const hit = ray.intersectObject(body, false)[0];
  if (!hit) return false;
  const c = new V().fromArray(base, hit.face.a * 3);
  if (!f.c) {
    f.c = c;
    f.dir = new V(0, -1, 0).addScaledVector(tmp.fromArray(nor.array, hit.face.a * 3), -.4).normalize();
  } else {
    tmp.copy(c).sub(f.c).multiplyScalar(.55).clampLength(0, .3);
    f.move.add(tmp); f.c.add(tmp);
  }
  f.at = toy.worldToLocal(hit.point.clone()); f.pan = clamp(hit.point.x / 2.5, -.6, .6);
  return true;
}
const el = renderer.domElement;
// 手机浏览器要先完整点过一下，才放行声音和震动
let waiting = matchMedia('(pointer: coarse)').matches && !navigator.userActivation?.hasBeenActive;
const greet = () => !ready ? '糖葫芦装袋中…' : waiting ? '点一下开始' : '隔着袋子捏一捏';
addEventListener('pointerup', e => {
  sound.unlock(); if (!waiting) return; waiting = false; $('hint').textContent = greet();
  if (e.target === el) { down({ clientX: e.clientX, clientY: e.clientY, pointerId: 'first' }); setTimeout(lift, 160, { pointerId: 'first' }); }       // 第一下也算数，声音跟着一起响
});
el.addEventListener('pointerdown', e => { sound.unlock(); if (!waiting || e.pointerType !== 'touch') down(e); });
function down(e) {
  aim(e.clientX, e.clientY); const side = fruit.pick(ray), hit = ray.intersectObject(body, false)[0];
  if (side && (!hit || side.distance < hit.distance)) { fruit.press(e.pointerId, side, clamp(side.point.x / 2.5, -.6, .6)); return; }
  const wet = !hit && tea.hit(ray);
  if (wet) { dipping.set(e.pointerId, wet); tea.dip(wet, clamp(wet.x / 2.5, -.6, .6)); return; }
  if (won) { if (performance.now() - won > 700 && !fingers.size) reset(); return; }            // 成泥之后点一下，换一袋
  const f = { x: e.clientX, y: e.clientY, depth: 0, move: new V(), held: true, time: 0, next: .18, snap: true, stir: 0, wet: 0 };
  if (!touch(f)) return;
  if (e.isTrusted) el.setPointerCapture(e.pointerId);
  presses++; fingers.set(e.pointerId, f); if (!merging) $('hint').style.display = 'none';
}
el.addEventListener('pointermove', e => {
  if (fruit.holding(e.pointerId)) { aim(e.clientX, e.clientY); fruit.move(e.pointerId, ray); return; }
  const last = dipping.get(e.pointerId);
  if (last) { aim(e.clientX, e.clientY); const p = tea.hit(ray), d = p?.distanceTo(last); if (d > .04) { tea.stir(p, clamp(p.x / 2.5, -.6, .6), d); last.copy(p); } return; }
  const f = fingers.get(e.pointerId); if (f?.held && !f.up) { f.x = e.clientX; f.y = e.clientY; f.moved = true; } });
const lift = e => { fruit.release(e.pointerId); dipping.delete(e.pointerId); const f = fingers.get(e.pointerId); if (f) f.up = true; };
el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift);

let awake = 1, debt = 0, jolt = 0, merging = false, won = 0, presses = 0, wetness = [0, 0], pop = 1, gather = 0, kneaded = 0, crushedNow = 0, fresh = true;
function squeeze(dt) {
  for (const [id, f] of fingers) {
    if (f.moved && f.held) { f.moved = false; touch(f); }
    if (f.up && f.held && f.time > .07) { f.held = false; sound.press(f.wet * .7, f.pan); }       // 点得再快也捏得到
    const old = f.depth, drag = f.move.length();
    f.time += dt; f.reach = .92 + .75 * smooth(f.time, .15, 1.1);                  // 长按：裂纹一圈圈往外扩
    f.depth += ((f.held ? DEPTH : 0) - f.depth) * (1 - Math.exp(-dt * (f.held ? 16 : 30)));
    f.power = f.held ? Math.max(0, f.depth - old) * 3.4 + drag * 2.4 : 0;
    if (f.held && f.time > f.next) { f.power += rand(.16, .34); f.next = f.time + rand(.05, .12); }     // 一阵一阵地崩裂
    f.knead = f.held ? drag * .15 + dt * .07 + Math.max(0, f.depth - old) * .55 : 0;
    f.stir += (Math.min(1, drag / dt * .5 + Math.abs(f.depth - old) / dt * .35 + (f.held && merging ? .22 : 0)) - f.stir) * (1 - Math.exp(-dt * 12));   // 搅动的快慢，决定液体声
    f.shift = f.move.clone(); f.move.set(0, 0, 0);
    if (!f.held && f.depth < .01) fingers.delete(id);
    awake = 3;
  }
  if (merging && gather < kneaded) { gather = Math.min(kneaded, gather + dt * .35); awake = Math.max(awake, .5); }
  wetness = [0, 0];
  if (awake <= 0) return;
  awake -= dt;
  if (merging && fingers.size) { relax(push, .14); relax(flow, .12); }                             // 揉的时候表面要顺，不能撕出裂口
  const P = pos.array, list = [...fingers.values()].filter(f => f.depth > .001);
  const fast = 1 - Math.exp(-dt * 28), g3 = gather * gather * (3 - 2 * gather);
  let energy = 0, total = 0, soft = 0, near = 0;
  const spread = 1 - Math.exp(-dt * 1.6);
  for (let i = 0, j = 0, q = 0; i < COUNT; i++, j += 3, q += 4) {
    if (state[q] < harm[i]) state[q] = Math.min(harm[i], state[q] + dt * (state[q] < .45 ? 14 : 1.3));       // 糖壳一下裂开，里面的浆再慢慢把裂口顶大
    sag[i] += (melt[i] - sag[i]) * spread;
    const D = state[q], K = state[q + 1], m = Math.min(1, sag[i]) * .85;
    let bx = lerp(rest[j], loaf[j], m), by = lerp(rest[j + 1], loaf[j + 1], m), bz = lerp(rest[j + 2], loaf[j + 2], m);
    if (g3) { bx = lerp(bx, lump[j], g3); by = lerp(by, lump[j + 1], g3); bz = lerp(bz, lump[j + 2], g3); }
    const w = 1 + fold[i] * (.06 * Math.min(1.3, D) + .03 * K);
    bx *= w; by *= w; base[j] = bx; base[j + 1] = by; base[j + 2] = bz;
    let tx = 0, ty = 0, tz = 0;
    for (const f of list) {
      const x = bx - f.c.x, y = by - f.c.y, z = bz - f.c.z, l2 = x * x + y * y + z * z, d2 = l2 / (R * R);
      if (d2 > 18) continue;
      const g = Math.exp(-d2), along = x * f.dir.x + y * f.dir.y + z * f.dir.z, side = f.depth * .5 / R * Math.exp(-d2 * .42);
      tx += f.dir.x * f.depth * g + (x - f.dir.x * along) * side;
      ty += f.dir.y * f.depth * g + (y - f.dir.y * along) * side;
      tz += f.dir.z * f.depth * g + (z - f.dir.z * along) * side;
      if (K > .2) { const e = Math.sqrt(d2) - 1.5; ty += f.depth * .24 * K * Math.exp(-e * e * 4); }              // 泥被挤到指头四周，堆出一圈
      if (f.power) {
        const n2 = l2 / (f.reach * f.reach), add = f.power * Math.exp(-n2 * n2 * .8) * grit[i];
        if (weight[i]) { total += add; energy += add * clamp(1 - (harm[i] - .9) / 1.7, 0, 1) * (1 - K); }
        harm[i] = Math.min(3, harm[i] + add); melt[i] = Math.min(1, melt[i] + f.power * .22 * Math.exp(-d2 * .28));
      }
      if (d2 < 3) { near += g; soft += g * smooth(D, .9, 2.2) * (.35 + .65 * K); }             // 手指下面有多稀、多匀
      if (merging && f.knead && D > .7) {
        const g2 = Math.exp(-d2 * .42);
        state[q + 1] = Math.min(1, state[q + 1] + f.knead * g2);
        flow[j] += f.shift.x * g2 * .6; flow[j + 1] += f.shift.y * g2 * .6; flow[j + 2] += f.shift.z * g2 * .6;       // 糖渣跟着手指被揉开
      }
    }
    const px = push[j], py = push[j + 1], pz = push[j + 2];
    const k = tx * tx + ty * ty + tz * tz > px * px + py * py + pz * pz ? fast : 1 - Math.exp(-dt * lerp(2.8, .04, K));      // 越捏越像泥，指印留得住
    const cap = Math.min(1, .3 / (Math.sqrt(tx * tx + tz * tz) || 1)); tx *= cap; tz *= cap;      // 往旁边挤不出尖角
    push[j] = px + (tx - px) * k; push[j + 1] = py + (ty - py) * k; push[j + 2] = pz + (tz - pz) * k;
    state[q + 3] = 1 - .62 * clamp(-push[j + 1] / DEPTH, 0, 1);
    P[j] = bx + push[j]; P[j + 1] = Math.max(FLOOR, by + push[j + 1]); P[j + 2] = bz + push[j + 2];
  }
  keepIn(P); vertexNormals(P, nor.array, index);
  drape(P, list, Math.min(1, crushedNow * .5 + kneaded * .5), fresh ? 700 : 8); fresh = false;
  pos.needsUpdate = nor.needsUpdate = stateAttr.needsUpdate = flowAttr.needsUpdate = true;
  if (near) {
    const f = list[0]; f.wet = soft / near; const v = f.wet * Math.min(1, f.stir * (merging ? 1 : .55));
    wetness = [v, f.pan]; if (merging) haptic.knead(v);
  }
  if (total > 0) {
    const f = list.find(f => f.power) ?? list[0], v = energy / total;             // v = 手指下面还剩多少脆壳，揉没了就没声
    if (f.snap && f.time > .02) { f.snap = false; if (v > .06) { sound.snap(Math.min(1, .25 + v), f.pan); haptic.crack(v); jolt = Math.max(jolt, v); spit(f.at, Math.round(v * 9)); } }
    debt = Math.min(12, debt + energy * .016 * rand(.4, 1.6));
    const n = Math.floor(debt); debt -= n;
    if (n && v > .04) { sound.crackle(n, .35 + .65 * v, f.pan); if (Math.random() < v) spit(f.at, Math.min(2, n)); haptic.crumble(n, v); jolt = Math.max(jolt, .45 * v); }
    progress();
  }
}
function relax(A, amount) {
  for (let i = 0; i < COUNT; i++) {
    const w = amount * Math.min(1, state[i * 4 + 1] * 3); if (!w) continue;
    const from = start[i], n = start[i + 1] - from; let x = 0, y = 0, z = 0;
    for (let k = from; k < from + n; k++) { const j = next[k] * 3; x += A[j]; y += A[j + 1]; z += A[j + 2]; }
    const j = i * 3; A[j] += (x / n - A[j]) * w; A[j + 1] += (y / n - A[j + 1]) * w; A[j + 2] += (z / n - A[j + 2]) * w;
  }
}
function progress() {
  let s = 0, k = 0;
  for (let i = 0; i < COUNT; i++) if (weight[i]) { s += weight[i] * Math.min(1, harm[i] / .7); k += weight[i] * state[i * 4 + 1]; }
  const crushed = Math.min(1, s / totalWeight / .975);
  crushedNow = crushed; kneaded = Math.min(1, k / totalWeight / .8);
  if (crushed === 1 && !merging) { merging = true; $('hint').textContent = '全碎啦，接着捏成泥'; $('hint').style.display = ''; }
  if (ready) $('pct').textContent = won ? '' : merging ? `捏成泥 ${Math.floor(kneaded * 100)}%` : `捏碎 ${Math.floor(crushed * 100)}%`;
  if (merging && kneaded > .06) $('hint').style.display = 'none';
  if (kneaded === 1 && !won) { won = performance.now(); $('count').textContent = presses; $('win').className = 'on'; $('pct').textContent = ''; }
}
function reset() {
  merging = false; won = presses = 0; fruit.resetFruits(); tea.clear(); gather = kneaded = debt = 0; fresh = true; fingers.clear();
  for (let i = 0; i < COUNT; i++) state[i * 4] = state[i * 4 + 1] = 0;
  melt.fill(0); sag.fill(0); harm.fill(0); push.fill(0); flow.fill(0); crumbs.length = 0; nextCrumb = 0; crumbMesh.count = 0;
  awake = 1; pop = 0; $('win').className = ''; $('hint').textContent = greet(); $('hint').style.display = ''; progress();
}
reset();

/* ---------- 每帧 ---------- */
const timer = new THREE.Timer(); let still = 0;
function frame(now) {
  timer.update(now);
  const raw = timer.getDelta(), dt = clamp(raw, 0, .05), from = performance.now();       // 首帧时间戳可能早于计时起点，负值会把袋子放大到出画
  const moving = awake > 0 || pop < 1 || jolt > .01; squeeze(dt); const flying = moveCrumbs(dt), ripple = tea.update(dt), juice = fruit.update(dt); sound.knead(...(juice[0] > wetness[0] ? juice : wetness));
  still = moving || flying || ripple || juice[2] ? 0 : still + dt; if (still > .4) { pace.n = pace.sum = pace.cpu = 0; return; }       // 没人捏、也没东西在动就不重画，手机不白白发烫
  contact.scale.set(lerp(4.4, 4.2, gather), lerp(5.4, 4.6, gather), 1);
  if (pop < 1) { pop = Math.min(1, pop + dt * 2.2); toy.scale.setScalar(1 - Math.exp(-6 * pop) * Math.cos(pop * 11) * .35 * (1 - pop)); }
  if (jolt > .01) { jolt *= Math.exp(-dt * 16); toy.position.x = rand(-.022, .022) * jolt; toy.position.z = home + rand(-.022, .022) * jolt; }            // 碎裂时袋子跟着一颤
  toy.updateMatrixWorld(); candyUniforms.uCam.value.copy(camera.position); body.worldToLocal(candyUniforms.uCam.value);
  renderer.render(scene, camera);
  if (raw > 0 && raw < .3) { pace.n++; pace.sum += raw; pace.cpu += (performance.now() - from) / 1000; if (pace.n === 24) tune(); }
}
// 画得慢就降一点清晰度保住手感；降了也没变快（省电模式锁帧、或者慢在计算上）就退回去，不白白变糊
const pace = { n: 0, sum: 0, cpu: 0, last: 0, done: false };
function tune() {
  const each = pace.sum / pace.n, cpu = pace.cpu / pace.n; pace.n = pace.sum = pace.cpu = 0; if (pace.done || each < 1 / 46 || cpu > each * .6) return;
  if (pace.last && each > pace.last * .93) { sharp += .25; pace.done = true; } else { pace.last = each; sharp -= .25; if (sharp <= 1) { sharp = 1; pace.done = true; } }
  renderer.setPixelRatio(sharp); renderer.render(scene, camera);      // 改清晰度会清空画面，马上补画，不然闪一下黑
}
for (const e of ['resize', 'focus', 'pageshow']) addEventListener(e, () => { still = 0; }); document.addEventListener('visibilitychange', () => { still = 0; });
el.addEventListener('webglcontextrestored', () => location.reload());      // 手机切出去太久会收走显存，回来重新装袋

/* ---------- 开场：素材、着色器都备好，在开场图后面先画一遍，再淡入成真的 ---------- */
async function warm() {
  await renderer.compileAsync(scene, camera).catch(e => console.error('着色器预热失败', e));
  const later = []; scene.traverse(o => { if (o.isInstancedMesh && !o.count) { o.count = 1; later.push(() => { o.count = 0; }); } else if (o.isMesh && !o.visible) { o.visible = true; later.push(() => { o.visible = false; }); } });      // 浆、水花、果泥也先画一次，免得第一下捏开时顿住
  bake(renderer, grain()); squeeze(1 / 60); fruit.update(1 / 60); toy.updateMatrixWorld(); renderer.render(scene, camera); later.forEach(f => f());
}
await lit; await warm();         // 着色器最费时，趁贴图还在下载先备好
await loaded; await warm();
requestAnimationFrame(() => { ready = true; still = 0; renderer.setAnimationLoop(frame); $('hint').textContent = greet(); progress(); $('load').className = 'off'; });
