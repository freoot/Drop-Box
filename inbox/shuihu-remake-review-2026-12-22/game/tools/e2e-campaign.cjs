/* 6 章 × 普通/精英 自动战斗扫荡（带 Boss 机制观察与报错捕获） */
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const OUT = process.env.SHOT_DIR || path.join(__dirname, 'evidence');
const TEAM = (process.env.TEAM || 'hero-006,hero-013,hero-014,hero-009,hero-003').split(',');
const LV = +(process.env.LV || 10);
const MODE = process.env.MODE || 'normal'; // normal | elite | both
const CHAPTERS = (process.env.CH || '1,2,3,4,5,6').split(',').map(Number);
(async () => {
  const b = await chromium.launch({ headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto(process.env.BASE || 'http://127.0.0.1:8765/', { waitUntil: 'networkidle' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(300);
  await p.fill('#name-input', '扫荡测试');
  await p.click('#btn-start');
  await p.waitForTimeout(500);
  // 注入进度 + 队伍
  await p.evaluate(([TEAM, LV]) => {
    const d = Save.data;
    d.coins = 99999; d.grain = 9999; d.tokens = 100;
    d.roster = {}; TEAM.forEach(id => d.roster[id] = { level: LV });
    d.team = TEAM.slice();
    for (const c of DB.chapters) d.progress[c.id] = { normal: true, elite: false };
    Save.save();
  }, [TEAM, LV]);
  const results = [];
  const modes = MODE === 'both' ? [false, true] : [MODE === 'elite'];
  for (const ch of CHAPTERS) {
    for (const elite of modes) {
      await p.evaluate(([ch, elite]) => { const d = Save.data; d.tokens = 100; Save.save(); UI.go('journey', { select: ch, elite }); }, [ch, elite]);
      await p.waitForTimeout(450);
      const btn = await p.locator('[data-go-battle]').count();
      if (!btn) { results.push({ ch, elite, error: 'no battle button' }); continue; }
      await p.click('[data-go-battle]');
      await p.waitForTimeout(900);
      await p.click('#bt-speed'); await p.click('#bt-speed');
      await p.click('#bt-auto');
      const t0 = Date.now();
      let mid = 0, midShot = false;
      let done = false;
      while (Date.now() - t0 < 240000) {
        const o = await p.evaluate(() => {
          const rc = document.querySelector('#overlay .result-card');
          const s = Battle.getState();
          const log = (window.__blog = window.__blog || []);
          if (s && s.phase !== 'over') {
            const sig = s.round + ':' + s.phase + ':' + s.units.filter(u => u.alive).length;
            if (log[log.length - 1] !== sig) log.push(sig);
          }
          return { res: rc ? rc.querySelector('h2').innerText + '|' + rc.querySelector('.result-seal').innerText : null, round: s && s.round, phase: s && s.phase, auto: s && s.auto };
        });
        mid++;
        if (!midShot && mid === 18) { midShot = true; await p.screenshot({ path: path.join(OUT, `ch${ch}-${elite ? 'elite' : 'normal'}-mid.png`) }); }
        if (o.res) { done = true; break; }
        await p.waitForTimeout(500);
      }
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      if (!done) { await p.screenshot({ path: path.join(OUT, `ch${ch}-${elite ? 'elite' : 'normal'}-timeout.png`) }); results.push({ ch, elite, error: 'timeout 240s', secs }); continue; }
      await p.waitForTimeout(400);
      await p.screenshot({ path: path.join(OUT, `ch${ch}-${elite ? 'elite' : 'normal'}-result.png`) });
      const info = await p.evaluate(() => {
        const rc = document.querySelector('#overlay .result-card');
        const s = Battle.getState();
        const log = window.__blog || []; window.__blog = [];
        return { title: rc.querySelector('h2').innerText, seal: rc.querySelector('.result-seal').innerText, sub: rc.querySelector('.rs-sub').innerText, log: log.join(' '), left: s ? s.units.filter(u => u.side === 'ally').map(u => u.name + ':' + (u.alive ? u.hp : 'X')).join(' ') : '' };
      });
      results.push({ ch, elite, secs, ...info });
      console.log(`[ch${ch}${elite ? 'E' : ''}] ${info.seal} ${info.title} · ${secs}s · ${info.sub} · 我方 ${info.left}`);
      await p.click('#overlay [data-res="backJourney"], #overlay [data-res="back"]');
      await p.waitForTimeout(400);
    }
  }
  console.log(JSON.stringify({ results: results.map(r => ({ ch: r.ch, elite: r.elite, seal: r.seal, secs: r.secs, error: r.error })), errs }));
  await b.close();
})();
