/* 数据访问、玩家存档与成长计算 */
const G = window.GAME_DATA;

const QUALITY = {
  blue: { name: '蓝', cls: 'quality-blue', tier: 1 },
  purple: { name: '紫', cls: 'quality-purple', tier: 2 },
  red: { name: '红', cls: 'quality-red', tier: 3 },
  diamond: { name: '暗金', cls: 'quality-diamond', tier: 4 },
};
const ROLES = {
  '战士': { icon: '战', counters: '射手', weakTo: '谋士', desc: '近战肉盾，克射手，被谋士克' },
  '射手': { icon: '射', counters: '谋士', weakTo: '战士', desc: '远程输出，克谋士，被战士克' },
  '谋士': { icon: '谋', counters: '战士', weakTo: '射手', desc: '谋略施法，克战士，被射手克' },
};
const COUNTER_HI = 1.35, COUNTER_LO = 0.78;
const MAX_LEVEL = 12;
const TEAM_MAX = 5;
const LEVEL_UNLOCK_SKILL2 = 3;
/* 经济与体力常量 */
const START_COINS = 700, START_GRAIN = 120, TOKEN_MAX = 100;
const REFILL_GRAIN = 30, REFILL_TOKENS = 15;
const ELITE_ENEMY_MULT = 1.38, ELITE_REWARD_MULT = 2.6;
const ELITE_FIRST_BONUS_GOLD = 1.0; // 精英首通额外铜钱 = 章节铜钱奖励 × 该系数
const DUP_HERO_REFUND = 60;
const RECRUIT_SINGLE_COST = 100, RECRUIT_TEN_COST = 900, RECRUIT_DUP_REFUND = 40;
const RECRUIT_TARGET_COST = { blue: 150, purple: 350, red: 800, diamond: 1600 };
const TARGET_COST_TEXT = '蓝 150 / 紫 350 / 红 800 / 暗金 1,600';

