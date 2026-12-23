/* 第一/二轮审核数据修订（幂等）：作用于 data/game-data.js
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
// R2-04：为补全范围的群攻技能补上溅射衰减
export const splashFor = (e) => {
  if (e.splash && e.splash !== 1) return e.splash;
  if (e.shape === 'square9') return e.type === 'burn' ? 0.60 : 0.65;
  if (e.shape === 'line') return 0.72;
  return e.splash || 1;
};
// R2-02：单局粮草产出回调
export const CHAPTER_GRAIN = { 1: 2, 2: 2, 3: 2, 4: 3, 5: 3, 6: 3 };
// R2-03：羁绊倍率温和下调（与描述文案严格一致）
export const BOND_OVERRIDE = {
  'bond-brotherhood': { ratio: 0.15, description: '宋江、吴用、花荣同队；开场对敌方全体造成全队攻击总和的 15% 伤害。' },
  'bond-righteous': { ratio: 0.27, description: '宋江与李逵同队；开场压制敌方最前排一名敌人，造成全队攻击总和的 27% 伤害。' },
  'bond-shaolin': { ratio: 0.30, description: '林冲与鲁智深同队；开场各击一名敌人，每击造成全队攻击总和的 30% 伤害。' },
  'bond-marksmen': { ratio: 0.30, description: '花荣与张清同队；开场远射，每击造成全队攻击总和的 30% 伤害。' },
  'bond-sisters': { ratio: 0.16, description: '扈三娘、顾大嫂、孙二娘同队；开场扰乱全体敌人并造成 16% 全队攻击总和的伤害。' },
};
export function shapeFor(e) {
  if (e.shape && e.shape !== 'single') return e.shape;
  if (e.type === 'cleave' || e.type === 'burn') return 'square9';
  if (e.type === 'pierce') return 'line';
  return e.shape || 'single';
}

let fixedShape = 0, fixedSplash = 0;
for (const h of G.heroes) {
  for (const s of h.skills) {
    const ns = shapeFor(s.e);
    if (ns !== s.e.shape) { s.e.shape = ns; fixedShape++; }
    const nsp = splashFor(s.e);
    if (nsp !== s.e.splash) { s.e.splash = nsp; fixedSplash++; }
  }
  const [coin, step] = LEVEL_COSTS[h.quality] || LEVEL_COSTS.blue;
  h.levelCoin = coin; h.levelStep = step;
}
for (const b of G.bonds) {
  const o = BOND_OVERRIDE[b.id];
  if (o) { b.ratio = o.ratio; b.description = o.description; }
}
for (const c of G.chapters) {
  if (CHAPTER_GRAIN[c.id] != null) c.reward.grain = CHAPTER_GRAIN[c.id];
}
const js = '/* Generated from the original shuihu-game data. 108 heroes, 6 chapters, 4 bosses, 5 bonds. */\nwindow.GAME_DATA = ' + JSON.stringify(G) + ';\n';
fs.writeFileSync(FILE, js);
console.log('patched', FILE, 'shapes', fixedShape, 'splash', fixedSplash, 'size', Math.round(js.length / 1024), 'KB');
