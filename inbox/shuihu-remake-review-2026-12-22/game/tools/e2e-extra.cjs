/* 补充检查：标题/主城/帮助/补军令/撤退/觉醒技解锁（Lv3 双技能按钮）/ 故事覆盖层 */
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const OUT = process.env.SHOT_DIR || path.join(__dirname, 'evidence');
const log = (...a) => console.log('[extra]', ...a);
(async () => {
  const b = await chromium.launch({ headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  p.on('requestfailed', r => errs.push('requestfailed: ' + r.url()));
  await p.goto(process.env.BASE || 'http://127.0.0.1:8765/', { waitUntil: 'networkidle' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(OUT, 'x-01-title.png') });
  await p.fill('#name-input', '补充测试');
  await p.click('#btn-start');
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(OUT, 'x-02-hub.png') });
  // 帮助弹窗
  await p.click('#screen-hub [data-help]');
  await p.waitForTimeout(300);
  const helpTxt = await p.locator('#overlay .modal').innerText();
  log('help modal lines', helpTxt.split('\n').length, 'has 克制:', helpTxt.includes('职业克制'));
  await p.screenshot({ path: path.join(OUT, 'x-03-help.png') });
  await p.click('#help-ok');
  await p.waitForTimeout(200);
  // 征战：补军令
  await p.evaluate(() => { Save.data.tokens = 40; Save.data.grain = 120; Save.save(); });
  await p.click('[data-go="journey"]');
  await p.waitForTimeout(400);
  await p.click('#btn-refill');
  await p.waitForTimeout(400);
  const d1 = await p.evaluate(() => ({ tokens: Save.data.tokens, grain: Save.data.grain }));
  log('refill', JSON.stringify(d1), d1.tokens === 70 && d1.grain === 100 ? 'PASS' : 'FAIL');
  // 剧情覆盖层
  await p.click('[data-go-story]');
  await p.waitForTimeout(350);
  await p.screenshot({ path: path.join(OUT, 'x-04-story.png') });
  for (let i = 0; i < 3; i++) { await p.keyboard.press('Space'); await p.waitForTimeout(180); }
  await p.screenshot({ path: path.join(OUT, 'x-05-story-progress.png') });
  await p.click('#story-skip');
  await p.waitForTimeout(900);
  // 撤退
  await p.click('#bt-retreat');
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(OUT, 'x-06-retreat-confirm.png') });
  await p.click('#overlay [data-c="1"]');
  await p.waitForTimeout(1500);
  const backJ = await p.locator('#screen-journey.active').count();
  log('retreat → journey', backJ === 1 ? 'PASS' : 'FAIL', await p.locator('#overlay .result-card').count());
  // Lv3 双技能：注入等级
  await p.evaluate(() => {
    const d = Save.data;
    d.roster['hero-006'].level = 3; d.roster['hero-001'].level = 3; d.tokens = 100; Save.save();
    UI.go('journey', { select: 1, elite: false });
  });
  await p.waitForTimeout(400);
  await p.click('[data-go-battle]');
  await p.waitForTimeout(900);
  await p.click('#btn-start-battle');
  await p.waitForTimeout(3600);
  const uid = await p.evaluate(() => Battle.getState().units.find(u => u.name === '林冲').uid);
  await p.click(`.ucard[data-uid="${uid}"]`);
  await p.waitForTimeout(300);
  const skills = await p.locator('.cmd-btns [data-skill]').count();
  const skillNames = await p.locator('.cmd-btns [data-skill]').allInnerTexts();
  log('林冲 Lv3 skill buttons', skills, JSON.stringify(skillNames.map(s => s.replace(/\s+/g, ' '))));
  await p.screenshot({ path: path.join(OUT, 'x-07-lv3-battle.png') });
  // Lv3 觉醒技是否可点进入选目标
  await p.click('.cmd-btns [data-skill="1"]');
  await p.waitForTimeout(250);
  const mode = await p.evaluate(() => ({ mode: Battle.getState().mode, idx: Battle.getState().skillIdx }));
  log('skill2 arm', JSON.stringify(mode));
  await p.screenshot({ path: path.join(OUT, 'x-08-skill2-aim.png') });
  // 名册详情：Lv3 解锁文案
  await p.evaluate(() => UI.go('roster'));
  await p.waitForTimeout(500);
  await p.click('#roster-grid .hero-card[data-hero="hero-006"]');
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(OUT, 'x-09-roster-lv3.png') });
  log('done', JSON.stringify({ errs }));
  await b.close();
})();
