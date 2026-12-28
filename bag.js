// 紧贴果子的透明薄膜袋：上下两层膜抽真空吸在果子上，四周是挺括的膜边，上方有压纹封口和异形贴纸
import * as THREE from 'three';
import { LIFT } from './haws.js';

const X0 = -2.55, X1 = 2.55, Z0 = -2.3, Z1 = 1.8, NX = 140, NZ = 113, DX = (X1 - X0) / NX, DZ = (Z1 - Z0) / NZ, ROW = NX + 1, COUNT = ROW * (NZ + 1);
const F = n => new Float32Array(COUNT * n);
const height = F(1), under = F(1), mid = F(1), rim = F(1), gap = F(2), position = F(3), normal = F(3), index = [];

// 袋子裁边：直边加软折角，rim 为到袋边的距离，负数在袋外
let EDGE = [[-2.18, -1.98], [-1.2, -2.08], [-.1, -1.92], [1.0, -2.04], [2.3, -1.82], [2.36, -1.1], [2.2, -.42], [2.24, .02], [1.92, .3], [1.66, .5], [1.74, .92], [1.26, 1.44], [.55, 1.55], [-.1, 1.44], [-.72, 1.54], [-1.28, 1.3], [-1.5, .78], [-1.62, .4], [-2.1, .06], [-2.22, -.5], [-2.12, -1.15], [-2.34, -1.42]];
for (const k of [.18, .25]) EDGE = EDGE.flatMap((p, i) => { const q = EDGE[(i + 1) % EDGE.length], mix = t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; return [mix(k), mix(1 - k)]; });
function outline(x, z) {
  let d = 9, inside = false;
  for (let i = 0, j = EDGE.length - 1; i < EDGE.length; j = i++) {
    const [ax, az] = EDGE[j], [bx, bz] = EDGE[i], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
    d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t));
    if (az > z !== bz > z && x < ex * (z - az) / ez + ax) inside = !inside;
  }
  return (inside ? d : -d) + .012 * Math.sin(x * 5.3 + z * 3.7) + .008 * Math.sin(z * 11 - x * 4);
}
for (let k = 0, i = 0; k <= NZ; k++) for (let j = 0; j <= NX; j++, i++) {
  const x = X0 + j * DX, z = Z0 + k * DZ; position[i * 3] = x; position[i * 3 + 2] = z; rim[i] = outline(x, z);
  mid[i] = height[i] = .40 + .05 * Math.sin(1.9 * x + .6) * Math.cos(2.3 * z) + .03 * Math.sin(4.3 * x - 2.1 * z) + .10 * Math.min(0, rim[i] - .35);
  if (j < NX && k < NZ) index.push(i, i + ROW, i + 1, i + 1, i + ROW, i + ROW + 1);
}
const cellAt = (x, z) => Math.max(0, Math.min(NZ, Math.round((z - Z0) / DZ))) * ROW + Math.max(0, Math.min(NX, Math.round((x - X0) / DX)));
export const filmAt = (x, z) => height[cellAt(x, z)], fleshAt = (x, z) => under[cellAt(x, z)] - .012;
export const overBag = (x, z) => x > X0 && x < X1 && z > Z0 && z < Z1 && rim[cellAt(x, z)] > 0;
export const inBag = (x, z) => rim[cellAt(x, z)] > .1 && z > -1.45;

// 果泥怎么揉都留在袋子里：越靠近袋边越推不动，也不会挤进上面的封口
export function keepIn(P) {
  const near = .17, wall = .06, soft = near - wall, seal = -1.5;
  for (let i = 0; i < P.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const u = (P[i] - X0) / DX, w = (P[i + 2] - Z0) / DZ, a = Math.max(0, Math.min(NX - 1, Math.floor(u))), b = Math.max(0, Math.min(NZ - 1, Math.floor(w))), c = b * ROW + a, A = rim[c]; if (A > .3) break;
      const B = rim[c + 1], C = rim[c + ROW], D = rim[c + ROW + 1], fu = Math.max(0, Math.min(1, u - a)), fw = Math.max(0, Math.min(1, w - b)), d = (A * (1 - fu) + B * fu) * (1 - fw) + (C * (1 - fu) + D * fu) * fw; if (d >= (k ? wall : near)) break;
      const gx = ((B - A) * (1 - fw) + (D - C) * fw) / DX, gz = ((C - A) * (1 - fu) + (D - B) * fu) / DZ, go = ((k ? wall + .01 : wall + soft * Math.exp((d - near) / soft)) - d) / (Math.hypot(gx, gz) || 1);
      P[i] += gx * go; P[i + 2] += gz * go;
    }
    const s = P[i + 2] - seal; if (s < .1) P[i + 2] = seal + .1 * Math.exp((s - .1) / .1);
  }
}

