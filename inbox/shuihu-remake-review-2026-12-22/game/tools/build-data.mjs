import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

const SRC = process.argv[2];
const OUT = process.argv[3];
const ctx = { window: {} };
vm.createContext(ctx);
for (const f of ['data/shuihu.js', 'data/journey.js', 'data/hero-stories.js']) {
  vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
}
const D = ctx.window.SHUIHU_DATA;
const J = ctx.window.SHUIHU_JOURNEY;
const S = ctx.window.SHUIHU_STORIES || {};

const QMAP = { 1:'songjiang', 3:'wuyong', 4:'gongsunsheng', 6:'linchong', 9:'huarong', 13:'luzhishen',
  14:'wusong', 22:'likui', 30:'zhangshun', 36:'yanqing', 37:'zhuwu', 59:'husanniang' };

// B-01：原始数据缺少 shape 的非 Q 将群攻/贯穿/灼烧技能按类型补齐默认范围
const shapeFor = (e) => e.shape || (e.type === 'cleave' || e.type === 'burn' ? 'square9' : e.type === 'pierce' ? 'line' : 'single');
// B-15：升级费用按品质正向递增（蓝 < 紫 < 红 < 暗金），不再按座次
const LEVEL_COSTS = { blue: [80, 30], purple: [110, 36], red: [150, 42], diamond: [200, 50] };
// R2-04：补全范围的群攻/贯穿技能补上溅射衰减（九宫 0.65 / 灼烧 0.60 / 横排 0.72）
const splashFor = (e, shape) => {
  if (e.shape && e.shape !== 'single') return e.splash || 1;
  if (shape === 'square9') return e.type === 'burn' ? 0.60 : 0.65;
  if (shape === 'line') return 0.72;
  return e.splash || 1;
};
// R2-02：单局粮草产出回调，确保折算军令严格低于本关消耗
const CHAPTER_GRAIN = { 1: 2, 2: 2, 3: 2, 4: 3, 5: 3, 6: 3 };
// R2-03：羁绊倍率温和下调，开场压血线但不清屏（与描述文案严格一致）
const BOND_OVERRIDE = {
  'bond-brotherhood': { ratio: 0.15, description: '宋江、吴用、花荣同队；开场对敌方全体造成全队攻击总和的 15% 伤害。' },
  'bond-righteous': { ratio: 0.27, description: '宋江与李逵同队；开场压制敌方最前排一名敌人，造成全队攻击总和的 27% 伤害。' },
  'bond-shaolin': { ratio: 0.30, description: '林冲与鲁智深同队；开场各击一名敌人，每击造成全队攻击总和的 30% 伤害。' },
  'bond-marksmen': { ratio: 0.30, description: '花荣与张清同队；开场远射，每击造成全队攻击总和的 30% 伤害。' },
  'bond-sisters': { ratio: 0.16, description: '扈三娘、顾大嫂、孙二娘同队；开场扰乱全体敌人并造成 16% 全队攻击总和的伤害。' },
};

const slimSkill = (s) => {
  const shape = shapeFor(s.effect);
  return {
    name: s.name, target: s.target, range: s.range, description: s.description,
    e: { type: s.effect.type, mult: s.effect.multiplier, shape,
         splash: splashFor(s.effect, shape), status: s.effect.status || '', dur: s.effect.duration || 0,
         heal: s.effect.healRatio || 0, shield: s.effect.shieldRatio || 0 },
  };
};

const heroes = D.heroes.map(h => ({
  id: h.id, rank: h.rank, name: h.name, epithet: h.epithet, star: h.star, role: h.role,
  quality: h.quality, hp: h.hp, atk: h.atk, move: h.move, range: h.range, color: h.color,
  bio: h.bio, story: S[h.id] ? { title: S[h.id].title, text: S[h.id].text } : null,
  q: QMAP[h.rank] || null,
  passive: { name: h.passive.name, code: h.passive.code, desc: h.passive.description,
             trigger: h.passive.trigger, ...h.passive },
  skills: h.skills.map(slimSkill),
  ownedAtStart: !!h.ownedAtStart,
  levelCoin: (LEVEL_COSTS[h.quality] || LEVEL_COSTS.blue)[0],
  levelStep: (LEVEL_COSTS[h.quality] || LEVEL_COSTS.blue)[1],
}));

const bosses = {};
for (const b of D.bosses) {
  bosses[b.id] = { id: b.id, name: b.name, epithet: b.epithet, role: b.role, hp: b.hp, atk: b.atk,
    move: b.move, range: b.range, mechanic: b.mechanic, mechanicName: b.mechanicName,
    mechanicDesc: b.mechanicDescription, skill: b.skill, reward: b.reward };
}

const chapters = D.chapters.map((c, i) => {
  const j = J.find(x => x.id === c.id) || {};
  return { id: c.id, name: c.name, title: c.title, brief: c.brief, terrain: c.terrain,
    enemyName: c.enemyName, bossId: c.bossId, reward: { gold: c.reward.gold, grain: CHAPTER_GRAIN[c.id] != null ? CHAPTER_GRAIN[c.id] : c.reward.grain },
    rewardHeroRank: c.rewardHeroRank, place: j.place, year: j.year, season: j.season,
    hook: j.hook, goal: j.goal, next: j.next, weather: j.weather,
    x: j.x, y: j.y, lead: j.lead, beats: j.beats || [] };
});

const bonds = D.bonds.map(b => BOND_OVERRIDE[b.id] ? { ...b, ...BOND_OVERRIDE[b.id] } : b);
const out = { heroes, bosses, chapters, bonds };
const js = '/* Generated from the original shuihu-game data. 108 heroes, 6 chapters, 4 bosses, 5 bonds. */\nwindow.GAME_DATA = ' + JSON.stringify(out) + ';\n';
fs.writeFileSync(OUT, js);
console.log('heroes', heroes.length, 'chapters', chapters.length, 'bosses', Object.keys(bosses).length, 'size', Math.round(js.length/1024), 'KB');
console.log('q heroes', heroes.filter(h=>h.q).map(h=>h.rank+h.name).join(' '));
console.log('beats ch1 sample', JSON.stringify(chapters[0].beats.slice(0,2)));