/* HTML 转义：所有拼入 innerHTML 的动态文本（尤其是玩家名）必须先经过此函数 */
function escHTML(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
/* 好汉头像 <img> 的 onerror 兜底属性：Q 版立绘缺失时退回 3D 头像 */
function heroImgAttr(h) {
  return h && h.q ? ` onerror="this.onerror=null;this.src='assets/heroes/${h.id}.webp'"` : '';
}
function toInt(v, def, min = 0, max = 1e12) {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, Math.floor(n)));
}
function cleanPlayerName(v) {
  const s = String(v == null ? '' : v).replace(/[\u0000-\u001f<>"'`&]/g, '').replace(/\s+/g, ' ').trim().slice(0, 8);
  return s || '梁山好汉';
}

const DB = {
  heroes: G.heroes,
  byId: Object.fromEntries(G.heroes.map(h => [h.id, h])),
  byRank: Object.fromEntries(G.heroes.map(h => [h.rank, h])),
  chapters: G.chapters,
  chapterById: Object.fromEntries(G.chapters.map(c => [c.id, c])),
  bosses: G.bosses,
  bonds: G.bonds,
  hero(id) { return this.byId[id]; },
  qualityOf(h) { return QUALITY[h.quality] || QUALITY.blue; },
  /** 等级加成后的属性 */
  stats(h, level = 1) {
    const l = Math.max(1, Math.min(MAX_LEVEL, level)) - 1;
    return {
      hp: Math.round(h.hp * (1 + 0.09 * l)),
      atk: Math.round(h.atk * (1 + 0.07 * l)),
      move: h.move, range: h.range,
    };
  },
  levelCost(h, level) {
    // 从 level 升到 level+1 所需铜钱
    return h.levelCoin + (level - 1) * h.levelStep;
  },
  teamPower(team) {
    if (!Save.data) return 0;
    let total = 0;
    for (const id of team) {
      const h = this.hero(id); if (!h) continue;
      const lv = Save.levelOf(id); const s = this.stats(h, lv);
      total += Math.round(s.hp * 0.35 + s.atk * 4.2);
    }
    return total;
  },
};

const SAVE_VERSION = 1;
const Save = {
  KEY: 'shuihu-remake-v1',
  data: null,
  today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },
  defaults(name = '') {
    const roster = {};
    for (const h of G.heroes) if (h.ownedAtStart) roster[h.id] = { level: 1 };
    const team = G.heroes.filter(h => h.ownedAtStart).slice(0, TEAM_MAX).map(h => h.id);
    const progress = {};
    for (const c of G.chapters) progress[c.id] = { normal: false, elite: false };
    return {
      v: SAVE_VERSION, name: cleanPlayerName(name), coins: START_COINS, grain: START_GRAIN, tokens: TOKEN_MAX,
      team, roster, progress, lastTokenDate: this.today(),
      music: true, sfx: true, helpSeen: false, createdAt: Date.now(),
    };
  },
  has() { try { return !!localStorage.getItem(this.KEY); } catch (e) { return false; } },
  migrate(parsed) {
    // 版本迁移入口：当前仅有 v1；未来版本在此按 parsed.v 逐级升级
    parsed.v = toInt(parsed.v, SAVE_VERSION, 1, 99);
    return parsed;
  },
  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) { this.data = null; return null; }
      let parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad save');
      parsed = this.migrate(parsed);
      const def = this.defaults();
      const d = this.data = def;
      d.v = SAVE_VERSION;
      d.name = cleanPlayerName(parsed.name);
      d.coins = toInt(parsed.coins, def.coins, 0, 99999999);
      d.grain = toInt(parsed.grain, def.grain, 0, 99999999);
      d.tokens = toInt(parsed.tokens, def.tokens, 0, TOKEN_MAX);
      // 名册：剔除未知好汉与非法等级
      const roster = {};
      const srcR = parsed.roster && typeof parsed.roster === 'object' && !Array.isArray(parsed.roster) ? parsed.roster : {};
      for (const id of Object.keys(srcR)) {
        if (!DB.byId[id]) continue;
        const rv = srcR[id] && typeof srcR[id] === 'object' ? srcR[id] : {};
        roster[id] = { level: toInt(rv.level, 1, 1, MAX_LEVEL) };
      }
      if (!Object.keys(roster).length) for (const h of G.heroes) if (h.ownedAtStart) roster[h.id] = { level: 1 };
      d.roster = roster;
      // 上阵队列：去重、只保留已拥有、截断至 TEAM_MAX；为空时自动回填
      const seen = new Set(); const team = [];
      for (const id of Array.isArray(parsed.team) ? parsed.team : []) {
        if (typeof id !== 'string' || seen.has(id) || !roster[id]) continue;
        seen.add(id); team.push(id);
        if (team.length >= TEAM_MAX) break;
      }
      if (!team.length) {
        const pref = G.heroes.filter(h => h.ownedAtStart && roster[h.id]).map(h => h.id);
        const rest = Object.keys(roster).filter(id => !pref.includes(id));
        for (const id of pref.concat(rest)) { if (team.length >= TEAM_MAX) break; team.push(id); }
      }
      d.team = team;
      // 章节进度
      d.progress = {};
      const srcP = parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {};
      for (const c of G.chapters) {
        const p = srcP[c.id] && typeof srcP[c.id] === 'object' ? srcP[c.id] : {};
        d.progress[c.id] = { normal: !!p.normal, elite: !!p.elite };
      }
      d.lastTokenDate = typeof parsed.lastTokenDate === 'string' ? parsed.lastTokenDate : this.today();
      d.music = parsed.music !== false;
      d.sfx = parsed.sfx !== false;
      d.helpSeen = !!parsed.helpSeen;
      d.createdAt = toInt(parsed.createdAt, Date.now(), 0, 9e15);
      this.dailyReset();
      return d;
    } catch (e) { this.data = null; return null; }
  },
  start(name) {
    this.data = this.defaults(cleanPlayerName(name));
    this.save();
    return this.data;
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { /* 存不了也不拦 */ } },
  reset() { try { localStorage.removeItem(this.KEY); } catch (e) {} this.data = null; },
  dailyReset() {
    if (!this.data) return false;
    if (this.data.lastTokenDate !== this.today()) {
      this.data.lastTokenDate = this.today();
      this.data.tokens = TOKEN_MAX;
      this.save();
      return true;
    }
    return false;
  },
  levelOf(id) { return (this.data && this.data.roster[id] && this.data.roster[id].level) || 1; },
  owns(id) { return !!(this.data && this.data.roster[id]); },
  grantHero(id) {
    if (!this.data || this.data.roster[id]) return false;
    this.data.roster[id] = { level: 1 };
    if (this.data.team.length < TEAM_MAX) this.data.team.push(id);
    this.save();
    return true;
  },
  addCurrency(k, n) { this.data[k] = Math.max(0, (this.data[k] || 0) + n); this.save(); },
  spend(k, n) {
    if (!this.data || (this.data[k] || 0) < n) return false;
    this.data[k] -= n; this.save(); return true;
  },
  inTeam(id) { return this.data.team.includes(id); },
  toggleTeam(id) {
    const t = this.data.team;
    const i = t.indexOf(id);
    if (i >= 0) { if (t.length <= 1) return { ok: false, msg: '至少保留一位好汉上阵' }; t.splice(i, 1); this.save(); return { ok: true, action: 'removed' }; }
    if (!this.owns(id)) return { ok: false, msg: '尚未招募这位好汉' };
    if (t.length >= TEAM_MAX) return { ok: false, msg: `上阵已满 ${TEAM_MAX} 人，先下阵一位` };
    t.push(id); this.save(); return { ok: true, action: 'added' };
  },
  /** 当前上阵队列（按等级与数据计算好） */
  teamHeroes() {
    return this.data.team.map(id => {
      const h = DB.hero(id); const level = this.levelOf(id);
      return { hero: h, level, stats: DB.stats(h, level) };
    });
  },
  chapterUnlocked(id) {
    if (id === 1) return true;
    const prev = this.data.progress[id - 1];
    return !!(prev && prev.normal);
  },
  chapterCleared(id) { const p = this.data.progress[id]; return !!(p && (p.normal || p.elite)); },
  nextChapterId() {
    for (const c of G.chapters) if (!this.data.progress[c.id].normal) return c.id;
    return null;
  },
};

function fmtNum(n) { return (n || 0).toLocaleString('zh-CN'); }