const geo = new THREE.BufferGeometry();
for (const [name, array, n] of [['position', position, 3], ['normal', normal, 3], ['rim', rim, 1], ['gap', gap, 2]]) geo.setAttribute(name, new THREE.BufferAttribute(array, n));
geo.setIndex(index);

const NOISE = `vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p){ p += 60.; vec2 i = floor(p), f = p - i, u = f*f*(3.-2.*f); return mix(mix(h22(i).x, h22(i+vec2(1,0)).x, u.x), mix(h22(i+vec2(0,1)).x, h22(i+1.).x, u.x), u.y); }
vec3 facet(vec2 p){                                    // 揉皱的膜 = 许多小平面，xy 为倾斜，z 为到折痕的距离
  p += 40.; vec2 n = floor(p), f = p - n, r1 = vec2(0.), r2 = vec2(1.), id = n; float d1 = 9., d2 = 9.;
  for (int k = 0; k < 9; k++) { vec2 g = vec2(k%3, k/3) - 1., r = g + h22(n + g) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; r2 = r1; d1 = d; r1 = r; id = n + g; } else if (d < d2) { d2 = d; r2 = r; } }
  return vec3(h22(id + 17.) - .5, dot(.5 * (r1 + r2), normalize(r2 - r1))); }
float strokes(vec2 p, float keep, float w){              // 零散的短折痕：略弯、两头收尖
  p += 40.; vec2 n = floor(p); float s = 0.;
  for (int k = 0; k < 9; k++) { vec2 i = n + vec2(k%3, k/3) - 1., h = h22(i + 3.), o = h22(i + 31.); if (h.y > keep) continue;
    float t = h.x * 6.283, L = .25 + .55 * o.x; vec2 d = p - i - h22(i + 57.), e = vec2(d.x * cos(t) + d.y * sin(t), d.y * cos(t) - d.x * sin(t));
    e.y += (o.y - .5) * .9 * e.x * e.x + .03 * sin(e.x * 14. + h.x * 20.); float u = 1. - e.x * e.x / (L * L);
    if (u > 0.) s = max(s, u * (.35 + .65 * o.y) * (1. - smoothstep(w * .5, w * (.8 + u), abs(e.y)))); }
  return s; }
`;
const uniforms = { uAge: { value: 0 }, tA: { value: null }, tB: { value: null }, tC: { value: null } };
// 揉皱的膜、短折痕都是固定花纹：开场画成三张贴图，之后每帧只取样，手机才跑得动。px 为一个像素对应的长度
let baked = 0; const targets = {};
export function bake(renderer, px) {
  if (Math.abs(px / baked - 1) < .1) return; baked = px;
  const w = Math.min(2048, Math.max(512, Math.round((X1 - X0) / px * 1.3))), h = Math.round(w * (Z1 - Z0) / (X1 - X0)), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), stage = new THREE.Scene().add(quad), eye = new THREE.OrthographicCamera(), was = renderer.getRenderTarget();
  for (const [name, out] of [
    ['tA', 'vec4(facet(w * vec2(1.5, 1.7) + 3.).xy, facet(w * vec2(4.2, 3.4)).xy) + .5'],
    ['tB', 'vec4(facet(w * vec2(10., 8.) + 7.).xy + .5, 1. - smoothstep(0., .03, facet(w * vec2(4.2, 3.4)).z / 3.8), strokes(q * 1.9, .30, px * 1.9 * .75))'],
    ['tC', 'vec4(strokes(q * 4.2 + 13., .24, px * 4.2 * .65), vn(q * 3.7 + 9.), vn(q * 3.3), vn(q * 2.6 + 70.))'],
  ]) {
    const target = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    quad.material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { px: { value: px } }, vertexShader: 'varying vec2 vQ; void main() { vQ = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vQ; uniform float px;\n${NOISE}\nvoid main() { vec2 q = vec2(${X0.toFixed(3)}, ${Z0.toFixed(3)}) + vQ * vec2(${(X1 - X0).toFixed(3)}, ${(Z1 - Z0).toFixed(3)}), w = q + .05 * vec2(vn(q * 3.) - .5, vn(q * 3. + 20.) - .5); gl_FragColor = ${out}; }` });
    renderer.setRenderTarget(target); renderer.render(stage, eye); quad.material.dispose();
    targets[name]?.dispose(); targets[name] = target; uniforms[name].value = target.texture;
  }
  renderer.setRenderTarget(was); quad.geometry.dispose();
}
// 颜色只加高光，alpha 只压暗膜边和折痕：两者分开混合，膜才是「透明」而不是「发白」
const film = new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: .08, ior: 1.9, clearcoat: .5, clearcoatRoughness: .04, transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
film.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float rim; attribute vec2 gap; varying vec3 vFP, vFN, vRG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFP = position; vFN = normal; vRG = vec3(rim, gap);');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vFP, vFN, vRG; uniform float uAge; uniform sampler2D tA, tB, tC; uniform mat3 normalMatrix; vec3 gFilm; float gGlow, gGain, gDark;
${NOISE}vec4 bubble(vec2 p, float keep, float a){                       // 夹在膜里的小气泡：xy 法线，z 亮圈，w 高光点
  p += 40.; vec2 i = floor(p), h = h22(i), c = .3 + .4 * h22(i + 9.); float r = mix(.10, .27, h.x) * step(h.y, keep); vec2 d = p - i - c; float l = length(d);
  if (r <= 0.) return vec4(0.); float in_ = 1. - smoothstep(r - a, r + a, l);
  return vec4(d / r * in_, (1. - smoothstep(0., a * 1.3, abs(l - r))), 1. - smoothstep(r * .16, r * .16 + a, length(d + r * vec2(.38, .38)))); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
{
  if (vRG.x < 0.) discard;
  vec2 q = vFP.xz, tq = (q - vec2(${X0.toFixed(3)}, ${Z0.toFixed(3)})) / vec2(${(X1 - X0).toFixed(3)}, ${(Z1 - Z0).toFixed(3)}); vec4 A = texture2D(tA, tq), B = texture2D(tB, tq), C = texture2D(tC, tq); float px = fwidth(q.x) + .0004, lift = vRG.z;
  float touch = (1. - smoothstep(.05 * uAge, .035 + .10 * uAge, vRG.y)) * smoothstep(.06, .16, lift);                   // 吸在果子上
  float flat_ = 1. - smoothstep(.02, .10, lift), valley = clamp(1. - touch - flat_, 0., 1.);       // 袋边平膜 / 果缝里悬空的膜
  vec2 a = A.xy - .5, b = A.zw - .5, c = B.xy - .5;
  vec2 g = a * mix(.70, .10, touch) + b * mix(.85, .06, touch) + c * mix(.55, .02, touch) * (1. - .5 * uAge);
  float hair = B.w * mix(.8, .6, touch) + C.x * mix(.8, .5, touch);
  float pocket = smoothstep(.10, .22, lift) * smoothstep(.0, .008, vRG.y) * (1. - smoothstep(.06, .16, vRG.y)) * smoothstep(.36, .62, C.y) * (1. - .85 * uAge);     // 气泡成片地夹在果缝边
  vec4 b1 = vec4(0.), b2 = b1, b3 = b1; if (pocket > .002) { b1 = bubble(q * 17., .75 * pocket, px * 17.); b2 = bubble(q * 31. + 5., .9 * pocket, px * 31.); } if (pocket + flat_ > .002) b3 = bubble(q * 9. + 2., .25 * pocket + .05 * flat_, px * 9.);
  g += b1.xy * .5 + b2.xy * .4 + b3.xy * .5;
  float zc = -1.70 + .05 * sin(1.5 * q.x + .9) + .035 * q.x, sb = q.y - zc, seal = smoothstep(.125, .115, abs(sb)) * smoothstep(.02, .05, vRG.x);
  vec2 net = abs(fract(vec2(q.x + sb, q.x - sb) * 13.) - .5); float mesh = 1. - smoothstep(px * 13. * .5, px * 13. * 1.7, min(net.x, net.y));
  float shine = seal > 0. ? smoothstep(.3, .8, vn(q * vec2(1.6, 5.))) : 0.;
  g = mix(g, a * .3 + (net - .25) * .5, seal);
  gFilm = normalize(vFN + vec3(g.x, 0., g.y));
  float edge = 1. - smoothstep(px * .8, px * 2.4, vRG.x), weld = 1. - smoothstep(0., px * 1.5, abs(vRG.x - .055));
  gGlow = hair * .30 + edge * mix(.05, .50, smoothstep(.25, .8, C.z)) + weld * .10 * smoothstep(.4, .8, C.w) + seal * (.012 + mesh * mix(.07, .30, shine))
        + (b1.z * .10 + b1.w * .34 + b2.z * .08 + b2.w * .26 + b3.z * .12 + b3.w * .4);
  gGain = mix(mix(1.15, .20, uAge), mix(.17, .09, uAge), touch);
  gDark = flat_ * .07 + valley * .10 * (1. - .8 * uAge) + edge * .25 + seal * .08 + .06 * B.z * (1. - touch) + (b1.z + b2.z) * .10;
}`)
    .replace('#include <opaque_fragment>', `float lum = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
outgoingLight = outgoingLight * smoothstep(.02, .20, lum) / (1. + .9 * lum) * gGain + gGlow * vec3(.97, .98, 1.); diffuseColor.a = min(gDark, .6);
#include <opaque_fragment>`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normalMatrix * gFilm);')
    .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\nclearcoatNormal = normal;');
};
export const bag = new THREE.Group();
const sheet = new THREE.Mesh(geo, film); sheet.frustumCulled = false; sheet.renderOrder = 5; bag.add(sheet);

