// 震动手感：糖壳碎 = 短促颗粒感，揉捏 = 又轻又密的绵软感
const root = document.head, apple = !navigator.vibrate && navigator.maxTouchPoints > 0;
let busy = 0;

function buzz(pattern, force) {
  const now = performance.now();
  if ((now < busy && !force) || navigator.userActivation?.hasBeenActive === false) return;
  busy = now + pattern.reduce((a, b) => a + b, 0) + 10;
  if (navigator.vibrate) navigator.vibrate(pattern);
  else if (apple) {                              // iPhone 网页没有震动接口，借系统开关的触感代替
    const l = document.createElement('label'), i = document.createElement('input');
    l.style.display = 'none'; i.type = 'checkbox'; i.setAttribute('switch', ''); l.append(i); root.append(l); l.click(); l.remove();
    busy = now + 55;
  }
}
export function crack(v) { buzz([Math.round(16 + 16 * v), 18, 12, 24, 10], true); }
export function crumble(n, v) { buzz(Array.from({ length: Math.min(5, n * 2 - 1) }, (_, i) => i % 2 ? 14 + Math.random() * 22 | 0 : 9 + 7 * v | 0)); }
export function knead(v) { if (v > .12) buzz([8, Math.round(60 - 28 * v)]); }
export function tick() { buzz([10]); }
