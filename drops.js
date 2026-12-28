// 飞溅的液滴：一股一股甩出去，飞的时候拉长，落下来顺着方向摊成扁扁的一点
import * as THREE from 'three';
import { groundAt } from './ground.js';
const rand = (a, b) => a + Math.random() * (b - a), dummy = new THREE.Object3D(), UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();

// swallow(p)：掉进茶里、落回果子上就算被吞掉；slip(p)：落在包装袋上的滑掉不留，免得像袋子漏了
export function makeDrops(material, max, swallow, slip) {
  const g = new THREE.SphereGeometry(1, 16, 10), q = g.attributes.position;
  for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), a = Math.atan2(z, x), k = 1 + (.05 * Math.sin(a * 2 + 1) + .08 * Math.sin(a * 3) + .05 * Math.sin(a * 5 + 2)) * Math.hypot(x, z); q.setX(i, x * k); q.setZ(i, z * k); }
  g.computeVertexNormals(); g.setAttribute('thick', new THREE.BufferAttribute(Float32Array.from({ length: q.count }, (_, i) => .020 + .04 * Math.abs(q.getY(i))), 1));
  const mesh = new THREE.InstancedMesh(g, material, max), list = []; mesh.castShadow = true; mesh.frustumCulled = false; mesh.count = 0; let next = 0;
  return {
    mesh,
    spray(at, n, side, up, size, lean, last = 0) {                 // last：这一股持续多久
      for (let i = 0; i < n; i++) {
        for (let t = 0; t < max && list[next]?.s; t++) next = (next + 1) % max;                  // 先用空出来的，满了才顶掉旧的
        const a = rand(0, 6.28), big = Math.random() ** 3, v = (.12 + 1.1 * Math.random() ** 1.4) * side * (1 - .45 * big);
        list[next] = { p: at.clone(), v: new THREE.Vector3(Math.cos(a) * v + (lean?.x ?? 0), rand(.4, 1) * up, Math.sin(a) * v + (lean?.z ?? 0)), s: (.16 + .84 * big) * size, big, w: rand(1.1, 1.5), age: 0, wait: Math.random() ** 1.5 * last, flat: 0, rest: false }; next = (next + 1) % max;
      }
      mesh.count = list.length;
    },
    update(dt) {
      let moving = false;
      list.forEach((d, i) => {
        if (!d.s) return; const { p, v } = d; if ((d.wait -= dt) > 0) { mesh.setMatrixAt(i, dummy.matrix.makeScale(0, 0, 0)); moving = true; return; }
        if (d.gone && (d.s *= Math.exp(-dt * 9)) < .004) d.s = 0;
        if (d.rest) { const y = groundAt(p.x, p.z) + d.s * .3; if (Math.abs(y - p.y) < .003 && d.flat === 1 && !d.gone) return; if (d.flat === 1) d.s *= .985; p.y = y; d.flat = Math.min(1, d.flat + dt * 5); }       // 袋子、泥面起伏时跟着走，被揉着就慢慢化进去
        else {
          const x = p.x, z = p.z, low = groundAt(x, z); d.age += dt; v.y -= 11 * dt; p.addScaledVector(v, dt); let y = groundAt(p.x, p.z);
          if (y - low > .1 && p.y < y + d.s) { p.x = x; p.z = z; v.x *= -.25; v.z *= -.25; y = low; }           // 撞上碗壁、杯壁就弹回来
          if (swallow(p, d)) d.s = 0; else if (p.y < y + d.s * .3) { p.y = y + d.s * .3; d.rest = true; d.gone = slip?.(p); d.a = Math.atan2(v.x, v.z); d.long = 1 + Math.min(1.3, Math.hypot(v.x, v.z) * .4) * (1 - .8 * d.big); }
        }
        moving = true; dummy.position.copy(p);
        if (d.rest) { const k = 1 - (1 - d.flat) ** 2; dummy.rotation.set(0, d.a, 0); dummy.scale.set(1 + (d.w - 1) * k, 1 - .7 * k, 1 + (d.w * d.long - 1) * k).multiplyScalar(d.s); }
        else { const k = 1 + Math.min(1.1, v.length() * .2); dummy.quaternion.setFromUnitVectors(UP, dir.copy(v).normalize()); dummy.scale.set(d.s / Math.sqrt(k), d.s * k, d.s / Math.sqrt(k)); }
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      if (moving) mesh.instanceMatrix.needsUpdate = true; return moving;
    },
    clear() { list.length = next = mesh.count = 0; },
  };
}
