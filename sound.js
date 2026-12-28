// 两层声音，颗粒全部切自真实录音：脆壳 = 咬碎薯片，揉捏 = 揉湿面团
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const clamp = v => Math.max(-1, Math.min(1, v));

let ctx, out, dry, wet, dull, buffer, map, nextWet = 0;
Promise.all([
  fetch('sounds/squeeze.wav', { priority: 'low' }).then(r => r.arrayBuffer()).then(b => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b)),
  fetch('sounds/squeeze.json').then(r => r.json()),
]).then(([b, m]) => { buffer = b; map = m; }).catch(e => console.error('音效加载失败', e));

export function unlock() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    out = ctx.createGain(); out.gain.value = 1;
    dry = ctx.createGain(); dry.gain.value = 1.9; wet = ctx.createGain(); wet.gain.value = 0; dull = ctx.createGain(); dull.gain.value = 1.2;
    const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 5000; air.gain.value = 2;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0; limit.release.value = .05;
    dry.connect(air).connect(out); wet.connect(out); dull.connect(out); out.connect(limit).connect(ctx.destination);
  }
  if (ctx.state !== 'running') ctx.resume();
}

function grain(bus, kind, gain, rate, delay, pan) {
  if (!ctx || !buffer) return;
  const [at, len] = pick(map[kind]), src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
  src.buffer = buffer; src.playbackRate.value = rate; g.gain.value = gain; p.pan.value = clamp(pan);
  src.connect(g).connect(p).connect(bus);
  src.start(ctx.currentTime + delay, at, len);
}

// 咬下薯片的「咔嚓」：一声脆断，紧跟一簇薄片碎开，最后掉几粒渣
export function snap(v, pan) {
  grain(dry, 'crack', .9 * v, rand(.92, 1.08), 0, pan);
  grain(dry, 'crunch', 1.1 * v, rand(.92, 1.1), rand(.006, .018), pan);
  if (v > .5) grain(dry, 'crunch', .6 * v, rand(.95, 1.15), rand(.07, .12), pan);
  const n = Math.round(7 * v);
  for (let i = 0; i < n; i++) { const t = Math.pow(Math.random(), 1.4); grain(dry, 'tick', (.45 - .3 * t) * v * rand(.5, 1.2), rand(.95, 1.25), .04 + t * .26, pan + rand(-.25, .25)); }
}
export function crackle(n, v, pan) {
  if (n > 2 && Math.random() < .6) grain(dry, 'crunch', rand(.4, .85) * v, rand(.95, 1.15), rand(0, .02), pan);
  for (let i = 0; i < n; i++)
    grain(dry, Math.random() < .4 ? 'crack' : 'tick', (.15 + Math.pow(Math.random(), 2) * .6) * v, rand(.95, 1.25), rand(0, .07), pan + rand(-.25, .25));
}
// 稠馅揉在一起：长颗粒互相叠着连续铺开，只让音量跟着手的快慢走，不会一抽一抽
export function knead(v, pan) {
  if (!ctx) return;
  wet.gain.setTargetAtTime(v < .02 ? 0 : .35 + 1.5 * v, ctx.currentTime, v < .02 ? .12 : .07);
  if (v < .02 || ctx.currentTime < nextWet) return;
  nextWet = ctx.currentTime + rand(.24, .36);
  grain(wet, 'knead', .75, rand(.82, 1.02), 0, pan * .6);
}
export function press(v, pan) { if (v > .05) grain(dull, 'press', v, rand(.82, 1), 0, pan); }
export function splash(v, pan) { grain(dry, 'splash', .55 * v, rand(.9, 1.2), 0, pan); }
