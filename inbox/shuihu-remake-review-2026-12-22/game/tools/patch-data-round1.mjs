/* 第一轮审核数据修订（幂等）：作用于 data/game-data.js
   1) B-01：非 Q 将缺失 shape 的 cleave/burn 群攻补为 square9（目标周围一格），pierce 补为 line（同横排贯穿）
   2) B-15：升级费用按品质正向递增（蓝 < 紫 < 红 < 暗金）
   用法：node tools/patch-data-round1.mjs [data/game-data.js] */
import fs from 'node:fs';
import vm from 'node:vm';
const FILE = process.argv[2] || 'data/game-data.js';
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(FILE, 'utf8'), ctx);
const G = ctx.window.GAME_DATA;

export const LEVEL_COSTS = { blue: [80, 30], purple: [110, 36], red: [150, 42], diamond: [200, 50] };
export function shapeFor(e) {
  if (e.shape && e.shape !== 'single') return e.shape;
  if (e.type === 'cleave' || e.type === 'burn') return 'square9';
  if (e.type === 'pierce') return 'line';
  return e.shape || 'single';
}

let fixedShape = 0;
for (const h of G.heroes) {
  for (const s of h.skills) {
    const ns = shapeFor(s.e);
    if (ns !== s.e.shape) { s.e.shape = ns; fixedShape++; }
  }
  const [coin, step] = LEVEL_COSTS[h.quality] || LEVEL_COSTS.blue;
  h.levelCoin = coin; h.levelStep = step;
}
const js = '/* Generated from the original shuihu-game data. 108 heroes, 6 chapters, 4 bosses, 5 bonds. */\nwindow.GAME_DATA = ' + JSON.stringify(G) + ';\n';
fs.writeFileSync(FILE, js);
console.log('patched', FILE, 'shapes', fixedShape, 'size', Math.round(js.length / 1024), 'KB');
