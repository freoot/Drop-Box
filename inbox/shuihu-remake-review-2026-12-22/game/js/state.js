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
      v: 1, name: name || '梁山好汉', coins: 1800, grain: 120, tokens: 100,
      team, roster, progress, lastTokenDate: this.today(),
      music: true, sfx: true, helpSeen: false, createdAt: Date.now(),
    };
  },
  has() { try { return !!localStorage.getItem(this.KEY); } catch (e) { return false; } },
  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) { this.data = null; return null; }
      const parsed = JSON.parse(raw);
      const def = this.defaults(parsed.name);
      this.data = Object.assign(def, parsed, { roster: Object.assign({}, parsed.roster || {}) });
      // 修正缺失章节进度
      for (const c of G.chapters) if (!this.data.progress[c.id]) this.data.progress[c.id] = { normal: false, elite: false };
      this.data.team = (this.data.team || []).filter(id => this.data.roster[id]);
      this.dailyReset();
      return this.data;
    } catch (e) { this.data = null; return null; }
  },
  start(name) {
    this.data = this.defaults((name || '').trim().slice(0, 8) || '梁山好汉');
    this.save();
    return this.data;
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { /* 存不了也不拦 */ } },
  reset() { try { localStorage.removeItem(this.KEY); } catch (e) {} this.data = null; },
  dailyReset() {
    if (!this.data) return false;
    if (this.data.lastTokenDate !== this.today()) {
      this.data.lastTokenDate = this.today();
      this.data.tokens = 100;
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

/* 生成占位用的渐变头像（当图片缺失时的兜底） */
function heroAvatarHTML(h, cls = '') {
  const img = h.q ? `assets/q/${h.q}.webp` : `assets/heroes/${h.id}.webp`;
  return `<img src="${img}" alt="${h.name}" class="${cls}" loading="lazy" onerror="this.onerror=null;this.src='assets/heroes/${h.id}.webp'">`;
}
function fmtNum(n) { return (n || 0).toLocaleString('zh-CN'); }
