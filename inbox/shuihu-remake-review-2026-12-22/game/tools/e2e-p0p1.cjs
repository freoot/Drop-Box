/* 第一轮审核 P0/P1 专项回归：XSS、结算 Esc、敌方回合退场、等级顶栏刷新、30 回合判负、方腊半血号令、史文恭标记、布局比例 */
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const OUT = process.env.SHOT_DIR || path.join(__dirname, 'evidence');
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`[p0p1] ${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) process.exitCode = 1;
}
async function waitFor(page, fn, timeout, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(fn)) return;
    await page.waitForTimeout(120);
  }
  throw new Error('waitFor timeout: ' + label);
}
const STRONG = `(() => {
  const d = Save.data;
  d.coins = 5000; d.grain = 500; d.tokens = 100;
  const TEAM = ['hero-006', 'hero-013', 'hero-014', 'hero-009', 'hero-003'];
  d.roster = {}; TEAM.forEach(id => d.roster[id] = { level: 10 });
  d.team = TEAM.slice();
  for (let i = 1; i <= 6; i++) d.progress[i] = { normal: i <= 5, elite: false };
  Save.save();
})()`;

(async () => {
  const b = await chromium.launch({ headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  /* ---------- A-01 玩家名 XSS ---------- */
  await page.fill('#name-input', '<img src=x onerror="window.__xss=1">');
  await page.click('#btn-start');
  await waitFor(page, () => document.querySelector('#screen-hub.active') !== null, 5000, 'hub');
  await page.waitForTimeout(300);
  const xss1 = await page.evaluate(() => ({ fired: !!window.__xss, img: !!document.querySelector('#screen-hub img[src="x"]'), name: Save.data.name, chip: document.querySelector('.user-chip') ? document.querySelector('.user-chip').innerText : '', html: document.querySelector('.user-chip') ? document.querySelector('.user-chip').innerHTML : '' }));
  check('A-01 标题取名 <img> 被清洗为纯文本、不执行', !xss1.fired && !xss1.img && !xss1.html.includes('<img') && !/[<>]/.test(xss1.name), JSON.stringify({ name: xss1.name, chip: xss1.chip }));

  // 伪造脏存档：name 含 HTML、roster/team 含未知好汉与越界等级
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('shuihu-remake-v1'));
    raw.name = '"><img src=x onerror="window.__xss=2">';
    raw.roster = { 'hero-001': { level: 99 }, evil: { level: 3 } };
    raw.team = ['hero-001', 'ghost', 'hero-001'];
    localStorage.setItem('shuihu-remake-v1', JSON.stringify(raw));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.click('#btn-continue');
  await waitFor(page, () => document.querySelector('#screen-hub.active') !== null, 5000, 'hub2');
  await page.waitForTimeout(250);
  const dirty = await page.evaluate(() => ({ fired: !!window.__xss, img: !!document.querySelector('#screen-hub img[src="x"]'), d: Save.data, chip: document.querySelector('.user-chip').innerText }));
  check('A-01 脏存档 name 不再执行、清理后按文本显示', !dirty.fired && !dirty.img && !/[<>"'&]/.test(dirty.d.name) && dirty.chip.includes(dirty.d.name), JSON.stringify({ name: dirty.d.name, chip: dirty.chip }));
  check('A-01/C-07 脏存档清洗：未知好汉剔除、等级钳制 12、队伍去重', Object.keys(dirty.d.roster).join(',') === 'hero-001' && dirty.d.roster['hero-001'].level === 12 && dirty.d.team.join(',') === 'hero-001', JSON.stringify({ roster: dirty.d.roster, team: dirty.d.team }));

  await page.evaluate(STRONG);

  /* ---------- C-06 剧情 Esc 取消不扣军令 ---------- */
  await page.evaluate(() => UI.go('journey', { select: 1, elite: false }));
  await page.waitForTimeout(400);
  await page.click('[data-go-story]');
  await waitFor(page, () => document.querySelector('#story-box') !== null, 3000, 'story');
  const tStory = await page.evaluate(() => Save.data.tokens);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const afterStoryEsc = await page.evaluate(() => ({ ov: document.querySelector('#overlay').classList.contains('show'), j: document.querySelector('#screen-journey.active') !== null, tokens: Save.data.tokens }));
  check('C-06 剧情按 Esc 关闭并返回地图、不扣军令', !afterStoryEsc.ov && afterStoryEsc.j && afterStoryEsc.tokens === tStory, JSON.stringify(afterStoryEsc));

  /* ---------- A-02 结算 Esc 不软锁 ---------- */
  await page.evaluate(() => UI.go('journey', { select: 1, elite: false }));
  await page.waitForTimeout(300);
  await page.click('[data-go-battle]');
  await waitFor(page, () => document.querySelector('#btn-start-battle') !== null, 4000, 'deploy');
  await page.click('#btn-start-battle');
  await page.waitForTimeout(250);
  await page.click('#bt-auto');
  for (let i = 0; i < 2; i++) { await page.click('#bt-speed'); await page.waitForTimeout(60); }
  await waitFor(page, () => document.querySelector('#overlay .result-card') !== null, 120000, 'result');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  const escResult = await page.evaluate(() => ({ ov: document.querySelector('#overlay').classList.contains('show'), card: !!document.querySelector('#overlay .result-card') }));
  check('A-02 结算弹窗按 Esc 不关闭、不软锁', escResult.ov && escResult.card, JSON.stringify(escResult));
  await page.click('#overlay [data-res="back"]');
  await waitFor(page, () => document.querySelector('#screen-journey.active') !== null, 3000, 'journey back');
  check('A-02 结算按钮可正常返回地图', true);

  /* ---------- C-06 确认框 Esc 取消 ---------- */
  await page.evaluate(() => UI.go('journey', { select: 2, elite: false }));
  await page.waitForTimeout(400);
  await page.click('[data-go-battle]');
  await waitFor(page, () => document.querySelector('#btn-start-battle') !== null, 4000, 'deploy2');
  await page.click('#bt-retreat');
  await page.waitForTimeout(250);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const retEsc = await page.evaluate(() => ({ ov: document.querySelector('#overlay').classList.contains('show'), battle: document.querySelector('#screen-battle.active') !== null }));
  check('C-06 撤退确认框按 Esc 取消并留在战斗', !retEsc.ov && retEsc.battle, JSON.stringify(retEsc));

  /* ---------- B-10 敌方回合中退场无报错 ---------- */
  await page.click('#btn-start-battle');
  await page.waitForTimeout(250);
  await page.click('#bt-auto');
  await page.click('#bt-speed'); await page.click('#bt-speed');
  await waitFor(page, () => { const st = Battle.getState(); return st && st.phase === 'enemy'; }, 20000, 'enemy phase');
  await page.evaluate(() => UI.go('hub'));
  await page.waitForTimeout(1800);
  const hubAlive = await page.evaluate(() => document.querySelector('#screen-hub.active') !== null && !document.querySelector('#overlay').classList.contains('show'));
  const errsBefore = errs.length;
  check('B-10 敌方回合中切走页面无残留弹窗/报错', hubAlive && errsBefore === 0, errs.slice(0, 3).join(' | '));

  /* ---------- C-07/D-02 名册升级顶栏铜钱实时刷新 ---------- */
  await page.evaluate(() => { Save.data.coins = 1000; Save.save(); UI.go('roster'); });
  await page.waitForTimeout(400);
  await page.click('#roster-grid .hero-card[data-hero="hero-006"]');
  await page.waitForTimeout(200);
  const beforeLv = await page.evaluate(() => ({ coins: Save.data.coins, lv: Save.data.roster['hero-006'].level, chip: document.querySelector('#screen-roster [data-res-chip="coins"]').innerText }));
  await page.click('#roster-detail [data-level]');
  await page.waitForTimeout(300);
  const afterLv = await page.evaluate(() => ({ coins: Save.data.coins, lv: Save.data.roster['hero-006'].level, chip: document.querySelector('#screen-roster [data-res-chip="coins"]').innerText }));
  check('B-12/D-02 名册升级后顶栏铜钱实时变化', beforeLv.chip.replace(/,/g, '') === '1000' && afterLv.lv === beforeLv.lv + 1 && afterLv.chip.replace(/,/g, '') === String(afterLv.coins) && afterLv.coins < 1000, `chip ${beforeLv.chip} → ${afterLv.chip}`);

  /* ---------- B-09 第 30 回合判负 ---------- */
  await page.evaluate(STRONG);
  await page.evaluate(() => UI.go('journey', { select: 1, elite: false }));
  await page.waitForTimeout(300);
  await page.click('[data-go-battle]');
  await waitFor(page, () => document.querySelector('#btn-start-battle') !== null, 4000, 'deploy3');
  await page.evaluate(() => { Battle.getState().round = 30; });
  await page.click('#btn-start-battle');
  await page.waitForTimeout(250);
  await page.click('#bt-auto');
  await page.click('#bt-speed'); await page.click('#bt-speed');
  await waitFor(page, () => document.querySelector('#overlay .result-card') !== null, 60000, 'cap result');
  const capRes = await page.evaluate(() => ({ seal: document.querySelector('#overlay .result-seal').innerText, sub: document.querySelector('#overlay .rs-sub').innerText }));
  check('B-09 超过 30 回合立即判负', capRes.seal === '败', capRes.sub);
  await page.click('#overlay [data-res="backJourney"]');
  await page.waitForTimeout(400);

  /* ---------- B-02 方腊普攻触发半血号令 ---------- */
  await page.evaluate(STRONG);
  await page.evaluate(() => UI.go('journey', { select: 6, elite: false }));
  await page.waitForTimeout(400);
  await page.click('[data-go-battle]');
  await waitFor(page, () => document.querySelector('#btn-start-battle') !== null, 4000, 'deploy6');
  const fangSetup = await page.evaluate(() => {
    const st = Battle.getState();
    const boss = st.units.find(u => u.side === 'enemy' && u.boss && u.mech === 'rally');
    const ally = st.units.find(u => u.side === 'ally' && u.uid === 'a0') || st.units.find(u => u.side === 'ally');
    if (!boss || !ally) return { ok: false };
    const free = (c, r) => c >= 0 && c < 8 && r >= 0 && r < 4 && !st.units.some(u => u.alive && u.col === c && u.row === r);
    const cand = [[boss.col - 1, boss.row], [boss.col, boss.row - 1], [boss.col, boss.row + 1], [boss.col + 1, boss.row]].find(([c, r]) => free(c, r));
    if (!cand) return { ok: false };
    ally.col = cand[0]; ally.row = cand[1];
    boss.hp = Math.round(boss.maxHp * 0.45);
    return { ok: true, boss: boss.name, bossHp: boss.hp, ally: ally.name };
  });
  await page.click('#btn-start-battle');
  await page.waitForTimeout(200);
  await page.click('#bt-auto');
  await page.click('#bt-speed'); await page.click('#bt-speed');
  let rallied = false;
  for (let i = 0; i < 60; i++) {
    const s = await page.evaluate(() => { const st = Battle.getState(); if (!st) return null; const boss = st.units.find(u => u.boss && u.mech === 'rally'); return boss ? { rallied: !!boss._rallied, shield: boss.shield, hp: boss.hp } : null; });
    if (s && s.rallied && s.shield > 0) { rallied = true; var rallyShield = s.shield; break; }
    await page.waitForTimeout(150);
  }
  check('B-02 方腊被普攻打到半血以下触发号令（获得护盾）', fangSetup.ok && rallied && rallyShield > 0, JSON.stringify({ setup: fangSetup, rallied, shield: typeof rallyShield !== 'undefined' ? rallyShield : null }));
  await page.evaluate(() => UI.go('hub'));
  await page.waitForTimeout(500);

  /* ---------- B-03 史文恭标记：移动清除 + AI 躲标 ---------- */
  await page.evaluate(STRONG);
  await page.evaluate(() => UI.go('journey', { select: 5, elite: false }));
  await page.waitForTimeout(400);
  await page.click('[data-go-battle]');
  await waitFor(page, () => document.querySelector('#btn-start-battle') !== null, 4000, 'deploy5');
  const markSetup = await page.evaluate(() => {
    const st = Battle.getState();
    const u = st.units.find(x => x.side === 'ally' && x.alive);
    u.statuses.mark = 1;
    st.marks.push({ uid: u.uid, c: u.col, r: u.row, round: st.round + 1 });
    return { uid: u.uid, c: u.col, r: u.row };
  });
  await page.click('#btn-start-battle');
  await page.waitForTimeout(200);
  await page.click('#bt-auto');
  await page.click('#bt-speed'); await page.click('#bt-speed');
  let markCleared = false, moved = false;
  for (let i = 0; i < 60; i++) {
    const s = await page.evaluate((uid) => { const st = Battle.getState(); if (!st) return null; const u = st.units.find(x => x.uid === uid); return u ? { mark: !!u.statuses.mark, c: u.col, r: u.row } : null; }, markSetup.uid);
    if (s && s.c !== markSetup.c || s && s.r !== markSetup.r) { moved = true; }
    if (s && !s.mark && moved) { markCleared = true; break; }
    await page.waitForTimeout(150);
  }
  check('B-03 被标记者 AI 走位躲开且标记清除', moved && markCleared, JSON.stringify({ setup: markSetup, moved, markCleared }));
  await page.evaluate(() => UI.go('hub'));
  await page.waitForTimeout(500);

  /* ---------- B-13 横屏 844×390 画布严格 16:9 ---------- */
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(250);
  await page.evaluate(() => UI.go('journey', { select: 1, elite: false }));
  await page.waitForTimeout(400);
  const landLayout = await page.evaluate(() => {
    const tb = document.querySelector('#screen-journey .topbar').getBoundingClientRect();
    const ph = document.querySelector('#screen-journey .page-head').getBoundingClientRect();
    return { topbarBottom: tb.bottom, pageHeadTop: ph.top, overlap: tb.bottom > ph.top + 0.5 };
  });
  check('B-14 横屏顶栏不再与页面标题重叠', !landLayout.overlap, JSON.stringify(landLayout));
  await page.click('[data-go-battle]');
  await waitFor(page, () => document.querySelector('#btn-start-battle') !== null, 4000, 'deploy-land');
  const ratio = await page.evaluate(() => {
    const r = document.querySelector('.battle-stage').getBoundingClientRect();
    return { w: r.width, h: r.height, ratio: r.width / r.height, winW: innerWidth, winH: innerHeight };
  });
  check('B-13 横屏 844×390 战斗画布比例 ≈ 16:9 (1.78)', Math.abs(ratio.ratio - 16 / 9) < 0.03, JSON.stringify(ratio));
  await page.evaluate(() => UI.go('hub'));
  await page.waitForTimeout(300);

  /* ---------- B-14 竖屏 390×844 顶栏与标题不重叠 ---------- */
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await page.evaluate(() => UI.go('journey', { select: 1, elite: false }));
  await page.waitForTimeout(400);
  const portLayout = await page.evaluate(() => {
    const tb = document.querySelector('#screen-journey .topbar').getBoundingClientRect();
    const ph = document.querySelector('#screen-journey .page-head').getBoundingClientRect();
    const st = document.querySelector('#screen-journey .journey-stage').getBoundingClientRect();
    return { topbarBottom: tb.bottom, pageHeadTop: ph.top, stageBottom: st.bottom, overlap: tb.bottom > ph.top + 0.5, stageH: st.height };
  });
  check('B-14 竖屏 390×844 顶栏与标题不重叠、地图区可见', !portLayout.overlap && portLayout.stageH > 200, JSON.stringify(portLayout));
  await page.screenshot({ path: path.join(OUT, 'p0p1-portrait-journey.png') });
  await page.setViewportSize({ width: 1440, height: 900 });

  const pageErrs = errs.filter(e => e.startsWith('pageerror') || e.startsWith('console'));
  check('全程 0 pageerror / 0 console error', pageErrs.length === 0, pageErrs.slice(0, 4).join(' | '));
  await b.close();
  const failed = results.filter(r => !r.ok);
  console.log(JSON.stringify({ ok: failed.length === 0, total: results.length, failed: failed.map(f => f.name), errs }));
  if (failed.length) process.exitCode = 1;
})().catch(e => { console.error('P0P1 FAILED:', e.message); process.exitCode = 1; process.exit(1); });
