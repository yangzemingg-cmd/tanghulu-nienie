// 桌面：旧木桌、亚麻桌布、一碗糖山楂、一杯茶
import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { ready } from './pack.js';
import { haw, pile, puddle, rnd, shadeBetween, splash as juice } from './fruit.js';
import { Mash } from './mash.js';
import { Relief, inGroup, solid } from './ground.js';
import { tea, splash } from './tea.js';

export const table = new THREE.Group();
export const hooks = { arrived() {} };          // 贴图到一张就先送进显卡一张
const load = (url, repeat, srgb) => {
  const t = new THREE.TextureLoader().load(url, t => hooks.arrived(t));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const wood = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), new THREE.MeshStandardMaterial({
  color: '#ffffff', map: load('assets/wood_diff.jpg', 4, true), normalMap: load('assets/wood_nor.jpg', 4), roughnessMap: load('assets/wood_rough.jpg', 4), roughness: 1,
}));
wood.rotation.set(-Math.PI / 2, 0, .12); wood.receiveShadow = true; table.add(wood);

const { smoothstep: smooth } = THREE.MathUtils;
const drapeAt = (x, y) => { const far = smooth(Math.hypot(x + 4.5, y - 4.5), 2.6, 7) * smooth(4.5 - Math.max(Math.abs(x), Math.abs(y)), .1, 1.8); return .02 + far * .16 * (1.25 + Math.sin(x * 1.5 - y * 1.1 + Math.sin(y * .9)) * .8 + .35 * Math.sin(x * 3.1 + y * 2.3)); };
const cloth = (() => {                          // 桌布：四边贴着桌面，里面有起伏的褶
  const g = new THREE.PlaneGeometry(9, 9, 120, 120), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x + .05 * Math.sin(y * 2.3), y + .05 * Math.sin(x * 1.9 + 1), drapeAt(x, y)); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#8d8a86', map: load('assets/linen_diff.jpg', 2.6, true), normalMap: load('assets/linen_nor.jpg', 2.6), normalScale: new THREE.Vector2(1.2, 1.2), roughness: .95, side: THREE.DoubleSide }));
  m.rotation.set(-Math.PI / 2, 0, -.42); m.castShadow = m.receiveShadow = true; table.add(m); return m;
})();
const clothAt = (x, z) => { const c = Math.cos(.42), s = -Math.sin(.42), a = x - cloth.position.x, b = cloth.position.z - z, u = c * a + s * b, v = c * b - s * a; return Math.abs(u) < 4.5 && Math.abs(v) < 4.5 ? drapeAt(u, v) : 0; };
solid(clothAt);

/* ---------- 碗里和桌上的糖山楂 ---------- */
const V = THREE.Vector3;
const bowl = new THREE.Group(), cup = new THREE.Group(), loose = new THREE.Group(); table.add(bowl, cup, loose, juice, splash);
const haws = Array.from({ length: 12 }, (_, i) => {
  const a = i * 2.4, R = i % 3 ? .85 : .12, h = haw(rnd(.46, .62), new V(rnd(-1, 1), rnd(.1, 1), rnd(-.4, 1.1))); h.position.set(Math.cos(a) * R, .9 + i * .3, Math.sin(a) * R); return h;
}), bowlMash = new Mash(1.62, 3.1, .16);
bowl.add(...haws, bowlMash.mesh); bowl.visible = false;      // 等木碗加载好，按碗的真实形状摆
const single = haw(.6, new V(.55, .75, .5)), looseMash = new Mash(1.3, 8.4, .62); single.position.y = .6; loose.add(single, puddle(single), looseMash.mesh);

/* ---------- 木碗和热茶 ---------- */
const shade = o => o.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = m.userData.solid = true; });
const S = 27, gltf = new GLTFLoader(), canvas = (n, draw) => { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
ready.then(() => gltf.load('assets/props/bowl.gltf', ({ scene }) => {
  scene.scale.setScalar(S); shade(scene); scene.traverse(m => { if (m.isMesh) m.material.color.set('#a98568'); }); bowl.add(scene);
  const dark = new THREE.Mesh(new THREE.CircleGeometry(1.06, 40), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvas(128, (g, n) => {
    const f = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); f.addColorStop(0, 'rgba(14,5,2,.95)'); f.addColorStop(.6, 'rgba(14,5,2,.75)'); f.addColorStop(1, 'rgba(14,5,2,0)'); g.fillStyle = f; g.fillRect(0, 0, n, n);
  }) }));
  dark.rotation.x = -Math.PI / 2; dark.position.y = .465; bowl.add(dark);
  const shell = new Relief(1.9, 120).add(bowl), floor = (x, z) => shell.at(x, z), wall = (x, z) => Math.max(shell.at(x, z), 1 + (Math.hypot(x, z) - 1.45) * 7);      // 碗沿高低不平，果子一律不许挤出碗外
  bowlMash.lay(floor, 1.22); pile(haws, bowlMash, wall, dark.material); shadeBetween(haws, .3); bowl.visible = true;
  solid(inGroup(bowl, (x, z) => { const h = shell.at(x, z); return h < 1.2 && bowlMash.thick(x, z) > .05 ? Math.max(h, bowlMash.top(x, z)) : h; }));
}, undefined, e => console.error('木碗加载失败', e)));
ready.then(() => gltf.load('assets/props/cup.gltf', ({ scene }) => { scene.scale.setScalar(S); shade(scene); cup.add(scene, tea); const shell = new Relief(2.3, 130).add(cup); solid(inGroup(cup, (x, z) => shell.at(x, z))); }, undefined, e => console.error('茶杯加载失败', e)));
bowl.rotation.y = .5; cup.rotation.y = -.9;

// 摆件贴着画面边缘放，横竖屏都不挡袋子
export function arrange(w, h) {
  if (h > w) { bowl.position.set(-w * .62, 0, -Math.max(h * .76, 4)); cup.position.set(w * .84, 0, -Math.max(h * .86, 4.4)); loose.position.set(-w * .62, 0, Math.max(h * .6, 3)); cloth.position.set(3.6, 0, 4.6); }
  else { const x = Math.max(w * .78, 4.5); bowl.position.set(.2 - x, 0, -.9); cup.position.set(x, 0, -1.3); loose.position.set(-x * .74, 0, 1.75); cloth.position.set(4.6, 0, 4.0); }
  const floor = (x, z) => clothAt(x + loose.position.x, z + loose.position.z); looseMash.lay(floor);
  if (!single.userData.pile) { pile([single], looseMash, floor); shadeBetween([single], 0); } else single.userData.pile.floor = floor;
}
