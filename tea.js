// 杯里的茶：手指一碰就荡开波纹、溅起水花，水滴掉回杯里再点出小圈
import * as THREE from 'three';
import { makeDrops } from './drops.js';
import * as sound from './sound.js';
import * as haptic from './haptic.js';

const T = 1.22, Y = 1.42, G = 84, ROW = G + 1, N = ROW * ROW, D = 2 * T / G;
let h = new Float32Array(N), old = new Float32Array(N), calm = 0;
const inside = new Uint8Array(N), free = new Float32Array(N), slope = new Float32Array(N * 2);
const canvas = draw => { const c = document.createElement('canvas'); c.width = c.height = 512; draw(c.getContext('2d'), 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const rand = (a, b) => a + Math.random() * (b - a);

// 茶汤：中间深、靠杯壁浅而透，贴壁一圈亮边；窗光和几粒浮沫画在反光层
const map = canvas((g, n) => {
  const f = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [at, c] of [[0, 'rgba(92,28,4,.97)'], [.45, 'rgba(120,42,6,.95)'], [.74, 'rgba(164,72,12,.88)'], [.90, 'rgba(204,112,30,.72)'], [.97, 'rgba(226,150,62,.55)'], [1, 'rgba(240,186,110,.45)']]) f.addColorStop(at, c);
  g.fillStyle = f; g.fillRect(0, 0, n, n);
});
const glow = canvas((g, n) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.lineCap = 'round';
  g.save(); g.filter = 'blur(16px)'; g.translate(n * .34, n * .52); g.rotate(-.5); g.fillStyle = 'rgba(255,240,214,.34)'; g.beginPath(); g.ellipse(0, 0, 46, 118, 0, 0, 7); g.fill();      // 窗光：虚的一团
  g.filter = 'blur(7px)'; g.fillStyle = 'rgba(255,248,232,.36)'; g.beginPath(); g.ellipse(-6, -14, 20, 74, .05, 0, 7); g.fill(); g.restore();
  for (const [a0, a1, r, w, o, b] of [[2.5, 3.9, .455, 9, .5, 4], [5.6, 6.5, .46, 6, .3, 4], [0, 6.2832, .482, 3, .42, 1]]) { g.filter = `blur(${b}px)`; g.strokeStyle = `rgba(255,214,152,${o})`; g.lineWidth = w; g.beginPath(); g.arc(n / 2, n / 2, n * r, a0, a1); g.stroke(); }
  g.filter = 'none';
  for (let i = 0; i < 26; i++) { const a = 1.9 + rand(-.55, .55), r = n * rand(.415, .47), q = rand(2, 6.5), x = n / 2 + Math.cos(a) * r, y = n / 2 + Math.sin(a) * r; g.strokeStyle = 'rgba(255,214,160,.6)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, q, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,248,235,.8)'; g.beginPath(); g.arc(x - q * .35, y - q * .35, q * .22, 0, 7); g.fill(); }
});
const geo = new THREE.PlaneGeometry(2 * T, 2 * T, G, G).rotateX(-Math.PI / 2), pos = geo.attributes.position, nor = geo.attributes.normal;
for (let i = 0; i < N; i++) inside[i] = Math.hypot(pos.getX(i), pos.getZ(i)) < T - D * .6 ? 1 : 0;
for (let i = 0; i < N; i++) free[i] = 1 - THREE.MathUtils.smoothstep(Math.hypot(pos.getX(i), pos.getZ(i)), T - .30, T - .07);      // 贴着杯壁的水面不起伏，不会穿出杯子
geo.setAttribute('slope', new THREE.BufferAttribute(slope, 2));
const water = new THREE.MeshPhysicalMaterial({ map, transparent: true, roughness: .03, clearcoat: 1, clearcoatRoughness: .02, emissive: '#ffffff', emissiveMap: glow, emissiveIntensity: .8 });
water.onBeforeCompile = sh => {                  // 波纹把杯底颜色和倒影一起推弯
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 slope; varying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = slope;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vS;')
    .replace('#include <map_fragment>', `if (length(vMapUv - .5) > .5) discard;
vec2 bend = vec2(vS.x, -vS.y) / (1. + 1.6 * length(vS)); vec4 tea = texture2D(map, clamp(vMapUv + bend * .12, .01, .99)); float lit = dot(vS, vec2(.75, .6));
tea.rgb *= 1. + clamp(lit * 2., -.42, .9); diffuseColor *= tea;`)
    .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= texture2D(emissiveMap, clamp(vEmissiveMapUv + bend * .24, .01, .99)).rgb;
totalEmissiveRadiance += vec3(1., .82, .58) * smoothstep(.10, .42, lit) * .55;`);
};
const surface = new THREE.Mesh(geo, water); surface.position.y = Y; surface.receiveShadow = true;
export const tea = new THREE.Group(); tea.add(surface);

const at = new THREE.Vector3(), local = new THREE.Vector3(), world = new THREE.Vector3();
export const drink = p => {                     // 掉进杯里的水滴、浆滴点出一个小圈
  tea.getWorldPosition(world); const x = p.x - world.x, z = p.z - world.z, r = Math.hypot(x, z), wall = 1.13 + (p.y - Y) * .39;      // 杯壁往上微微敞开
  if (r > 1.4 || p.y > 1.88 || (p.y > Y && r < wall)) return false;
  const k = Math.min(1, .9 * T / (r || 1)); poke(x * k, z * k, .028, .05); return true;
};
const drops = makeDrops(new THREE.MeshPhysicalMaterial({ color: '#b5601a', roughness: .04, clearcoat: 1, transparent: true, opacity: .82 }), 60, (p, d) => d.v.y < 0 && drink(p));
export const splash = drops.mesh;
function poke(wx, wz, power, size) {
  local.set(wx, 0, wz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -tea.parent.rotation.y);
  for (let i = 0; i < N; i++) if (inside[i]) { const x = pos.getX(i) - local.x, z = pos.getZ(i) - local.z, q = (x * x + z * z) / (size * size); if (q < 9) h[i] -= power * (1 - q * .5) * Math.exp(-q); }
  calm = 4;
}
export function hit(ray) {                      // 射线和水面的交点，不在杯口里就返回空
  const { origin: o, direction: d } = ray.ray, t = (tea.getWorldPosition(world).y + Y - o.y) / d.y; at.copy(d).multiplyScalar(t).add(o);
  return t > 0 && Math.hypot(at.x - world.x, at.z - world.z) < T * .97 ? at.clone() : null;
}
export function dip(p, pan) {
  tea.getWorldPosition(world); poke(p.x - world.x, p.z - world.z, .075, .075);
  drops.spray(p, 7 + (Math.random() * 5 | 0), 1.7, 4.4, .055); sound.splash(1, pan); haptic.tick();
}
export function stir(p, pan, dist) {            // 手指在水里划
  tea.getWorldPosition(world); poke(p.x - world.x, p.z - world.z, Math.min(.035, dist * .2), .08);
  if (dist > .12 && Math.random() < .35) { drops.spray(p, 2, 1.2, 3, .04); sound.splash(.45, pan); }
}
export function clear() { drops.clear(); h.fill(0); old.fill(0); calm = .1; }
export function update(dt) {                    // 返回水面或水滴还在不在动
  const flying = drops.update(dt); if (calm <= 0) return flying; calm -= dt;
  for (let s = 0; s < 2; s++) {
    const keep = Math.exp(-dt * 1.7);
    for (let b = 1; b < G; b++) for (let a = 1, i = b * ROW + 1; a < G; a++, i++) {
      if (!inside[i]) continue; const c = h[i];
      const n = (inside[i - 1] ? h[i - 1] : c) + (inside[i + 1] ? h[i + 1] : c) + (inside[i - ROW] ? h[i - ROW] : c) + (inside[i + ROW] ? h[i + ROW] : c);
      old[i] = c + (c - old[i]) * keep + (n - 4 * c) * .16;
    }
    [h, old] = [old, h];
  }
  for (let b = 0, i = 0; b <= G; b++) for (let a = 0; a <= G; a++, i++) {
    if (!inside[i]) continue; const c = h[i], x = ((inside[i + 1] ? h[i + 1] : c) - (inside[i - 1] ? h[i - 1] : c)) / (2 * D), z = ((inside[i + ROW] ? h[i + ROW] : c) - (inside[i - ROW] ? h[i - ROW] : c)) / (2 * D), q = 1 / Math.hypot(x, 1, z);
    slope[i * 2] = x; slope[i * 2 + 1] = z; pos.setY(i, c * free[i]); nor.setXYZ(i, -x * q, q, -z * q);
  }
  pos.needsUpdate = nor.needsUpdate = geo.attributes.slope.needsUpdate = true; return true;
}
