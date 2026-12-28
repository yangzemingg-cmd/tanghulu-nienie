// 模型数据打包成 JSON：公开链接不提供 .bin 文件，解开后放进 three 的缓存照常加载
import { Cache, DefaultLoadingManager as loading } from 'three';

Cache.enabled = true;
// 贴图、环境光、碗和杯子全部就位；等的时候开场图一直在，某个文件卡死才不再等
export const loaded = new Promise(done => { loading.onLoad = done; setTimeout(done, 90000); });
let most = 0; loading.onProgress = (_, n, all) => { most = Math.max(most, Math.min(99, Math.floor(n / all * 100))); document.getElementById('pct').textContent = `装袋 ${most}%`; };
loading.itemStart('pack');
export const ready = fetch('assets/pack.json').then(r => r.json()).then(pack => {
  for (const url in pack) Cache.add(`file:${url}`, Uint8Array.from(atob(pack[url]), c => c.charCodeAt(0)).buffer);
}).catch(e => console.error('素材包加载失败', e));
ready.then(() => setTimeout(() => loading.itemEnd('pack')));