/* 异形贴纸：硬挺的纸，上半贴着封口，下沿搭在第一颗果子上 */
const SW = 1.76, SH = 1.11, U = 30, VV = 20, label = new THREE.PlaneGeometry(SW, SH, U, VV), flat = label.attributes.position.array.slice();
{
  const c = document.createElement('canvas'); c.width = 972; c.height = 612; const g = c.getContext('2d');
  const font = s => `900 ${s}px "Hannotate SC","HanziPen SC","Yuanti SC","PingFang SC","Microsoft YaHei",sans-serif`;
  const haws = [[210, 214, 128], [470, 168, 142], [728, 220, 126]];
  g.fillStyle = '#fffdf8';
  for (const [x, y, r] of haws) { g.beginPath(); g.arc(x, y, r + 24, 0, 7); g.fill(); }
  g.beginPath(); g.roundRect(36, 326, 900, 262, 78); g.fill();
  for (const [x, y, r] of haws) {
    const f = g.createRadialGradient(x - r * .3, y - r * .35, r * .1, x, y, r); f.addColorStop(0, '#f2503f'); f.addColorStop(1, '#b50d15');
    g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = '#ffd9b0'; for (const [a, b] of [[.3, .1], [.05, .4], [.5, -.35], [-.35, .25], [.12, -.6], [-.7, .05]]) { g.beginPath(); g.arc(x + a * r, y + b * r, 6, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 15; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r * .74, 3.5, 4.35); g.stroke();
  }
  g.fillStyle = '#fffdf8'; g.beginPath(); g.roundRect(48, 338, 876, 238, 70); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#b3141a'; g.font = font(150); g.fillText('糖葫芦捏捏', 486, 426);
  g.fillStyle = '#4a2a1a'; g.font = font(50); g.fillText('脆糖壳 · 一捏就碎', 486, 532);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.Mesh(label, new THREE.MeshPhysicalMaterial({ map, alphaTest: .5, roughness: .5, clearcoat: .35, clearcoatRoughness: .3, side: THREE.DoubleSide }));
  m.frustumCulled = false; m.castShadow = true; m.renderOrder = 6; bag.add(m);
}
function stick() {
  const p = label.attributes.position, t = -.08, cx = -1.30, cz = -1.56, W = U + 1;
  let top = 0, low = 0;
  for (let i = 0; i < p.count; i++) {
    const u = flat[i * 3], v = -flat[i * 3 + 1], x = cx + u * Math.cos(t) - v * Math.sin(t), z = cz + u * Math.sin(t) + v * Math.cos(t), h = filmAt(x, z);
    p.setXYZ(i, x, h, z);
    if (i < W) top = Math.max(top, h); if (i >= VV * W) low = Math.max(low, h);
  }
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(p.getY(i) + .012, top + (low - top) * Math.floor(i / W) / VV + .02));
  for (let r = 0; r < 3; r++) for (let b = 1; b < VV; b++) for (let a = 1; a < U; a++) { const i = b * W + a; p.setY(i, (p.getY(i - 1) + p.getY(i + 1) + p.getY(i - W) + p.getY(i + W)) / 4); }
  p.needsUpdate = true; label.computeVertexNormals();
}

