// 环境光和模型数据打包成 JSON：公开链接不提供 .hdr / .bin 文件，解开后放进 three 的缓存照常加载
import { Cache } from 'three';

Cache.enabled = true;
export const ready = fetch('assets/pack.json').then(r => r.json()).then(pack => {
  for (const url in pack) Cache.add(`file:${url}`, Uint8Array.from(atob(pack[url]), c => c.charCodeAt(0)).buffer);
}).catch(e => console.error('素材包加载失败', e));
