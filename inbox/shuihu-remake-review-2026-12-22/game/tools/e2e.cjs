/* 实机浏览器端到端试玩（Playwright + Chromium）：
   标题 → 新建 → 主城 → 征战地图 → 剧情 → 布阵 → 手动战斗（移动/撤回/普攻/技能/待机/结束回合/敌方回合）
   → 自动战斗至结算 → 奖励 → 名册升级/上阵 → 酒肆招募 → 刷新后读档 → 手机竖屏/横屏截图 */
const fs = require('node:fs');
const path = require('node:path');
const PW = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium } = require(PW);

const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const OUT = process.env.SHOT_DIR || path.join(__dirname, 'evidence');
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log('[e2e]', ...a);
const errors = [];
let passCount = 0;

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, name + '.png') });
}
const cellPoint = (page, c, r) => page.evaluate(([c, r]) => {
  const cv = document.querySelector('#battle-canvas');
  const rect = cv.getBoundingClientRect();
  const ROW_Y = [238, 318, 404, 494, 592], Y_TOP = 238, Y_BOT = 592, L_TOP = 196, R_TOP = 1086, L_BOT = 86, R_BOT = 1196;
  const ym = (ROW_Y[r] + ROW_Y[r + 1]) / 2;
  const f = (ym - Y_TOP) / (Y_BOT - Y_TOP);
  const L = L_TOP + (L_BOT - L_TOP) * f, R = R_TOP + (R_BOT - R_TOP) * f;
  const lx = L + (R - L) * ((c + 0.5) / 8);
  return { x: rect.left + lx / 1280 * rect.width, y: rect.top + ym / 720 * rect.height };
}, [c, r]);
async function clickCell(page, c, r) {
  const p = await cellPoint(page, c, r);
  await page.mouse.click(p.x, p.y);
}
const state = page => page.evaluate(() => {
  const s = Battle.getState();
  if (!s) return null;
  return { phase: s.phase, round: s.round, sel: s.sel, mode: s.mode, skillIdx: s.skillIdx, reachable: s.reachable, busy: s.busy, auto: s.auto, speed: s.speed,
    units: s.units.map(u => ({ uid: u.uid, name: u.name, side: u.side, col: u.col, row: u.row, hp: u.hp, maxHp: u.maxHp, shield: u.shield, alive: u.alive, acted: u.acted, moved: u.moved, moveFrom: u.moveFrom || null, statuses: Object.assign({}, u.statuses), skills: u.skills.map(k => ({ name: k.def.name, used: k.used, unlocked: k.unlocked, def: { target: k.def.target, range: k.def.range, shape: k.def.shape, etype: k.def.e && k.def.e.type, heal: k.def.e && k.def.e.heal, shield: k.def.e && k.def.e.shield } })) })) };
});
const unitByName = (s, name) => s.units.find(u => u.name === name);
async function waitFor(page, fn, timeout = 30000, label = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(fn)) return true;
    await page.waitForTimeout(100);
  }
  throw new Error('waitFor timeout: ' + label);
}
const waitPhase = (page, ph, timeout = 30000, label = '') => waitFor(page, `(() => { const s = Battle.getState(); return s && s.phase === '${ph}'; })()`, timeout, label || ('phase ' + ph));
const waitNotBusy = (page, ms = 1400) => page.waitForTimeout(ms);
async function assert(cond, msg) { if (!cond) throw new Error('ASSERT FAIL: ' + msg); passCount++; log('PASS', msg); }

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url()));

  // ---------- 1. 标题 / 新建存档 ----------
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await shot(page, '01-title');
  await page.fill('#name-input', '测试好汉');
  await page.click('#btn-start');
  await waitFor(page, () => document.querySelector('#screen-hub.active') !== null, 5000, 'hub');
  await page.waitForTimeout(500);
  await shot(page, '02-hub');
  let d = await page.evaluate(() => Save.data);
  await assert(d.name === '测试好汉' && d.coins === 700 && d.team.length === 5 && Object.keys(d.roster).length === 5, '新存档：取名、700 铜钱、5 人上阵');

  // ---------- 2. 征战地图 + 剧情 ----------
  await page.click('[data-go="journey"]');
  await waitFor(page, () => document.querySelector('#screen-journey.active') !== null, 3000, 'journey');
  await page.waitForTimeout(400);
  await shot(page, '03-journey');
  await assert(await page.locator('.jnode.locked').count() === 5, '5 个未解锁章节');
  await assert(await page.locator('#jcard-box .jcard').count() === 1 && await page.locator('#screen-journey.card-open').count() === 1, '征战地图默认弹出当前章节卡片（地图让位不被遮挡）');
  await page.click('.jcard [data-close-jcard]');
  await page.waitForTimeout(300);
  await assert(await page.locator('#jcard-box .jcard').count() === 0 && await page.locator('#screen-journey.card-open').count() === 0, '点 ✕ 可收起章节卡片');
  await page.click('.jnode[data-ch="1"]');
  await page.waitForTimeout(300);
  await assert(await page.locator('#jcard-box .jcard').count() === 1, '点节点重新打开章节卡片');
  const tokensBefore = await page.evaluate(() => Save.data.tokens);
  await page.click('[data-go-story]');
  await page.waitForTimeout(300);
  await shot(page, '04-story');
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  const lineAfter = await page.locator('#story-line').innerText();
  await assert(lineAfter.includes('粮可以再筹'), '剧情推进到第二句');
  await page.click('#story-skip');
  await waitFor(page, () => Battle.getState() && Battle.getState().phase === 'deploy', 5000, 'deploy');
  await page.waitForTimeout(800);
  await shot(page, '05-deploy');
  d = await page.evaluate(() => Save.data);
  await assert(d.tokens === tokensBefore - 2, '进入战斗扣除 2 军令');

  // ---------- 3. 布阵交互 ----------
  let s = await state(page);
  const lc0 = unitByName(s, '林冲');
  await page.click(`.deploy-chip[data-uid="${lc0.uid}"]`);
  await page.waitForTimeout(100);
  await clickCell(page, 2, 3);
  await page.waitForTimeout(200);
  s = await state(page);
  await assert(unitByName(s, '林冲').col === 2 && unitByName(s, '林冲').row === 3, '布阵：点选好汉后点击蓝格可移动站位');
  await clickCell(page, 2, 2);
  await page.waitForTimeout(200);
  s = await state(page);
  await assert(unitByName(s, '林冲').col === 2 && unitByName(s, '林冲').row === 2, '布阵：点已占用格可互换站位');
  // 林冲挪到 (2,1) 前排，开战后更容易打到敌人
  await clickCell(page, 2, 1);
  await page.waitForTimeout(200);
  s = await state(page);
  await assert(unitByName(s, '林冲').col === 2 && unitByName(s, '林冲').row === 1, '布阵：互换后选中仍保持，再点空格移到前排');
  log('deploy positions', s.units.map(u => `${u.name}(${u.col},${u.row})`).join(' '));

  // ---------- 4. 开战 ----------
  await page.click('#btn-start-battle');
  await waitPhase(page, 'player', 12000);
  await waitNotBusy(page, 2600);
  await shot(page, '06-player-phase');
  s = await state(page);
  const enemiesAfterBond = s.units.filter(u => u.side === 'enemy');
  log('enemies after bonds', enemiesAfterBond.map(e => `${e.name} ${e.hp}/${e.maxHp}`).join(', '));
  await assert(enemiesAfterBond.some(e => e.hp < e.maxHp), '羁绊合击在开战时对敌军造成伤害');

  // ---------- 5. 手动战斗 ----------
  // 5a. 选中林冲，走到靠近敌人的蓝格
  s = await state(page);
  let lc = unitByName(s, '林冲');
  await page.click(`.ucard[data-uid="${lc.uid}"]`);
  await page.waitForTimeout(150);
  s = await state(page);
  log('after select', JSON.stringify({ sel: s.sel, want: lc.uid, reach: s.reachable.length, phase: s.phase, busy: s.busy, auto: s.auto, mode: s.mode, acted: lc.acted, moved: lc.moved, alive: lc.alive }));
  await assert(s.sel === lc.uid && s.reachable.length > 0, '点选好汉显示可移动蓝格（' + s.reachable.length + ' 格）');
  const foes = s.units.filter(u => u.side === 'enemy' && u.alive);
  const md = (a, b) => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
  let best = null, bestD = 99;
  for (const rc of s.reachable) { const dd = Math.min(...foes.map(f => md({ col: rc.c, row: rc.r }, f))); if (dd < bestD) { bestD = dd; best = rc; } }
  log('林冲 reachable best', JSON.stringify(best), 'dist', bestD);
  // 先测试撤回走位：走到 best 再点原位撤回
  await clickCell(page, best.c, best.r);
  await waitNotBusy(page);
  await page.waitForTimeout(300);
  s = await state(page);
  lc = unitByName(s, '林冲');
  await assert(lc.col === best.c && lc.row === best.r && lc.moved && !lc.acted, `林冲走到 (${best.c},${best.r})，已移动未行动`);
  const undoBtn = await page.locator('.cmdbar [data-act="undo"]').count();
  await assert(undoBtn === 1, '移动后出现「撤回走位」按钮');
  await clickCell(page, lc.moveFrom.c, lc.moveFrom.r);
  await waitNotBusy(page);
  await page.waitForTimeout(300);
  s = await state(page);
  lc = unitByName(s, '林冲');
  await assert(lc.col === 2 && lc.row === 1 && !lc.moved, `点原位撤回走位成功（回到 (${lc.col},${lc.row})）`);
  // 正式走位
  await page.click(`.ucard[data-uid="${lc.uid}"]`);
  await page.waitForTimeout(150);
  s = await state(page);
  best = null; bestD = 99;
  for (const rc of s.reachable) { const dd = Math.min(...foes.map(f => md({ col: rc.c, row: rc.r }, f))); if (dd < bestD) { bestD = dd; best = rc; } }
  await clickCell(page, best.c, best.r);
  await waitNotBusy(page);
  await page.waitForTimeout(350);
  await shot(page, '07-moved');

  // 5b. 若有敌人相邻则普攻
  s = await state(page);
  lc = unitByName(s, '林冲');
  let adj = s.units.filter(u => u.side === 'enemy' && u.alive && md(u, lc) <= 1).sort((a, b) => a.hp - b.hp)[0];
  if (adj) {
    const hp0 = adj.hp, sh0 = adj.shield || 0;
    await clickCell(page, adj.col, adj.row);
    await waitNotBusy(page);
    await page.waitForTimeout(500);
    s = await state(page);
    const a2 = s.units.find(u => u.uid === adj.uid);
    lc = unitByName(s, '林冲');
    log('attack result', adj.name, hp0, '→', a2.hp, 'shield', sh0, '→', a2.shield, 'alive', a2.alive);
    await assert(lc.acted && (a2.hp < hp0 || a2.shield < sh0 || !a2.alive), `林冲普攻 ${adj.name}（${hp0} → ${a2.hp}）并结束行动`);
    await shot(page, '08-after-attack');
  } else {
    log('WARN no adjacent enemy for 林冲 at', lc.col, lc.row, 'bestD', bestD);
  }

  // 5d. 结束回合 → 敌方行动 → 回到我方回合 2
  const endBtn = page.locator('.cmdbar [data-act="end"]');
  await assert(await endBtn.count() === 1, '我方回合显示「结束回合」');
  await endBtn.click();
  await waitFor(page, `(() => { const s = Battle.getState(); return s && s.phase === 'player' && s.round === 2 && !s.busy; })()`, 45000, 'round 2');
  await page.waitForTimeout(400);
  await shot(page, '11-round2');
  s = await state(page);
  const dmgTaken = s.units.filter(u => u.side === 'ally').some(u => u.hp < u.maxHp);
  log('round 2 state', s.units.map(u => `${u.name}:${u.hp}/${u.maxHp}${u.alive ? '' : '(倒)'}`).join(' '));
  await assert(dmgTaken || s.units.some(u => u.side === 'ally' && !u.alive), '敌方回合已行动（我方有人受伤）');

  // 5d-2. 名将技：找一个技能已解锁未用、且有合法目标的我方单位（可先走近再施放）
  const computePlan = () => page.evaluate(() => {
    const s = Battle.getState();
    const md = (a, b) => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
    const out = [];
    for (const u of s.units) {
      if (u.side !== 'ally' || !u.alive || u.acted) continue;
      u.skills.forEach((sk, i) => {
        if (!sk.unlocked || sk.used) return;
        const def = sk.def, R = def.range || 1;
        let tgt = null;
        if (def.target === 'enemy' || def.target === 'enemyCell') {
          const es = s.units.filter(e => e.side === 'enemy' && e.alive && md(e, u) <= R).sort((a, b) => a.hp - b.hp);
          if (es.length) tgt = { c: es[0].col, r: es[0].row };
        } else if (def.target === 'ally') {
          const as = s.units.filter(a => a.side === 'ally' && a.alive && md(a, u) <= R);
          if (as.length) tgt = { c: as[0].col, r: as[0].row };
        } else {
          const es = s.units.filter(e => e.side === 'enemy' && e.alive).sort((a, b) => md(a, u) - md(b, u))[0];
          if (es && md(es, u) <= R) tgt = { c: es.col, r: es.row };
        }
        if (tgt) out.push({ uid: u.uid, name: u.name, idx: i, sk: sk.def.name, target: def.target, tgt });
      });
    }
    return out;
  });
  let plan = await computePlan();
  if (!plan.length) {
    // 依次让未行动的好汉走近敌人，再看看能否施放
    s = await state(page);
    const cands = s.units.filter(u => u.side === 'ally' && u.alive && !u.acted && u.skills.some(k => k.unlocked && !k.used));
    for (const cu of cands) {
      await page.click(`.ucard[data-uid="${cu.uid}"]`);
      await page.waitForTimeout(150);
      s = await state(page);
      if (!s.reachable.length) continue;
      const es = s.units.filter(u => u.side === 'enemy' && u.alive);
      let b = null, bd = 99;
      for (const rc of s.reachable) { const d = Math.min(...es.map(f => md({ col: rc.c, row: rc.r }, f))); if (d < bd) { bd = d; b = rc; } }
      await clickCell(page, b.c, b.r);
      await waitNotBusy(page, 900);
      plan = await computePlan();
      if (plan.length) break;
    }
  }
  log('skill plan', JSON.stringify(plan));
  if (plan.length) {
    const p = plan[0];
    const before = await state(page);
    await page.click(`.ucard[data-uid="${p.uid}"]`);
    await page.waitForTimeout(200);
    await page.click(`.cmd-btns [data-skill="${p.idx}"]`);
    await page.waitForTimeout(200);
    s = await state(page);
    await assert(s.mode === 'skill', `点击技能按钮进入选目标模式（${p.name} · ${p.sk}）`);
    await shot(page, '09-skill-aim');
    await clickCell(page, p.tgt.c, p.tgt.r);
    await waitNotBusy(page, 1600);
    s = await state(page);
    const user = s.units.find(u => u.uid === p.uid);
    const changed = s.units.some(u => { const b = before.units.find(x => x.uid === u.uid); return b && (b.hp !== u.hp || b.shield !== u.shield || JSON.stringify(b.statuses) !== JSON.stringify(u.statuses) || b.alive !== u.alive); });
    log('skill result', p.name, p.sk, 'used', user.skills[p.idx].used, 'acted', user.acted, 'changed', changed);
    await assert(user.skills[p.idx].used && changed, `${p.name} 施放「${p.sk}」生效并消耗次数`);
    await shot(page, '10-after-skill');
  } else { log('WARN no skill castable at this moment'); }

  // 5e. 自动战斗 ×3 速度直到结算
  await page.click('#bt-speed'); await page.click('#bt-speed');
  await page.click('#bt-auto');
  await page.waitForTimeout(300);
  s = await state(page);
  await assert(s.auto === true && s.speed === 3, '自动战斗与 ×3 速度已开启');
  await shot(page, '12-auto');
  await waitFor(page, () => document.querySelector('#overlay .result-card') !== null, 180000, 'result overlay');
  await page.waitForTimeout(500);
  await shot(page, '13-result');
  const res = await page.evaluate(() => ({
    title: document.querySelector('#overlay .result-card h2').innerText,
    seal: document.querySelector('#overlay .result-seal').innerText,
    rewards: document.querySelector('#overlay .result-rewards') ? document.querySelector('#overlay .result-rewards').innerText.replace(/\s+/g, ' ') : '',
    hero: document.querySelector('#overlay .result-hero b') ? document.querySelector('#overlay .result-hero b').innerText : '',
    next: document.querySelector('#overlay [data-res="next"]') ? document.querySelector('#overlay [data-res="next"]').innerText : '',
    save: JSON.parse(JSON.stringify(Save.data)),
    st: (() => { const st = Battle.getState(); return st ? { round: st.round, phase: st.phase, win: st.win } : null; })()
  }));
  log('result', JSON.stringify({ title: res.title, seal: res.seal, rewards: res.rewards, hero: res.hero, next: res.next, round: res.st && res.st.round, phase: res.st && res.st.phase }));
  await assert(res.seal === '胜', '第一章（普通）自动战斗胜利：' + res.title);
  const c0 = 700, g0 = 120;
  await assert(res.save.coins === c0 + 120 && res.save.grain === g0 + 18, `通关奖励到账：铜钱 ${res.save.coins}、粮草 ${res.save.grain}`);
  await assert(res.save.progress['1'] && res.save.progress['1'].normal === true, '章节进度已记录（第一章普通已通）');
  await assert(res.save.roster['hero-013'] && res.save.roster['hero-013'].level >= 1, '首通奖励好汉鲁智深入伙');
  await assert(res.next.includes('下一章'), '结算页出现「下一章」按钮：' + res.next);
  const rosterCount = Object.keys(res.save.roster).length;
  log('roster after ch1', rosterCount, 'team', res.save.team.join(','));

  // ---------- 6. 返回地图 ----------
  await page.click('#overlay [data-res="back"]');
  await waitFor(page, () => document.querySelector('#screen-journey.active') !== null, 3000, 'journey back');
  await page.waitForTimeout(500);
  await shot(page, '14-journey-after');
  await assert(await page.locator('.jnode.locked').count() === 4, '第二章已解锁（剩 4 个未解锁）');

  // ---------- 7. 名册：升级、上阵 ----------
  await page.click('#screen-journey [data-nav="hub"]');
  await waitFor(page, () => document.querySelector('#screen-hub.active') !== null, 3000, 'hub2');
  await page.waitForTimeout(300);
  await page.click('[data-go="roster"]');
  await waitFor(page, () => document.querySelector('#screen-roster.active') !== null, 3000, 'roster');
  await page.waitForTimeout(600);
  await shot(page, '15-roster');
  await assert(await page.locator('#team-slots .ts-slot').count() === 5, '名册显示上阵队列（5 个槽位）');
  const coinsBeforeLv = await page.evaluate(() => Save.data.coins);
  const lvInfo = await page.evaluate(() => { const s = document.querySelector('#roster-detail .lv-badge'); return s ? s.innerText : null; });
  log('roster detail level', lvInfo);
  await page.click('#roster-detail [data-level]');
  await page.waitForTimeout(300);
  d = await page.evaluate(() => Save.data);
  const selId = await page.evaluate(() => document.querySelector('#roster-grid .hero-card.selected').dataset.hero);
  await assert(d.roster[selId].level === 2 && d.coins < coinsBeforeLv, `名册升级成功：${selId} Lv.2，铜钱 ${coinsBeforeLv} → ${d.coins}`);
  // 下阵 / 上阵切换
  const teamLen0 = d.team.length;
  await page.click('#roster-detail [data-team]');
  await page.waitForTimeout(250);
  d = await page.evaluate(() => Save.data);
  log('team toggle', teamLen0, '→', d.team.length, 'sel', selId);
  await page.click('#roster-detail [data-team]');
  await page.waitForTimeout(250);
  // 筛选：未得
  await page.click('#roster-filters [data-filter="missing"]');
  await page.waitForTimeout(300);
  const missingCards = await page.locator('#roster-grid .hero-card').count();
  await assert(missingCards === 108 - rosterCount, `「未得」筛选显示 ${missingCards} 位（应有 ${108 - rosterCount}）`);
  await shot(page, '16-roster-missing');
  // 定向招募一位未得（武松 rank 14）
  await page.click('#roster-grid .hero-card[data-hero="hero-014"]');
  await page.waitForTimeout(200);
  // 武松为暗金将（定向价 1600），注入足够铜钱验证按品质扣费
  await page.evaluate(() => { Save.data.coins = 2000; Save.save(); });
  await page.click('#screen-roster [data-nav="hub"]'); await page.waitForTimeout(200);
  await page.click('[data-go="roster"]'); await page.waitForTimeout(300);
  await page.click('#roster-grid .hero-card[data-hero="hero-014"]'); await page.waitForTimeout(200);
  const coinsBeforeRec = await page.evaluate(() => Save.data.coins);
  await page.click('#roster-detail [data-recruit-target]');
  await page.waitForTimeout(300);
  d = await page.evaluate(() => Save.data);
  const targetCost = await page.evaluate(() => RECRUIT_TARGET_COST[DB.byId['hero-014'].quality]);
  await assert(d.roster['hero-014'] && d.coins === coinsBeforeRec - targetCost, `定向招募武松成功（铜钱 ${coinsBeforeRec} → ${d.coins}，按品质价 ${targetCost}）`);
  await shot(page, '17-roster-after-target');

  // ---------- 8. 酒肆招募 ----------
  await page.click('#screen-roster [data-nav="hub"]');
  await waitFor(page, () => document.querySelector('#screen-hub.active') !== null, 3000, 'hub3');
  await page.waitForTimeout(300);
  await page.click('[data-go="recruit"]');
  await waitFor(page, () => document.querySelector('#screen-recruit.active') !== null, 3000, 'recruit');
  await page.waitForTimeout(600);
  await shot(page, '18-recruit');
  const coinsBeforeR = await page.evaluate(() => Save.data.coins);
  const rosterBeforeR = await page.evaluate(() => Object.keys(Save.data.roster).length);
  await page.click('[data-recruit="single"]');
  await page.waitForTimeout(600);
  await shot(page, '19-reveal-single');
  const revCards = await page.locator('#overlay .reveal-card').count();
  await assert(revCards === 1, '单抽展示 1 张卡');
  await page.click('#rv-ok');
  await page.waitForTimeout(300);
  d = await page.evaluate(() => Save.data);
  log('single recruit', coinsBeforeR, '→', d.coins, 'roster', rosterBeforeR, '→', Object.keys(d.roster).length);
  await assert(d.coins === coinsBeforeR - 100 || d.coins === coinsBeforeR - 100 + 40, '单抽扣 100 铜钱（重复返 40）');
  // 十连（注入 1000 铜钱，保证余额 ≥900）
  await page.evaluate(() => { Save.data.coins += 1000; Save.save(); });
  const coinsBeforeT = await page.evaluate(() => Save.data.coins);
  await page.click('[data-recruit="ten"]');
  await page.waitForTimeout(700);
  await shot(page, '20-reveal-ten');
  const tenCards = await page.locator('#overlay .reveal-card').count();
  await assert(tenCards === 10, '十连展示 10 张卡');
  const tenInfo = await page.evaluate(() => ({ high: document.querySelectorAll('#overlay .reveal-card.diamond').length, txt: document.querySelector('#overlay .modal p').innerText }));
  log('ten pull high tier cards', tenInfo.high, '|', tenInfo.txt);
  await page.click('#rv-ok');
  await page.waitForTimeout(300);
  d = await page.evaluate(() => Save.data);
  log('after ten', 'coins', d.coins, 'roster', Object.keys(d.roster).length);
  await assert(d.coins <= coinsBeforeT - 900 + 400 && d.coins >= coinsBeforeT - 900, '十连扣 900 铜钱并结算重复返还');

  // ---------- 9. 刷新后读档 ----------
  const snap = await page.evaluate(() => JSON.parse(JSON.stringify(Save.data)));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await shot(page, '21-title-continue');
  await assert(await page.locator('#btn-continue').count() === 1, '刷新后标题页出现「继续游戏」');
  await page.click('#btn-continue');
  await waitFor(page, () => document.querySelector('#screen-hub.active') !== null, 3000, 'hub continue');
  await page.waitForTimeout(400);
  const snap2 = await page.evaluate(() => JSON.parse(JSON.stringify(Save.data)));
  await assert(JSON.stringify(snap) === JSON.stringify(snap2), '刷新后存档完整保留（铜钱/粮草/军令/名册/进度）');
  await shot(page, '22-hub-after-reload');

  // ---------- 10. 手机视口 ----------
  for (const [w, h, tag] of [[390, 844, 'm-portrait'], [844, 390, 'm-landscape']]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    log('viewport', tag, 'overflow', JSON.stringify(overflow));
    await shot(page, `23-${tag}-hub`);
    await page.click('[data-go="journey"]');
    await waitFor(page, () => document.querySelector('#screen-journey.active') !== null, 3000, 'journey ' + tag);
    await page.waitForTimeout(500);
    await shot(page, `24-${tag}-journey`);
    const ov2 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    log('viewport', tag, 'journey overflow', JSON.stringify(ov2));
    await page.click('#screen-journey [data-nav="hub"]');
    await waitFor(page, () => document.querySelector('#screen-hub.active') !== null, 3000, 'hub ' + tag);
    await page.waitForTimeout(300);
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  await browser.close();
  console.log(JSON.stringify({ ok: true, passCount, errors }));
  if (errors.length) { console.error('ERRORS:', errors.join('\n')); process.exit(2); }
})().catch(async e => { console.error('E2E FAILED:', e.message); console.error(errors.join('\n')); process.exit(1); });
