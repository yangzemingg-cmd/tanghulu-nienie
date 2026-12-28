// 糖衣山楂材质：透明糖衣 + 果皮 + 裂缝 + 果肉，全部在着色器里逐像素计算
import * as THREE from 'three';

export const candyUniforms = { uCam: { value: new THREE.Vector3() } };
export const candy = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .4, clearcoat: 1, clearcoatRoughness: .03, ior: 1.5 });
candy.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, candyUniforms);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 rest, flow; attribute vec4 state; varying vec3 vPat, vON, vOP; varying vec4 vS;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPat = rest - flow; vS = state; vON = normal; vOP = position;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vPat, vON, vOP; varying vec4 vS; uniform vec3 uCam; uniform mat3 normalMatrix;
float gShell, gRough, gWet, gWarm; vec3 gCoat, gBase;
vec3 hash3(vec3 p){ p = fract((p + 50.) * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
vec4 noiseD(vec3 p){                                   // 值噪声，yzw 为解析梯度
  vec3 i = floor(p), f = p - i, u = f*f*(3.-2.*f), du = 6.*f*(1.-f); vec4 r = vec4(0.);
  for (int k = 0; k < 8; k++) { vec3 o = vec3(k&1, (k>>1)&1, (k>>2)&1), w = mix(1.-u, u, o), d = (o*2.-1.)*du; float h = hash3(i+o).x;
    r += h * vec4(w.x*w.y*w.z, d.x*w.y*w.z, w.x*d.y*w.z, w.x*w.y*d.z); } return r; }
// 三维 Voronoi：e = 到裂缝的距离，m = 裂缝朝向，id/id2 = 相邻两块
void shard(vec3 x, out float e, out vec3 m, out vec3 id, out vec3 id2){
  vec3 n = floor(x), f = x - n, r1 = vec3(0.), r2 = vec3(1.); float d1 = 9., d2 = 9.; id = id2 = n;
  for (int q = 0; q < 27; q++) {                        // 从自己这格查起，够不着的邻格直接跳过
    int k = (q + 13) % 27; vec3 g = vec3(k%3, (k/3)%3, k/9) - 1., far = max(vec3(0.), max(g - f, f - g - 1.)); if (dot(far, far) > d2) continue;
    vec3 r = g + hash3(n + g) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; r2 = r1; id2 = id; d1 = d; r1 = r; id = n + g; }
    else if (d < d2) { d2 = d; r2 = r; id2 = n + g; }
  }
  m = normalize(r2 - r1); e = dot(.5 * (r1 + r2), m);
}
float speck(vec3 q, float keep, float r0, float r1, out float rim){      // 每格至多一个小圆点
  vec3 i = floor(q), h = hash3(i + 7.); float d = length(q - i - .25 - .5 * h), r = mix(r0, r1, h.y) * step(hash3(i + 19.).x, keep), a = fwidth(d) + .02;
  rim = r > 0. ? smoothstep(a * 1.5, 0., abs(d - r * .8)) : 0.; return r > 0. ? 1. - smoothstep(r - a, r + a, d) : 0.; }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
{
  float D = vS.x, K = vS.y, px = clamp(length(fwidth(vPat)) * .6, .0006, .02);
  vec3 N = normalize(vON), W = normalize(uCam - vOP); float nv = max(dot(N, W), .12);
  vec3 p = vPat + .018 * sin(vPat.yzx * 17.) + .007 * sin(vPat.zxy * 43.);
  float e1 = 9., e2 = 9.; vec3 m1 = vec3(0., 1., 0.), m2 = m1, a1 = vec3(0.), b1 = a1, a2 = a1, b2 = a1;
  if (D > .02) shard(p * 4.3, e1, m1, a1, b1); if (D > .95) shard(p * 9.4 + 9., e2, m2, a2, b2); e1 /= 4.3; e2 /= 9.4;
  float t1 = .02 + .30 * hash3(a1 + b1 + 80.).x, t2 = .95 + 1.2 * hash3(a2 + b2 + 80.).y;       // 每条缝有自己的断裂点
  vec3 h1 = hash3(a1 + 80.), h2 = hash3(a2 + 80.);
  float o1 = smoothstep(t1, t1 + .12, D), o2 = smoothstep(t2, t2 + .14, D);
  float s1 = D > t1 ? e1 + .008 * (1. - o1) - min(max(D - t1, 0.) * .046, .058) : 1.;
  float s2 = D > t2 ? e2 + .007 * (1. - o2) - min(max(D - t2, 0.) * .024, .024) : 1.;
  float keep = step(.70, h2.y), loss = 2.35 + 2.2 * h2.z + keep * 9., s = min(s1, s2);        // 一部分碎片始终嵌在泥里
  s -= .12 * smoothstep(loss, loss + .7, D) + smoothstep(0., 1., K) * mix(.004 + .050 * h2.x, .012 * h2.x, keep);                          // 碎渣慢慢揉没
  gShell = smoothstep(-px * .5, px, s);
  vec3 m = s1 < s2 ? m1 : m2;

  vec4 n1 = noiseD(vPat * 2.1), n2 = noiseD(vPat * vec3(5., 5., 2.6) + 4.), n3 = noiseD(vPat * 21.);
  float thick = .35 + .75 * n2.x + (1. - vS.z) * .9;                                            // 糖衣厚薄不匀，果缝里积得厚
  vec3 slip = (W - N * dot(W, N)) / nv;                                                         // 视差：果皮在糖衣下面
  vec3 pm = vPat - slip * .018 * thick, ps = vPat - slip * .042 * thick;
  float r0, r1, dotS = speck(ps * 10.5, .62, .05, .17, r0), dotT = speck(ps * 19. + 3., .4, .06, .16, r1);
  vec3 skin = mix(vec3(.30, .004, .006), vec3(.62, .013, .008), smoothstep(.2, .8, n1.x));
  skin = mix(skin, vec3(.62, .055, .010), smoothstep(.62, .95, n1.x * .7 + n3.x * .3) * .5);
  skin = mix(skin, vec3(.60, .27, .12), max(dotS * .75, dotT * .45));
  skin *= mix(.82, 1.12, n3.x);
  float path = thick / nv;
  skin = skin * exp(-path * vec3(.10, .42, .62)) + vec3(.16, .018, .002) * (1. - exp(-path * .32));
  float br, bub = speck(pm * 15. + 11., .16, .05, .15, br);
  skin += vec3(.34, .13, .08) * br * .55 + bub * .02;
  float frost = smoothstep(.45, .8, n3.x) * smoothstep(.1, 1.2, D);                             // 裂开后的糖会发白
  skin = mix(skin, vec3(.68, .20, .16), frost * .22);
  float rim = (1. - smoothstep(0., .02, s)) * max(o1, o2);
  skin = mix(skin, vec3(.74, .115, .07), rim * .6);                                             // 糖壳断面透光

  float stain = smoothstep(.35, .8, n1.x * .45 + n2.x * .55);
  vec3 flesh = mix(vec3(.82, .71, .45), vec3(.78, .32, .18), stain * .38 * smoothstep(.5, 2., D) + .03);
  float pr, pulp = speck(vPat * 13. + 5., .5, .06, .2, pr);
  flesh = mix(flesh, vec3(.62, .07, .04), pulp * .6 * (1. - .4 * K));                                // 粘在果肉上的小糖渣、果皮屑
  float marble = .5 + .5 * sin(n2.x * 9. + n1.x * 7.);
  flesh = mix(flesh, mix(vec3(.88, .74, .50), vec3(.80, .24, .15), marble * marble * (1. - K * .6)), smoothstep(0., .6, K) * .85);
  float pit = clamp((1. - vS.w) / .62, 0., 1.), syrup = K * smoothstep(.12, .8, pit + (n2.x - .5) * .7);
  flesh = mix(flesh, vec3(.66, .15, .045), syrup * .62);                                          // 指印里积着化开的红糖浆
  vec4 n4 = K > .2 ? noiseD(vPat * vec3(44., 44., 30.)) : vec4(0.); float grain = smoothstep(.2, .9, K) * (1. - syrup * .7);
  float wetIn = smoothstep(.1, .8, K);                    // 揉开以后，红糖浆一缕缕化进泥里
#ifdef JAM                                              // 旁边的糖葫芦：一裂开，缝里就灌满糖浆
  wetIn = 1.;
#endif
  float soak = smoothstep(.22, .62, n2.x * .6 + n1.x * .4) * mix(.86, .55, K); soak = max(soak, .9 * smoothstep(.2, .75, pit)) * wetIn; syrup = max(syrup, soak);
  flesh = mix(flesh, mix(vec3(.58, .13, .018), vec3(.34, .045, .006), smoothstep(.4, .8, n2.x)), soak * .85);
  flesh *= mix(.86, 1.08, n3.x) * mix(1., .80 + .36 * n4.x, grain);
  vec3 L = normalize(vec3(-.5, .78, -.38));
  float wall = 1. - smoothstep(0., .034, -s);
#ifdef JAM
  wall *= 1. - smoothstep(.0, .45, K);                                                          // 揉开以后没有立着的碎片，也就没有投影
#endif
  flesh *= 1. - wall * (.34 + .4 * smoothstep(-.1, .8, dot(-m, L))) * (1. - K);                 // 碎片在果肉上的投影
  flesh = mix(flesh, vec3(.60, .16, .06), wall * .22 * (1. - K));

  vec3 tilt = (h1 - .5) * .34 * smoothstep(t1, t1 + .4, D) * o1 + (h2 - .5) * .5 * o2;
  vec3 bevel = m * rim * .85;
  gCoat = N + gShell * (tilt + bevel) - n2.yzw * vec3(1.,1.,.55) * .13 * gShell - n1.yzw * .035 - (1. - gShell) * (n3.yzw * .2 + n2.yzw * .3) - (1. - gShell) * m * wall * .35 * (1. - K);
  gBase = N + gShell * (tilt * .8 + bevel) - n3.yzw * mix(.17, .05, gShell) - (1. - gShell) * grain * (n4.yzw * .20 + n2.yzw * .12);
#ifdef JAM                                              // 爆出来的浆在泥面上汪成一滩：厚处深、边缘透，表面平滑反光
  float pool = smoothstep(.22, .62, vS.z - 1. + (n2.x - .5) * .5) * step(1.001, vS.z), deep = smoothstep(.4, 1.1, vS.z - 1. + (n2.x - .5) * .4);
  flesh = mix(flesh, mix(vec3(.50, .11, .012), vec3(.20, .024, .003), deep), pool * .92); gShell *= 1. - pool * .9; syrup = max(syrup, pool);
  vec3 sm = normalize(N - n2.yzw * .10); gCoat = mix(gCoat, sm, pool); gBase = mix(gBase, sm, pool);
#endif
  gRough = mix(mix(mix(.74, .25, syrup), mix(.62, .22, syrup), K), .42, gShell); gWet = syrup; gWarm = wetIn;
  float ao = mix(.38, 1., smoothstep(0., 1., max(min(vS.z, 1.), min(1., D * .5))));
  diffuseColor.rgb = mix(flesh, skin, gShell) * ao;
}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normalMatrix * gBase);')
    .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\nclearcoatNormal = normalize(normalMatrix * gCoat);')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= mix(mix(.07 + .8 * gWet, .22 + .7 * gWet, vS.y), 1., gShell); material.clearcoatF0 *= mix(1., 1.7, gShell); material.clearcoatRoughness = mix(mix(.36, .10, gWet), material.clearcoatRoughness, gShell);')
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat occ = vS.w * mix(.35, 1., max(min(vS.z, 1.), min(1., vS.x * .5))); reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ; clearcoatSpecularIndirect *= occ;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * mix(.07 + FILL * vS.y, .10, gShell);\ntotalEmissiveRadiance += vec3(.16, .055, .022) * (1. - gShell) * gWarm;');
};
export const jam = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .4, clearcoat: 1, clearcoatRoughness: .03, ior: 1.5 });
jam.defines.JAM = ''; jam.defines.FILL = '.16'; candy.defines.FILL = '0.'; jam.onBeforeCompile = candy.onBeforeCompile;
