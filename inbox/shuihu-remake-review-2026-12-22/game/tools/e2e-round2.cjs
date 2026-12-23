/* 第二轮验收回归：R2-01~R2-08 数据/经济/渲染/交互 + Batch 3 关键样式 */
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const OUT = process.env.SHOT_DIR || path.join(__dirname, 'evidence');
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`[r2] ${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) process.exitCode = 1;
}
async function waitFor(page, fn, timeout, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(fn)) return;
    await page.waitForTimeout(100);
  }
  throw new Error('waitFor timeout: ' + label);
}
const rectOverlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const STRONG = `(() => {
  const d = Save.data;
  d.coins = 5000; d.grain = 500; d.tokens = 100;
  const TEAM = ['hero-006', 'hero-013', 'hero-014', 'hero-009', 'hero-003'];
  d.roster = {}; TEAM.forEach(id => d.roster[id] = { level: 10 });
  d.team = TEAM.slice();
  for (let i = 1; i <= 6; i++) d.progress[i] = { normal: i <= 5, elite: false };
  Save.save();
})()`;

/* ================= 静态数据校验 ================= */
const src = fs.readFileSync(path.join(__dirname, '..', 'data', 'game-data.js'), 'utf8');
const win = {}; new Function('window', src)(win);
const D = win.GAME_DATA;

(function dataChecks() {
  // R2-03 羁绊倍率与文案一致
  const bonds = D.bonds;
  const rangeOk = bonds.every(b => {
    const isAll = b.target === '敌方全体';
    const hit = b.name === '拳杖双绝' || b.name === '神箭双璧'; // 2 人随机双击
    const lo = isAll ? 0.15 : 0.26, hi = isAll ? 0.18 : 0.32;
    return b.ratio >= lo && b.ratio <= hi && !(hit && b.ratio > hi);
  });
  const descOk = bonds.every(b => b.description.includes(Math.round(b.ratio * 100) + '%'));
  check('R2-03 5 组羁绊 ratio 落在温和区间且与描述百分比一致', bonds.length === 5 && rangeOk && descOk, bonds.map(b => `${b.name} ${b.ratio}`).join(' / '));

  // R2-02 粮草产出 + 30 粮→15 军令 经济闭环
  const toTokens = g => g / 30 * 15;
  const rows = D.chapters.map(c => {
    const n = c.reward.grain;
    const e = Math.round(c.reward.grain * 2.6);
    return { id: c.id, n, e, nTok: toTokens(n), eTok: toTokens(e), nOk: n >= 2 && n <= 5 && toTokens(n) < 2, eOk: e >= 4 && e <= 10 && toTokens(e) < 5 };
  });
  check('R2-02 全 6 章普通/精英单局粮草折算军令严格 < 本关消耗（2/5）', rows.every(r => r.nOk && r.eOk), rows.map(r => `ch${r.id}:${r.n}→${r.nTok}t/${r.e}→${r.eTok}t`).join(' '));

  // R2-04 50 个非 Q 群攻 splash < 1
  let aoe = 0, bad = [];
  for (const h of D.heroes) {
    if (h.q) continue;
    for (const s of h.skills) {
      const sh = (s.e && s.e.shape) || 'single';
      if (sh === 'single') continue;
      aoe++;
      const sp = s.e.splash;
      if (!(sp < 1) || ![0.6, 0.65, 0.72].includes(sp)) bad.push(`${h.name}/${s.name}:${sh}@${sp}`);
    }
    for (const s of h.skills) {
      const sh = (s.e && s.e.shape) || 'single';
      const sp = s.e.splash;
      if (sh === 'square9' && !s.e.type?.match(/heal|guard/) && sp !== 0.65 && sp !== 0.6) bad.push(`sq9 ${h.name}/${s.name}@${sp}`);
      if (sh === 'line' && sp !== 0.72) bad.push(`line ${h.name}/${s.name}@${sp}`);
    }
  }
  check('R2-04 非 Q 群攻 50 个全部 splash < 1（square9 0.65/0.60，line 0.72）', aoe === 50 && bad.length === 0, `aoe=${aoe} bad=${bad.slice(0, 4).join(',')}`);
})();

(async () => {
  const b = await chromium.launch({ headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [], consoleErrs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') consoleErrs.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  /* ---------- R2-07 桌面标题层次 ---------- */
  await page.screenshot({ path: path.join(OUT, 'r2-desktop-title.png') });

  await page.fill('#name-input', '验收试玩');
  await page.click('#btn-start');
  await waitFor(page, () => document.querySelector('#screen-hub.active') !== null, 5000, 'hub');
  await page.waitForTimeout(400);

  /* ---------- R2-01 主城 1440×900 ---------- */
  const hubMetrics = async () => page.evaluate(() => {
    const tb = document.querySelector('#screen-hub .topbar').getBoundingClientRect();
    const spots = [...document.querySelectorAll('#screen-hub .hotspot')].map(h => { const r = h.getBoundingClientRect(); return { go: h.dataset.go, left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height }; });
    const vw = innerWidth, vh = innerHeight;
    const hit = spots.filter(s => s.left < tb.right && s.right > tb.left && s.top < tb.bottom && s.bottom > tb.top).map(s => s.go);
    const out = spots.filter(s => s.left < 0 || s.top < 0 || s.right > vw || s.bottom > vh || s.w < 24 || s.h < 24).map(s => s.go);
    const toastTop = parseFloat(getComputedStyle(document.querySelector('#toasts')).top) || 0;
    return { tb: { top: tb.top, bottom: tb.bottom, height: tb.height }, vw, vh, spots, hit, out, toastTop, hitCount: hit.length };
  });
  const hubD = await hubMetrics();
  check('R2-01 主城 1440×900 顶栏贴顶且高度 < 90', hubD.tb.top < 40 && hubD.tb.height < 90, `top=${hubD.tb.top.toFixed(1)} h=${hubD.tb.height.toFixed(1)}`);
  check('R2-01 主城 1440×900 顶栏与全部 .hotspot 零碰撞', hubD.hitCount === 0 && hubD.spots.length === 3, `spots=${hubD.spots.length} hit=[${hubD.hit.join(',')}]`);
  check('R2-01 主城 1440×900 全部牌匾/按钮在视口内', hubD.out.length === 0, hubD.spots.map(s => `${s.go}:${Math.round(s.left)},${Math.round(s.top)}-${Math.round(s.right)},${Math.round(s.bottom)}`).join(' '));
  await page.screenshot({ path: path.join(OUT, 'r2-desktop-hub.png') });

  /* ---------- Batch3-1 SVG 图标 ---------- */
  const icons = await page.evaluate(() => ({
    uses: document.querySelectorAll('svg.ico use').length,
    emoji: /[\u{1F300}-\u{1FAFF}\u{1F3FB}]|[🪙🌾📜🔊🔇🎫🎁]/u.test(document.body.innerText),
    sprite: !!document.querySelector('#i-coin') && !!document.querySelector('#i-grain') && !!document.querySelector('#i-token') && !!document.querySelector('#i-bell') && !!document.querySelector('#i-mute') && !!document.querySelector('#i-gift'),
  }));
  check('B3-1 国风 SVG 图标替换 Emoji（6 个 symbol、页面无 emoji）', icons.uses > 0 && !icons.emoji && icons.sprite, JSON.stringify(icons));

  /* ---------- R2-05 剧情兜底头像（Q 版 404 → 3D 兜底可见） ---------- */
  await page.evaluate(() => UI.go('journey', { select: 1, elite: false }));
  await page.waitForTimeout(400);
  let aborted = 0;
  await page.route('**/assets/q/songjiang.webp', route => { if (aborted === 0) { aborted++; route.abort(); } else route.continue(); });
  await page.click('[data-go-story]');
  await waitFor(page, () => document.querySelector('#story-box') !== null, 3000, 'story');
  await page.waitForTimeout(150);
  await page.click('#story-box'); // 旁白 → 宋江
  await page.waitForTimeout(700);
  const fb = await page.evaluate(() => {
    const im = document.querySelector('#story-ava img');
    if (!im) return { none: true };
    const cs = getComputedStyle(im);
    return { src: im.getAttribute('src'), fb: im.dataset.fb || '', vis: cs.visibility, w: im.naturalWidth, h: im.naturalHeight, boxW: im.getBoundingClientRect().width };
  });
  check('R2-05 Q 版头像失败后切 3D 兜底且可见（visibility !== hidden）', aborted === 1 && fb.src === 'assets/heroes/hero-001.webp' && fb.fb === '1' && fb.vis !== 'hidden' && fb.w > 0, JSON.stringify(fb));
  await page.unroute('**/assets/q/songjiang.webp');
  // R2-08 剧情 Esc 关闭并 blur 焦点
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const escState = await page.evaluate(() => ({
    story: !!document.querySelector('#story-box'),
    active: document.activeElement ? document.activeElement.tagName : 'none',
    tokens: Save.data.tokens,
  }));
  check('R2-08 剧情 Esc 关闭并释放焦点（不残留焦点元素）', !escState.story && escState.active === 'BODY', JSON.stringify(escState));

  /* ---------- R2-03 第 1 章开场双羁绊伤害 ---------- */
  const tokensBefore = await page.evaluate(() => Save.data.tokens);
  await page.click('[data-go-story]');
  await waitFor(page, () => document.querySelector('#story-skip') !== null, 3000, 'story2');
  await page.click('#story-skip');
  await waitFor(page, () => document.querySelector('#btn-start-battle') !== null, 4000, 'deploy1');
  const preBond = await page.evaluate(() => {
    const st = Battle.getState();
    const en = st.units.filter(u => u.side === 'enemy');
    const al = st.units.filter(u => u.side === 'ally');
    window.__bondShown = false;
    window.__bondAva = 0;
    const mo = new MutationObserver(() => {
      const b = document.querySelector('#bond-banner');
      if (b && b.classList.contains('show')) { window.__bondShown = true; window.__bondAva = b.querySelectorAll('.bb-ava').length; }
    });
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    return { maxSum: en.reduce((s, u) => s + u.maxHp, 0), hpSum: en.reduce((s, u) => s + u.hp, 0), atkAlly: al.reduce((s, u) => s + u.atk, 0), nEnemy: en.length, names: en.map(u => u.name) };
  });
  await page.click('#btn-start-battle');
  await waitFor(page, () => { const st = Battle.getState(); if (!st || st.phase !== 'player') return false; return st.units.filter(u => u.side === 'enemy').reduce((s, u) => s + u.hp, 0) < st.units.filter(u => u.side === 'enemy').reduce((s, u) => s + u.maxHp, 0); }, 12000, 'bond dmg');
  await waitFor(page, () => !document.querySelector('#bond-banner').classList.contains('show'), 6000, 'bond banner end');
  await page.waitForTimeout(900);
  const postBond = await page.evaluate(() => {
    const st = Battle.getState();
    const en = st.units.filter(u => u.side === 'enemy');
    return { hpSum: en.reduce((s, u) => s + u.hp, 0), alive: en.filter(u => u.alive).length, total: en.length, round: st.round, bondShown: !!window.__bondShown, bondAva: window.__bondAva, tokens: Save.data.tokens };
  });
  const dmgPct = (preBond.maxSum - postBond.hpSum) / preBond.maxSum * 100;
  check('R2-03 第 1 章开场双羁绊总伤占总血 22%~32%，无 0 回合减员', dmgPct >= 22 && dmgPct <= 32 && postBond.alive === postBond.total && postBond.round === 1, `dmg=${preBond.maxSum - postBond.hpSum}/${preBond.maxSum}=${dmgPct.toFixed(1)}% alive=${postBond.alive}/${postBond.total}`);
  check('R2-01 战斗注入仅 1 次（剧情+战斗共 2 军令），羁绊横幅出现且带头像', tokensBefore - postBond.tokens === 2 && postBond.bondShown && postBond.bondAva >= 2, `spent=${tokensBefore - postBond.tokens} bondShown=${postBond.bondShown} ava=${postBond.bondAva}`);
  await page.screenshot({ path: path.join(OUT, 'r2-desktop-battle-bonds.png') });
  // 收尾：撤退
  await page.evaluate(() => Battle.retreat());
  await page.waitForTimeout(900);
  const ovBack = await page.$('#overlay [data-res="backJourney"]');
  if (ovBack) await ovBack.click(); else await page.evaluate(() => UI.go('journey'));
  await page.waitForTimeout(500);

  /* ---------- R2-06 选中方腊箭头位置 + Boss 信息 ---------- */
  await page.evaluate(STRONG);
  await page.evaluate(() => UI.go('journey', { select: 6, elite: false }));
  await page.waitForTimeout(400);
  await page.click('[data-go-battle]');
  await waitFor(page, () => document.querySelector('#btn-start-battle') !== null, 4000, 'deploy6');
  const bossSel = await page.evaluate(async () => {
    const st = Battle.getState();
    const boss = st.units.find(u => u.side === 'enemy' && u.boss);
    if (!boss) return { ok: false };
    Battle.selectUnit(boss.uid);
    await new Promise(r => setTimeout(r, 350));
    const u = Battle.getState().units.find(x => x.uid === boss.uid);
    const info = document.querySelector('.cmd-info');
    return {
      ok: true, name: boss.name, bossName: boss.boss && boss.boss.name,
      nameY: u._nameY, arrowY: u._arrowY, anchor: u._arrowAnchor,
      stats: info ? (info.querySelector('.ci-stats') || {}).innerText || '' : '',
      desc: info ? (info.querySelector('.ci-desc') || {}).innerText || '' : '',
      selText: info ? info.innerText : '',
    };
  });
  check('R2-06 布阵选中方腊：黄色箭头 y 在 nameY 上方', bossSel.ok && bossSel.name === '方腊' && typeof bossSel.nameY === 'number' && typeof bossSel.arrowY === 'number' && bossSel.arrowY < bossSel.nameY, JSON.stringify({ nameY: bossSel.nameY, arrowY: bossSel.arrowY }));
  check('R2-08 Boss 信息含 攻击/移动/射程 徽章 + 首领机制', /攻击/.test(bossSel.stats) && /移动/.test(bossSel.stats) && /射程/.test(bossSel.stats) && /号令|护阵|破军|蚀|焰/.test(bossSel.desc), `stats=${bossSel.stats.replace(/\n/g, ' ')} desc=${bossSel.desc.slice(0, 24)}`);
  await page.screenshot({ path: path.join(OUT, 'r2-deploy-boss-selected.png') });

  /* ---------- R2-08 / B-09 第 30 回合判负记录 rounds === 30 ---------- */
  await page.evaluate(STRONG);
  await page.evaluate(() => UI.go('journey', { select: 1, elite: false }));
  await page.waitForTimeout(300);
  await page.click('[data-go-battle]');
  await waitFor(page, () => document.querySelector('#btn-start-battle') !== null, 4000, 'deploy30');
  await page.evaluate(() => { Battle.getState().round = 30; });
  await page.click('#btn-start-battle');
  await page.waitForTimeout(250);
  await page.click('#bt-auto');
  await page.click('#bt-speed'); await page.click('#bt-speed');
  await waitFor(page, () => document.querySelector('#overlay .result-card') !== null, 60000, 'cap result');
  const cap = await page.evaluate(() => ({
    seal: document.querySelector('#overlay .result-seal').innerText,
    sub: document.querySelector('#overlay .rs-sub').innerText,
    rounds: Battle.getState().stats.rounds,
    hasCorner: getComputedStyle(document.querySelector('#overlay .result-card'), '::before').content !== 'none',
  }));
  check('R2-08 第 30 回合判负：stats.rounds === 30 且结算文案更新', cap.seal === '败' && cap.rounds === 30 && /调整站位/.test(cap.sub), `rounds=${cap.rounds} sub=${cap.sub}`);
  await page.click('#overlay [data-res="backJourney"]');
  await page.waitForTimeout(400);

  /* ---------- Batch3 样式抽查（桌面） ---------- */
  await page.evaluate(() => UI.go('recruit'));
  await page.waitForTimeout(600);
  const b3 = await page.evaluate(() => {
    const cost = document.querySelector('.rcard .btn.gold .rc-cost');
    const gold = document.querySelector('.rcard .btn.gold');
    const gs = cost ? getComputedStyle(cost) : null;
    return { costColor: gs ? gs.color : 'none', costBg: gs ? gs.backgroundColor : 'none', goldBg: gold ? getComputedStyle(gold).backgroundImage.slice(0, 40) : '' };
  });
  check('B3-2 金按钮 .rc-cost 深褐字（#3a230c = rgb(58, 35, 12)）', b3.costColor === 'rgb(58, 35, 12)', JSON.stringify(b3));
  await page.screenshot({ path: path.join(OUT, 'r2-desktop-recruit.png') });
  await page.evaluate(() => UI.go('journey', { select: 1, elite: false }));
  await page.waitForTimeout(500);
  const b3b = await page.evaluate(() => {
    const head = document.querySelector('#screen-journey .page-head');
    const sub = document.querySelector('#screen-journey .page-sub');
    const hs = head ? getComputedStyle(head) : null;
    return {
      headBg: hs ? hs.backgroundImage + '|' + hs.backgroundColor : 'none',
      subColor: sub ? getComputedStyle(sub).color : 'none',
      tnum: getComputedStyle(document.body).fontVariantNumeric,
      refillText: document.querySelector('#screen-journey').innerText.includes('30 粮草可补 15 军令'),
    };
  });
  check('B3-3 .page-head 暗漆底衬 + .page-sub 亮色 + 全局 tabular-nums + 补给文案 30→15', b3b.headBg !== 'none' && b3b.headBg !== 'rgba(0, 0, 0, 0)||none' && b3b.subColor !== 'rgb(200, 190, 175)' && b3b.tnum.includes('tabular-nums') && b3b.refillText, JSON.stringify({ sub: b3b.subColor, tnum: b3b.tnum, refill: b3b.refillText }));
  await page.evaluate(() => UI.go('roster'));
  await page.waitForTimeout(500);
  const b3c = await page.evaluate(() => {
    const im = document.querySelector('#roster-grid .hc-art img');
    const tag = document.querySelector('#roster-grid .hc-team');
    const det = document.querySelector('.roster-detail');
    return {
      filter: im ? getComputedStyle(im).filter : 'none',
      tagTop: tag ? getComputedStyle(tag).top : 'none',
      detailFade: det ? getComputedStyle(det, '::after').content : 'none',
      quickbarDisplay: getComputedStyle(document.querySelector('#rd-quickbar')).display,
    };
  });
  check('B3-7 立绘暖调滤镜 + 上阵标签移离腿部 + 详情底部渐隐', /contrast\(1\.05\)/.test(b3c.filter) && parseFloat(b3c.tagTop) <= 26 && b3c.detailFade !== 'none' && b3c.quickbarDisplay === 'none', JSON.stringify(b3c));
  await page.screenshot({ path: path.join(OUT, 'r2-desktop-roster.png') });

  /* ================= 手机竖屏 390×844 ================= */
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => UI.go('hub'));
  await page.waitForTimeout(500);
  const hubP = await hubMetrics();
  check('R2-01 主城 390×844 顶栏贴顶且高度 < 90（单行）', hubP.tb.top < 40 && hubP.tb.height < 90, `top=${hubP.tb.top.toFixed(1)} h=${hubP.tb.height.toFixed(1)}`);
  check('R2-01 主城 390×844 顶栏与全部 .hotspot 零碰撞', hubP.hitCount === 0 && hubP.spots.length === 3, `hit=[${hubP.hit.join(',')}]`);
  check('R2-01 主城 390×844 全部牌匾/按钮在视口内（含水平钳制）', hubP.out.length === 0, hubP.spots.map(s => `${s.go}:${Math.round(s.left)}-${Math.round(s.right)}`).join(' '));
  check('B3-9 竖屏 Toast 位于顶栏下方不碰撞', hubP.toastTop >= hubP.tb.bottom, `toastTop=${hubP.toastTop} topbarBottom=${hubP.tb.bottom.toFixed(1)}`);
  await page.screenshot({ path: path.join(OUT, 'r2-portrait-hub.png') });

  // R2-07 竖屏标题层次
  await page.evaluate(() => UI.go('title'));
  await page.waitForTimeout(500);
  const titleP = await page.evaluate(() => {
    const tv = document.querySelector('.title-vertical').getBoundingClientRect();
    const tc = document.querySelector('.title-card').getBoundingClientRect();
    const foot = document.querySelector('.title-foot');
    const fs = foot ? getComputedStyle(foot) : null;
    return { tvTop: tv.top, tvBottom: tv.bottom, tcTop: tc.top, tcBottom: tc.bottom, vh: innerHeight, footColor: fs ? fs.color : '', lines: Math.round(document.querySelector('.title-vertical').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('.title-vertical')).fontSize)) };
  });
  check('R2-07 竖屏标题：大标题在上、开局卡片在下且完整在视口内（单行）', titleP.tvBottom <= titleP.tcTop && titleP.tcBottom <= titleP.vh && titleP.tvTop > 0 && titleP.lines <= 2, JSON.stringify(titleP));
  await page.screenshot({ path: path.join(OUT, 'r2-portrait-title.png') });
  await page.evaluate(() => UI.go('hub'));
  await page.waitForTimeout(300);

  // 竖屏布阵 / 战斗
  await page.evaluate(() => UI.go('journey', { select: 1, elite: false }));
  await page.waitForTimeout(400);
  await page.click('[data-go-battle]');
  await waitFor(page, () => document.querySelector('#btn-start-battle') !== null || document.querySelector('#story-skip') !== null, 4000, 'p deploy');
  if (await page.$('#story-skip')) { await page.click('#story-skip'); await waitFor(page, () => document.querySelector('#btn-start-battle') !== null, 4000, 'p deploy2'); }
  await page.waitForTimeout(400);
  const pDeploy = await page.evaluate(() => {
    const btn = document.querySelector('#btn-start-battle').getBoundingClientRect();
    const tray = document.querySelector('#deploy-tray');
    const ts = getComputedStyle(tray);
    return { btnLeft: btn.left, btnRight: btn.right, btnTop: btn.top, btnBottom: btn.bottom, vw: innerWidth, vh: innerHeight, wrap: ts.flexWrap, ox: ts.overflowX };
  });
  check('B3-8/9 竖屏布阵：开战按钮常驻可见（sticky），托盘单行横滚', pDeploy.btnLeft >= 0 && pDeploy.btnRight <= pDeploy.vw && pDeploy.btnBottom <= pDeploy.vh && pDeploy.wrap === 'nowrap' && pDeploy.ox === 'auto', JSON.stringify(pDeploy));
  await page.screenshot({ path: path.join(OUT, 'r2-portrait-deploy.png') });
  await page.click('#btn-start-battle');
  await waitFor(page, () => { const st = Battle.getState(); return st && st.phase === 'player' && st.round === 1; }, 12000, 'p bonds');
  await page.waitForTimeout(400);
  const pBattle = await page.evaluate(() => {
    const top = document.querySelector('#screen-battle .battle-top');
    const title = top.querySelector('.bt-title').getBoundingClientRect();
    const btns = [...top.querySelectorAll('.bt-btn')].map(x => x.getBoundingClientRect());
    const overlap = btns.some(r => r.left < title.right - 1 && r.right > title.left + 1 && r.top < title.bottom - 1 && r.bottom > title.top + 1);
    const minH = Math.min(...btns.map(r => r.height));
    const sum = document.querySelector('#bt-summary');
    const ss = sum ? getComputedStyle(sum) : null;
    return { overlap, minH, btnRight: Math.max(...btns.map(r => r.right)), vw: innerWidth, summary: ss ? ss.display + '|' + sum.innerText : 'none', roundShown: getComputedStyle(top.querySelector('.bt-round')).display };
  });
  check('B3-9 竖屏战斗顶栏单行不重叠、.bt-btn ≥44px、回合简条可见', !pBattle.overlap && pBattle.minH >= 44 && pBattle.btnRight <= pBattle.vw && pBattle.summary.startsWith('flex') && /敌/.test(pBattle.summary) && pBattle.roundShown === 'none', JSON.stringify(pBattle));
  await page.screenshot({ path: path.join(OUT, 'r2-portrait-battle.png') });

  // 竖屏名册 + 底部常驻条 + 抽屉
  await page.evaluate(() => UI.go('roster'));
  await page.waitForTimeout(600);
  const pRoster = await page.evaluate(() => {
    const qb = document.querySelector('#rd-quickbar');
    const r = qb.getBoundingClientRect();
    const det = document.querySelector('.roster-detail');
    const slot = document.querySelector('#roster-body .ts-slot button');
    return { display: getComputedStyle(qb).display, bottom: r.bottom, top: r.top, vh: innerHeight, text: qb.innerText.replace(/\n/g, ' '), detailDisplay: getComputedStyle(det).display, slotCount: document.querySelectorAll('#roster-body .ts-slot button').length };
  });
  check('B3-9 竖屏名册底部常驻操作条可见、详情默认收起', pRoster.display === 'flex' && pRoster.bottom <= pRoster.vh + 1 && pRoster.top < pRoster.vh - 30 && /升级/.test(pRoster.text) && /详情/.test(pRoster.text) && pRoster.detailDisplay === 'none', JSON.stringify({ ...pRoster, text: pRoster.text.slice(0, 40) }));
  await page.screenshot({ path: path.join(OUT, 'r2-portrait-roster.png') });
  await page.click('#rd-quickbar [data-sheet]');
  await page.waitForTimeout(400);
  const pSheet = await page.evaluate(() => {
    const body = document.querySelector('#roster-body');
    const det = document.querySelector('.roster-detail');
    const r = det.getBoundingClientRect();
    const slots = [...document.querySelectorAll('#roster-body .ts-slot button')].map(x => x.getBoundingClientRect());
    const small = slots.filter(s => s.width < 44 || s.height < 44).length;
    return { open: body.classList.contains('sheet-open'), display: getComputedStyle(det).display, top: r.top, bottom: r.bottom, vh: innerHeight, slots: slots.length, small, label: document.querySelector('#rd-quickbar [data-sheet]').innerText };
  });
  check('B3-9 竖屏名册「详情」弹出底部抽屉，.ts-slot 下阵按钮 ≥44px', pSheet.open && pSheet.display !== 'none' && pSheet.bottom <= pSheet.vh + 1 && pSheet.top >= 0 && pSheet.label === '收起' && pSheet.small === 0, JSON.stringify(pSheet));
  await page.screenshot({ path: path.join(OUT, 'r2-portrait-roster-sheet.png') });
  await page.click('#rd-quickbar [data-sheet]');
  await page.waitForTimeout(300);

  /* ================= 手机横屏 844×390 ================= */
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(400);
  await page.evaluate(() => UI.go('journey', { select: 1, elite: false }));
  await page.waitForTimeout(400);
  await page.click('[data-go-battle]');
  await waitFor(page, () => document.querySelector('#btn-start-battle') !== null || document.querySelector('#story-skip') !== null, 4000, 'l deploy');
  if (await page.$('#story-skip')) { await page.click('#story-skip'); await waitFor(page, () => document.querySelector('#btn-start-battle') !== null, 4000, 'l deploy2'); }
  await page.waitForTimeout(500);
  const lDeploy = await page.evaluate(() => {
    const tray = document.querySelector('#deploy-tray');
    const ts = getComputedStyle(tray);
    const items = [...tray.children].map(x => x.getBoundingClientRect()).filter(r => r.width > 0);
    const centers = items.map(r => r.top + r.height / 2);
    const rows = Math.max(...centers) - Math.min(...centers) > 24 ? 2 : 1;
    const btn = document.querySelector('#btn-start-battle').getBoundingClientRect();
    const cv = document.querySelector('#battle-canvas').getBoundingClientRect();
    return { trayWrap: ts.flexWrap, trayOX: ts.overflowX, rows, items: items.length, btnRight: btn.right, btnBottom: btn.bottom, vw: innerWidth, vh: innerHeight, cvW: cv.width };
  });
  check('B3-8 横屏布阵：托盘单行横滚无孤儿折行，开战按钮在视口内', lDeploy.trayWrap === 'nowrap' && lDeploy.trayOX === 'auto' && lDeploy.rows === 1 && lDeploy.items >= 5 && lDeploy.btnRight <= lDeploy.vw && lDeploy.btnBottom <= lDeploy.vh && lDeploy.cvW / lDeploy.vw >= 0.60, JSON.stringify(lDeploy));
  await page.screenshot({ path: path.join(OUT, 'r2-landscape-deploy.png') });
  await page.click('#btn-start-battle');
  await waitFor(page, () => { const st = Battle.getState(); return st && st.phase === 'player' && st.round === 1; }, 12000, 'l bonds');
  await page.waitForTimeout(400);
  const lBattle = await page.evaluate(() => {
    const cv = document.querySelector('#battle-canvas').getBoundingClientRect();
    const cbar = document.querySelector('.cmdbar');
    const cs = getComputedStyle(cbar);
    const strip = document.querySelector('.unit-strip');
    const sr = strip.getBoundingClientRect();
    const stage = document.querySelector('.battle-stage-wrap').getBoundingClientRect();
    const btns = [...document.querySelectorAll('#screen-battle .bt-btn')].map(x => x.getBoundingClientRect());
    return { cvW: cv.width, cvH: cv.height, vw: innerWidth, vh: innerHeight, ratio: cv.width / innerWidth, area: cv.width * cv.height, cbarWrap: cs.flexWrap, gridCols: getComputedStyle(document.querySelector('#screen-battle')).gridTemplateColumns, minBtn: Math.min(...btns.map(r => r.height)), stripDir: getComputedStyle(strip).flexDirection, stripW: sr.width, stripLeft: sr.left, stageLeft: stage.left };
  });
  check('B3-8 横屏战斗：名册侧栏纵列 + 画布宽度占比 ≥ 60%（原 52%）、cmdbar 单行', lBattle.ratio >= 0.60 && lBattle.cbarWrap === 'nowrap' && lBattle.stripDir === 'column' && lBattle.stripW > 0 && lBattle.stripW < 140 && lBattle.stripLeft < lBattle.stageLeft, `canvas=${lBattle.cvW.toFixed(1)}×${lBattle.cvH.toFixed(1)} ratio=${(lBattle.ratio * 100).toFixed(1)}% area=${Math.round(lBattle.area)} stripW=${lBattle.stripW.toFixed(0)} cols=${lBattle.gridCols}`);
  await page.screenshot({ path: path.join(OUT, 'r2-landscape-battle.png') });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);

  /* ---------- 收尾：错误统计 ---------- */
  const unexpectedConsole = consoleErrs.filter(t => !/songjiang\.webp|ERR_FAILED|Failed to load resource/.test(t));
  check('全流程 0 pageerror', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('全流程 0 console error（排除 R2-05 故意 abort 的 Q 版图）', unexpectedConsole.length === 0, unexpectedConsole.slice(0, 3).join(' | '));

  await b.close();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n[r2] ${pass}/${results.length} PASS`);
})();