// 薄膜绷在果子上：果子是障碍物，其余地方被抽真空吸向下层膜；手指下面压贴
export function drape(P, fingers, age, rounds) {
  uniforms.uAge.value = age;
  for (let i = 0; i < COUNT; i++) under[i] = mid[i] + .012;
  for (let i = 0; i < P.length; i += 3) {
    const a = Math.floor((P[i] - X0) / DX), b = Math.floor((P[i + 2] - Z0) / DZ), y = P[i + 1] + LIFT + .018;
    if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
    const c = b * ROW + a;
    if (y > under[c]) under[c] = y; if (y > under[c + 1]) under[c + 1] = y; if (y > under[c + ROW]) under[c + ROW] = y; if (y > under[c + ROW + 1]) under[c + ROW + 1] = y;
  }
  for (let k = 1; k < NZ; k++) for (let j = 1, i = k * ROW + 1; j < NX; j++, i++) {      // 网格拉开后漏掉的格子补平
    const h = Math.max(Math.min(under[i - 1], under[i + 1]), Math.min(under[i - ROW], under[i + ROW]));
    if (under[i] < h) under[i] = h;
  }
  for (let r = 0; r < rounds; r++) for (let k = 1; k < NZ; k++) for (let j = 1, i = k * ROW + 1; j < NX; j++, i++)
    height[i] = rim[i] < 0 ? mid[i] : Math.max(under[i], (height[i - 1] + height[i + 1] + height[i - ROW] + height[i + ROW]) / 4 - .0052);
  for (const f of fingers) for (let k = 1; k < NZ; k++) for (let j = 1, i = k * ROW + 1; j < NX; j++, i++) {
    const x = position[i * 3] - f.c.x, z = position[i * 3 + 2] - f.c.z, g = Math.exp(-(x * x + z * z) / .16);
    if (g > .02) height[i] += (under[i] - height[i]) * g;
  }
  for (let k = 0, i = 0; k <= NZ; k++) for (let j = 0; j <= NX; j++, i++) {
    const l = height[j ? i - 1 : i], r = height[j < NX ? i + 1 : i], u = height[k ? i - ROW : i], d = height[k < NZ ? i + ROW : i];
    const x = (l - r) / (2 * DX), z = (u - d) / (2 * DZ), q = 1 / Math.hypot(x, 1, z);
    position[i * 3 + 1] = height[i]; normal[i * 3] = x * q; normal[i * 3 + 1] = q; normal[i * 3 + 2] = z * q; gap[i * 2] = height[i] - under[i]; gap[i * 2 + 1] = height[i] - mid[i];
  }
  for (const n of ['position', 'normal', 'gap']) geo.attributes[n].needsUpdate = true;
  stick();
}
