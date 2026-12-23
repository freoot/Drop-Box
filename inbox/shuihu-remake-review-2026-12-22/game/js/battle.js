/* 战棋战斗：规则引擎 + Canvas 渲染 + 战斗界面 */
const Battle = (() => {
  const COLS = 8, ROWS = 4, W = 1280, H = 720;
  const MAX_ROUND = 30;
  // 棋盘梯形几何（逻辑像素，对应战场绘景的木台）
  const Y_TOP = 238, Y_BOT = 592, L_TOP = 196, R_TOP = 1086, L_BOT = 86, R_BOT = 1196;
  const ROW_Y = [238, 318, 404, 494, 592];

  const ENEMY_TYPES = {
    vanguard: { img: 'enemy-vanguard', name: '刀盾手', role: '战士', hp: 190, atk: 31, move: 3, range: 1, quality: 'blue' },
    archer: { img: 'enemy-archer', name: '弓手', role: '射手', hp: 130, atk: 31, move: 2, range: 3, quality: 'blue' },
    strategist: { img: 'enemy-strategist', name: '谋士', role: '谋士', hp: 125, atk: 32, move: 2, range: 3, quality: 'purple' },
    guard: { img: 'enemy-vanguard', name: '阵旗护卫', role: '战士', hp: 230, atk: 25, move: 2, range: 1, quality: 'purple', isGuard: true },
    scout: { img: 'enemy-vanguard', name: '巡粮哨长', role: '战士', hp: 280, atk: 34, move: 3, range: 1, quality: 'purple' },
    convoy: { img: 'enemy-vanguard', name: '精英押运官', role: '战士', hp: 760, atk: 38, move: 2, range: 1, quality: 'purple' },
  };
  const BOSS_IMG = {
    'boss-gao-qiu': 'boss-gao-qiu',
    'boss-zhu-chaofeng': 'enemy-vanguard',
    'boss-shi-wengong': 'enemy-archer',
    'boss-fang-la': 'enemy-strategist',
  };
  // 复用杂兵立绘的 3 位首领：用专属冠冕徽记 + 光环色区分
  const BOSS_AURA = {
    'boss-gao-qiu': '#ffd166',
    'boss-zhu-chaofeng': '#ff9a5a',
    'boss-shi-wengong': '#8fe07a',
    'boss-fang-la': '#a86ed6',
  };
  const LINEUPS = {
    1: [['scout', 5, 1], ['vanguard', 5, 2], ['archer', 6, 0], ['strategist', 7, 2]],
    2: [['boss-gao-qiu', 6, 1], ['vanguard', 5, 1], ['vanguard', 5, 2], ['archer', 6, 2], ['strategist', 7, 1]],
    3: [['convoy', 5, 0], ['archer', 6, 0], ['archer', 6, 1], ['vanguard', 5, 1], ['vanguard', 5, 2], ['strategist', 7, 2]],
    4: [['boss-zhu-chaofeng', 6, 1], ['guard', 5, 1], ['guard', 5, 2], ['archer', 6, 2], ['vanguard', 5, 0]],
    5: [['boss-shi-wengong', 6, 0], ['archer', 6, 1], ['archer', 6, 2], ['vanguard', 5, 1], ['vanguard', 5, 2]],
    6: [['boss-fang-la', 6, 1], ['strategist', 6, 2], ['strategist', 7, 1], ['vanguard', 5, 1], ['vanguard', 5, 2]],
  };
  const DEPLOY_PREF = {
    '战士': [[2, 1], [2, 2], [2, 0], [2, 3], [1, 1], [1, 2], [1, 0], [1, 3]],
    '射手': [[1, 1], [1, 2], [1, 0], [1, 3], [0, 1], [0, 2], [2, 1], [2, 2]],
    '谋士': [[1, 1], [1, 2], [1, 0], [1, 3], [0, 1], [0, 2], [2, 1], [2, 2]],
  };

  const el = {};
  let ctx = null, canvas = null, dpr = 1;
  let st = null;            // 战斗状态
  let opts = null;          // open() 传入参数
  let raf = 0, lastNow = 0, t0 = 0;
  let busy = false;
  let auto = false, speed = 1;
  let hover = null;
  let sessionId = 0;        // 战斗会话代次：open()/dismiss() 递增，异步恢复后据此校验是否已作废
  const imgCache = new Map();
  const anim = { clock: 0, shake: 0, effects: [], floats: [], projectiles: [], tweens: [], hitstop: 0 };
  const stale = (sid) => sid !== sessionId || !st;

  /* ---------------- 工具 ---------------- */
  const sleep = (ms) => new Promise(r => setTimeout(r, Math.max(0, ms / speed)));
  const rnd = (a, b) => a + Math.random() * (b - a);
  function img(url) {
    if (!url) return null;
    if (imgCache.has(url)) return imgCache.get(url);
    const im = new Image();
    im.onload = () => { im._ok = true; };
    im.onerror = () => { im._ok = false; };
    im.src = url;
    imgCache.set(url, im);
    return im;
  }
  function preload(urls) { urls.forEach(u => img(u)); }

  /* ---------------- 棋盘几何 ---------------- */
  function edgeAt(y) {
    const f = (y - Y_TOP) / (Y_BOT - Y_TOP);
    return { L: L_TOP + (L_BOT - L_TOP) * f, R: R_TOP + (R_BOT - R_TOP) * f };
  }
  function cellCorners(c, r) {
    const y0 = ROW_Y[r], y1 = ROW_Y[r + 1];
    const e0 = edgeAt(y0), e1 = edgeAt(y1);
    const x = (e, cc) => e.L + (e.R - e.L) * (cc / COLS);
    return [
      { x: x(e0, c), y: y0 }, { x: x(e0, c + 1), y: y0 },
      { x: x(e1, c + 1), y: y1 }, { x: x(e1, c), y: y1 },
    ];
  }
  function cellCenter(c, r) {
    const y0 = ROW_Y[r], y1 = ROW_Y[r + 1];
    const ym = (y0 + y1) / 2;
    const e = edgeAt(ym);
    const x = e.L + (e.R - e.L) * ((c + 0.5) / COLS);
    return { x, y: ym };
  }
  function rowScale(r) { return 0.74 + r * 0.1; }
  function pointToCell(x, y) {
    if (y < Y_TOP || y > Y_BOT) return null;
    let r = ROWS - 1;
    for (let i = 0; i < ROWS; i++) if (y >= ROW_Y[i] && (y < ROW_Y[i + 1] || i === ROWS - 1)) { r = i; break; }
    const e = edgeAt(y);
    const fx = (x - e.L) / (e.R - e.L);
    if (fx < 0 || fx >= 1) return null;
    return { c: Math.floor(fx * COLS), r };
  }
  function cellKey(c, r) { return c + ',' + r; }
  function parseKey(k) { const [c, r] = k.split(',').map(Number); return { c, r }; }

  /* ---------------- 单位构造 ---------------- */
  function makeAlly(entry, idx) {
    const h = entry.hero, level = entry.level, s = entry.stats;
    const unit = {
      uid: 'a' + idx, side: 'ally', heroId: h.id, ref: h, level,
      name: h.name, epithet: h.epithet, role: h.role, quality: h.quality,
      hp: s.hp, maxHp: s.hp, atk: s.atk, move: s.move, range: s.range,
      col: 0, row: 0, shield: 0, statuses: {}, moved: false, acted: false, alive: true, dying: false,
      passive: h.passive, boss: null,
      skills: h.skills.map((sd, i) => ({ def: sd, used: false, unlocked: i === 0 || level >= LEVEL_UNLOCK_SKILL2 })),
      sheet: h.q ? `assets/q/${h.q}-sheet.webp` : null,
      img: h.q ? `assets/q/${h.q}.webp` : `assets/heroes/${h.id}.webp`,
      phase: Math.random() * 6.28,
      vx: 0, vy: 0, frame: 0, visAlpha: 1, flash: 0, rot: 0, vscale: 1, shakeX: 0,
    };
    return unit;
  }
  function makeEnemy(spec, idx, chapterId, elite) {
    const [key, col, row] = spec;
    const scale = (1 + 0.15 * (chapterId - 1)) * (elite ? 1.38 : 1);
    let u;
    if (key.startsWith('boss-')) {
      const b = DB.bosses[key];
      u = {
        uid: 'e' + idx, side: 'enemy', heroId: key, ref: b,
        name: b.name, epithet: b.epithet, role: b.role, quality: 'red',
        hp: Math.round(b.hp * (elite ? 1.38 : 1)), maxHp: Math.round(b.hp * (elite ? 1.38 : 1)),
        atk: Math.round(b.atk * (elite ? 1.38 : 1)), move: b.move, range: b.range,
        shield: 0, statuses: {}, moved: false, acted: false, alive: true, dying: false,
        passive: null, boss: b, mech: b.mechanic, skills: [],
        sheet: null, img: `assets/portraits/${BOSS_IMG[key] || 'enemy-vanguard'}.webp`,
        phase: Math.random() * 6.28,
        vx: 0, vy: 0, frame: 0, visAlpha: 1, flash: 0, rot: 0, vscale: 1, shakeX: 0,
      };
      u.isBoss = true;
    } else {
      const t = ENEMY_TYPES[key];
      const hp = Math.round(t.hp * scale), atk = Math.round(t.atk * scale);
      u = {
        uid: 'e' + idx, side: 'enemy', heroId: key, ref: t,
        name: t.name, epithet: '', role: t.role, quality: t.quality,
        hp, maxHp: hp, atk, move: t.move, range: t.range,
        shield: 0, statuses: {}, moved: false, acted: false, alive: true, dying: false,
        passive: null, boss: null, guard: !!t.isGuard, skills: [],
        sheet: null, img: `assets/portraits/${t.img}.webp`,
        phase: Math.random() * 6.28,
        vx: 0, vy: 0, frame: 0, visAlpha: 1, flash: 0, rot: 0, vscale: 1, shakeX: 0,
      };
    }
    u.col = col; u.row = row;
    return u;
  }

  /* ---------------- DOM ---------------- */
  function buildDOM() {
    const root = document.getElementById('screen-battle');
    root.innerHTML = `
      <div class="battle-top">
        <div class="bt-title">
          <span class="bt-ch" id="bt-ch"></span>
          <span class="bt-round" id="bt-round"></span>
          <span class="phase-pill deploy" id="bt-phase">布阵</span>
        </div>
        <div class="spacer"></div>
        <button class="bt-btn" id="bt-auto" title="自动战斗">▶ 自动</button>
        <button class="bt-btn" id="bt-speed" title="战斗速度">速度 ×1</button>
        <button class="bt-btn" id="bt-help" title="规则">规则</button>
        <button class="bt-btn" id="bt-retreat" title="退出战斗">撤退</button>
      </div>
      <div class="battle-stage-wrap">
        <div class="battle-summary" id="bt-summary"></div>
        <div class="battle-stage" id="battle-stage">
          <canvas id="battle-canvas"></canvas>
          <div class="battle-banner" id="battle-banner"></div>
          <div class="bond-banner" id="bond-banner"></div>
          <div class="stage-hint" id="stage-hint"></div>
        </div>
      </div>
      <div class="battle-bottom">
        <div class="unit-strip" id="unit-strip"></div>
        <div class="deploy-tray" id="deploy-tray"></div>
        <div class="cmdbar" id="cmdbar"></div>
      </div>`;
    el.root = root;
    el.ch = root.querySelector('#bt-ch');
    el.round = root.querySelector('#bt-round');
    el.phase = root.querySelector('#bt-phase');
    el.auto = root.querySelector('#bt-auto');
    el.speed = root.querySelector('#bt-speed');
    el.help = root.querySelector('#bt-help');
    el.retreat = root.querySelector('#bt-retreat');
    el.stage = root.querySelector('#battle-stage');
    el.canvas = root.querySelector('#battle-canvas');
    el.banner = root.querySelector('#battle-banner');
    el.hint = root.querySelector('#stage-hint');
    el.bond = root.querySelector('#bond-banner');
    el.summary = root.querySelector('#bt-summary');
    el.strip = root.querySelector('#unit-strip');
    el.tray = root.querySelector('#deploy-tray');
    el.cmdbar = root.querySelector('#cmdbar');
    canvas = el.canvas; ctx = canvas.getContext('2d');
    el.auto.addEventListener('click', () => toggleAuto());
    el.speed.addEventListener('click', () => cycleSpeed());
    el.help.addEventListener('click', () => { if (opts && opts.onHelp) opts.onHelp(); else showInlineHelp(); });
    el.retreat.addEventListener('click', () => { if (opts && opts.onRetreat) opts.onRetreat(); });
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', e => {
      const pt = pointerCell(e);
      hover = pt;
    });
    canvas.addEventListener('pointerleave', () => { hover = null; });
    window.addEventListener('resize', resizeCanvas);
  }
  function resizeCanvas() {
    if (!canvas) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.round(W * dpr), bh = Math.round(H * dpr);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
  }
  function pointerCell(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * W;
    const y = (e.clientY - r.top) / r.height * H;
    return pointToCell(x, y);
  }
  function canvasPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }

  /* ---------------- 状态辅助 ---------------- */
  const unitAt = (c, r) => st.units.find(u => u.alive && u.col === c && u.row === r);
  const aliveOf = side => st.units.filter(u => u.alive && u.side === side);
  const getSel = () => st.sel ? st.units.find(u => u.uid === st.sel) : null;
  const manhattan = (a, b) => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
  function inBounds(c, r) { return c >= 0 && c < COLS && r >= 0 && r < ROWS; }

  function bfs(u) {
    const start = cellKey(u.col, u.row);
    const dist = new Map([[start, 0]]), prev = new Map();
    const q = [{ c: u.col, r: u.row }];
    const blocked = new Set();
    for (const o of st.units) if (o.alive && o.uid !== u.uid) blocked.add(cellKey(o.col, o.row));
    while (q.length) {
      const cur = q.shift();
      const d = dist.get(cellKey(cur.c, cur.r));
      if (d >= u.move) continue;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = cur.c + dc, nr = cur.r + dr;
        if (!inBounds(nc, nr)) continue;
        const k = cellKey(nc, nr);
        if (blocked.has(k) || dist.has(k)) continue;
        dist.set(k, d + 1); prev.set(k, cellKey(cur.c, cur.r));
        q.push({ c: nc, r: nr });
      }
    }
    return { dist, prev };
  }
  function reachableFor(u) {
    const { dist } = bfs(u);
    const out = [];
    for (const [k, d] of dist) {
      if (d === 0) continue;
      const { c, r } = parseKey(k);
      out.push({ c, r, d });
    }
    return out;
  }
  function pathFrom(startKey, targetKey, prev) {
    const path = [];
    let k = targetKey;
    while (k && k !== startKey) { path.push(parseKey(k)); k = prev.get(k); }
    return path.reverse();
  }
  function isAdjacentAllyCount(u) {
    let n = 0;
    for (const o of st.units) if (o.alive && o !== u && o.side === u.side && manhattan(o, u) === 1) n++;
    return n;
  }

  /* ---------------- 技能范围 ---------------- */
  // 有效范围：数据缺失或为 single 时按效果类型补齐（群攻/灼烧→周围一格，贯穿→同横排）
  function skillShapeOf(e) {
    if (e.shape && e.shape !== 'single') return e.shape;
    if (e.type === 'cleave' || e.type === 'burn') return 'square9';
    if (e.type === 'pierce') return 'line';
    return e.shape || 'single';
  }
  function areaCells(shape, u, tc, tr) {
    const out = new Set();
    const add = (c, r) => { if (inBounds(c, r)) out.add(cellKey(c, r)); };
    const dirC = Math.sign(tc - u.col), dirR = Math.sign(tr - u.row);
    switch (shape) {
      case 'line2': add(tc, tr); add(tc + dirC, tr + dirR); break;
      case 'fan':
        // 目标及其身后扇形三格（前方扇形四格）
        add(tc, tr);
        if (Math.abs(tc - u.col) >= Math.abs(tr - u.row)) { add(tc + dirC, tr); add(tc + dirC, tr - 1); add(tc + dirC, tr + 1); }
        else { add(tc, tr + dirR); add(tc - 1, tr + dirR); add(tc + 1, tr + dirR); }
        break;
      case 'xcross': add(tc, tr); [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => add(tc + a, tr + b)); break;
      case 'cross5': add(tc, tr); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => add(tc + a, tr + b)); break;
      case 'column': for (let r2 = 0; r2 < ROWS; r2++) add(tc, r2); break;
      case 'row': for (let c2 = 0; c2 < COLS; c2++) add(c2, tr); break;
      case 'line':
        // 同横排贯穿（自身至目标）；跨行时仅命中目标格
        if (u.row === tr) { const a = Math.min(u.col, tc), b = Math.max(u.col, tc); for (let c2 = a; c2 <= b; c2++) add(c2, tr); }
        else add(tc, tr);
        break;
      case 'six': for (let dc = -1; dc <= 1; dc++) for (let dr = 0; dr <= 1; dr++) add(tc + dc, tr + dr); break;
      case 'ring8': for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) if (dc || dr) add(tc + dc, tr + dr); break;
      case 'square9': for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) add(tc + dc, tr + dr); break;
      case 'all': for (let c2 = 0; c2 < COLS; c2++) for (let r2 = 0; r2 < ROWS; r2++) add(c2, r2); break;
      default: add(tc, tr);
    }
    return [...out];
  }
  function validSkillTargets(u, def) {
    const out = [];
    const wantAlly = def.target === 'ally_single';
    const shape = skillShapeOf(def.e);
    for (const o of st.units) {
      if (!o.alive || o.side !== (wantAlly ? 'ally' : 'enemy')) continue;
      if (manhattan(u, o) > def.range) continue;
      if (shape === 'ring8' && !wantAlly) {
        // ring8 不含中心格：若周围八格没有任何敌人则不是合法落点，避免空大
        const cells = areaCells('ring8', u, o.col, o.row);
        if (!st.units.some(x => x.alive && x.side === 'enemy' && cells.includes(cellKey(x.col, x.row)))) continue;
      }
      out.push(cellKey(o.col, o.row));
    }
    return out;
  }

  /* ---------------- 开战 / 复位 ---------------- */
  function open(o) {
    opts = o;
    sessionId++;
    if (!el.root) buildDOM();
    resizeCanvas();
    lastStripSig = '';
    // 重置动画
    anim.clock = 0; anim.shake = 0; anim.effects = []; anim.floats = []; anim.projectiles = []; anim.tweens = []; anim.hitstop = 0;
    auto = false; speed = 1; busy = false; hover = null;
    el.auto.classList.remove('on'); el.auto.textContent = '▶ 自动';
    el.speed.textContent = '速度 ×1';
    const chapter = DB.chapterById[o.chapterId];
    const elite = !!o.elite;
    const units = [];
    // 我方
    o.team.forEach((entry, i) => units.push(makeAlly(entry, i)));
    // 布阵初始站位
    const used = new Set();
    for (const u of units) {
      const prefs = DEPLOY_PREF[u.role] || DEPLOY_PREF['战士'];
      for (const [c, r] of prefs) {
        if (!used.has(cellKey(c, r))) { u.col = c; u.row = r; used.add(cellKey(c, r)); break; }
      }
    }
    // 敌方
    (LINEUPS[o.chapterId] || LINEUPS[1]).forEach((spec, i) => units.push(makeEnemy(spec, i, o.chapterId, elite)));
    st = {
      opts: { chapterId: o.chapterId, elite, chapter },
      units, round: 1, phase: 'deploy',
      sel: null, mode: 'idle', skillIdx: 0,
      reachable: [], tacticalHint: '',
      auto, speed, marks: [], tacticianUsed: false,
      stats: { dmgDealt: 0, kills: 0, rounds: 0 },
    };
    el.ch.textContent = `第${'一二三四五六'[o.chapterId - 1]}章 · ${chapter.name}${elite ? '（精英）' : ''}`;
    // 预加载用到的图
    const urls = [];
    units.forEach(u => { if (u.sheet) urls.push(u.sheet); urls.push(u.img); });
    urls.push('assets/bg/battlefield.jpg');
    preload(urls);
    viewBattle();
    Sound.setTrack(chapter.bossId ? 'boss' : 'battle', 0.38);
    refreshUI();
    startLoop();
  }

  function viewBattle() {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    el.root.classList.add('active');
    requestAnimationFrame(resizeCanvas);
  }
  function close() {
    stopLoop();
    if (el.root) el.root.classList.remove('active');
  }

  function startLoop() {
    stopLoop();
    lastNow = performance.now(); t0 = lastNow;
    raf = requestAnimationFrame(frame);
  }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  /* ---------------- 输入 ---------------- */
  function onPointerDown(e) {
    if (!st) return;
    e.preventDefault();
    const cell = pointerCell(e);
    if (!cell) return;
    onCellClick(cell.c, cell.r);
  }

  function onCellClick(c, r) {
    if (!st || st.phase === 'over' || busy) return;
    if (auto && st.phase === 'player') return;
    const u = unitAt(c, r);
    if (st.phase === 'deploy') {
      const sel = getSel();
      if (sel && sel.side === 'ally') {
        if (c <= 2) {
          if (!u) {
            sel.col = c; sel.row = r;
            Sound.play('select');
            refreshUI();
          } else if (u !== sel) {
            const tc = sel.col, tr = sel.row;
            sel.col = u.col; sel.row = u.row; u.col = tc; u.row = tr;
            Sound.play('select');
            refreshUI();
          }
        } else if (u) {
          // 布阵期点击敌军：查看其情报与首领机制
          st.sel = u.uid; Sound.play('select'); refreshUI();
        } else {
          toast('只能布在左侧三列蓝格内');
          Sound.play('error');
        }
      } else if (u) {
        st.sel = st.sel === u.uid ? null : u.uid; Sound.play('select'); refreshUI();
      }
      return;
    }
    if (st.phase !== 'player') return;

    const sel = getSel();
    if (st.mode === 'skill' && sel && sel.side === 'ally' && sel.alive) {
      const sk = sel.skills[st.skillIdx];
      const key = cellKey(c, r);
      if (sk && validSkillTargets(sel, sk.def).includes(key)) {
        doSkill(sel, st.skillIdx, c, r);
      } else {
        st.mode = 'idle'; Sound.play('cancel'); refreshUI();
      }
      return;
    }
    if (u && u.alive) {
      if (u.side === 'ally') {
        st.sel = u.uid; st.mode = 'idle';
        Sound.play('select');
        refreshUI();
        return;
      }
      // 敌人
      if (sel && sel.side === 'ally' && sel.alive && !sel.acted && manhattan(sel, u) <= sel.range) {
        doAttack(sel, u);
      } else {
        st.sel = u.uid; st.mode = 'idle';
        Sound.play('select');
        refreshUI();
      }
      return;
    }
    // 空格
    if (sel && sel.side === 'ally' && sel.alive && !sel.acted && !sel.moved) {
      const rc = st.reachable.find(x => x.c === c && x.r === r);
      if (rc) { doMove(sel, rc); return; }
    }
    // 点原位撤回走位
    if (sel && sel.side === 'ally' && sel.alive && !sel.acted && sel.moved && sel.moveFrom && sel.moveFrom.c === c && sel.moveFrom.r === r) {
      undoMove(); return;
    }
    if (sel) { st.sel = null; st.mode = 'idle'; refreshUI(); }
  }

  function selectUnit(uid) {
    if (!st || busy || st.phase === 'over') return;
    if (auto && st.phase === 'player') return;
    const u = st.units.find(x => x.uid === uid && x.alive);
    if (!u) return;
    st.sel = uid; st.mode = 'idle';
    Sound.play('select');
    refreshUI();
  }

  /* ---------------- 玩家操作 ---------------- */
  async function doMove(u, rc) {
    const sid = sessionId;
    if (busy || !u.alive || u.moved || u.acted) return;
    const { prev } = bfs(u);
    const path = pathFrom(cellKey(u.col, u.row), cellKey(rc.c, rc.r), prev);
    if (!path.length) return;
    busy = true; st.mode = 'idle';
    const from = { c: u.col, r: u.row };
    await walkAlong(u, path);
    if (stale(sid)) return;
    u.col = rc.c; u.row = rc.r; u.moved = true; u.moveFrom = from;
    st.reachable = [];
    busy = false;
    Sound.play('step');
    refreshUI();
  }

  async function walkAlong(u, path) {
    const sid = sessionId;
    for (const step of path) {
      if (stale(sid)) return;
      const a = cellCenter(u.col, u.row), b = cellCenter(step.c, step.r);
      const dx = b.x - a.x, dy = b.y - a.y;
      u.frame = u.frame === 1 ? 2 : 1;
      await tween(u, { vx: dx, vy: dy }, 150, 'linear', () => { u.col = step.c; u.row = step.r; u.vx = 0; u.vy = 0; });
      if (stale(sid)) return;
      u.frame = u.frame === 1 ? 2 : 1; // 交替步行帧
      Sound.play('step');
    }
    u.frame = 0;
  }

  async function undoMove() {
    const sid = sessionId;
    const u = getSel();
    if (busy || !u || u.acted || !u.moved || !u.moveFrom) return;
    if (unitAt(u.moveFrom.c, u.moveFrom.r)) { toast('原位已被占据，无法撤回'); return; }
    busy = true;
    const dest = u.moveFrom;
    const { prev } = bfs(u);
    let path = pathFrom(cellKey(u.col, u.row), cellKey(dest.c, dest.r), prev);
    if (!path.length) path = [{ c: dest.c, r: dest.r }];
    await walkAlong(u, path);
    if (stale(sid)) return;
    u.col = dest.c; u.row = dest.r; u.moved = false; u.moveFrom = null;
    busy = false; Sound.play('cancel');
    refreshUI();
  }

  async function doAttack(u, target, autoCall = false) {
    const sid = sessionId;
    if ((busy && !autoCall) || !u.alive || !target.alive || u.acted) return;
    busy = true; st.mode = 'idle'; st.skillIdx = 0;
    const dist = manhattan(u, target);
    Sound.play(dist >= 2 ? 'arrow' : 'slash');
    u.frame = 3;
    // 近战前冲 / 远程原地
    if (dist <= 1) {
      const a = cellCenter(u.col, u.row), b = cellCenter(target.col, target.row);
      const dx = (b.x - a.x) * 0.42, dy = (b.y - a.y) * 0.42;
      await tween(u, { vx: dx, vy: dy }, 130, 'easeOut');
      if (stale(sid)) return;
      spawnSlash(b.x, b.y - 24 * rowScale(target.row), u.side === 'ally' ? '#ffe6a8' : '#ff9a8a');
      const r = calcDamage(u, target, { mult: 1, isNormal: true });
      applyHit(u, target, r);
      await sleep(220);
      if (stale(sid)) return;
      await tween(u, { vx: 0, vy: 0 }, 160, 'easeIn');
      if (stale(sid)) return;
    } else {
      await sleep(150);
      if (stale(sid)) return;
      spawnProjectile(u, target, u.role === '射手' ? 'arrow' : 'orb', u.side === 'ally' ? '#ffe6a8' : '#ff8f7f');
      await sleep(210);
      if (stale(sid)) return;
      const r = calcDamage(u, target, { mult: 1, isNormal: true });
      applyHit(u, target, r);
      await sleep(180);
      if (stale(sid)) return;
    }
    u.frame = 0;
    u.acted = true; u.moved = true;
    st.sel = null;
    busy = false;
    refreshUI();
    await postAction();
  }

  async function doSkill(u, idx, tc, tr, autoCall = false) {
    const sid = sessionId;
    const sk = u.skills[idx];
    if ((busy && !autoCall) || !u.alive || u.acted || !sk || !sk.unlocked || sk.used) return;
    const def = sk.def, e = def.e;
    const shape = skillShapeOf(e);
    const support = e.type === 'heal' || e.type === 'guard';
    const preCells = areaCells(shape, u, tc, tr);
    // 预检：范围技能若无任何有效目标，不消耗次数与行动
    const hasTarget = preCells.some(k => { const q = parseKey(k); const t = unitAt(q.c, q.r); return t && t.alive && t.side === (support ? 'ally' : 'enemy'); });
    if (!hasTarget) { if (!autoCall) { toast('该位置没有可作用的目标'); Sound.play('error'); } return; }
    busy = true; st.mode = 'idle';
    sk.used = true;
    u.frame = 4;
    const kind = skillFxKind(def);
    const cells = preCells.map(parseKey);
    const primary = unitAt(tc, tr);
    let targets = cells.map(({ c, r }) => unitAt(c, r)).filter(t => t && t.alive && t.side === (support ? 'ally' : 'enemy'));
    targets.sort((a, b) => (a === primary ? -1 : 0) - (b === primary ? -1 : 0));
    bannerSkill(u, def.name);
    hint(`「${def.name}」！`, 1200);
    // 施法者特效
    const uc = cellCenter(u.col, u.row);
    spawnRing(uc.x, uc.y, kindColor(kind), 16, 96);
    soundForKind(kind);
    u.frame = 4;
    await sleep(260);
    if (stale(sid)) return;
    // 目标逐格特效
    if (kind === 'thunder') {
      for (const t of targets) { const p = cellCenter(t.col, t.row); spawnBolt(p.x, p.y); spawnBurst(p.x, p.y - 20, '#cfe6ff', 10, 150); }
    } else if (kind === 'fire') {
      for (const t of targets) { const p = cellCenter(t.col, t.row); spawnBurst(p.x, p.y - 10, '#ff8a3c', 16, 190); spawnRing(p.x, p.y, '#ff7a2a', 12, 86); }
    } else if (kind === 'arrow') {
      for (const t of targets) spawnProjectile(u, t, 'arrow', '#ffe6a8', 0.8);
      await sleep(240);
      if (stale(sid)) return;
    } else if (kind === 'shield') {
      for (const t of targets) { const p = cellCenter(t.col, t.row); spawnDome(p.x, p.y, '#ffe08a'); }
    } else if (kind === 'heal') {
      for (const t of targets) { const p = cellCenter(t.col, t.row); spawnBurst(p.x, p.y - 10, '#8dffc0', 14, -110, 900); spawnRing(p.x, p.y, '#7fe3a2', 14, 80); }
    } else if (kind === 'rock') {
      for (const t of targets) { const p = cellCenter(t.col, t.row); spawnBurst(p.x, p.y - 30, '#c9a06a', 12, 120); spawnRing(p.x, p.y, '#d6b07a', 12, 84); }
    } else if (kind === 'slash') {
      const p = cellCenter(tc, tr);
      spawnSlash(p.x, p.y - 24 * rowScale(tr), u.side === 'ally' ? '#ffe6a8' : '#ff9a8a', 2.2);
      for (const t of targets) spawnBurst(cellCenter(t.col, t.row).x, cellCenter(t.col, t.row).y - 16, '#ffd27a', 8, 150);
    } else {
      for (const t of targets) { const p = cellCenter(t.col, t.row); spawnRing(p.x, p.y, '#c9a2ff', 14, 84); spawnBurst(p.x, p.y - 16, '#b58cff', 10, 140); }
    }
    await sleep(kind === 'thunder' || kind === 'fire' ? 160 : 80);
    if (stale(sid)) return;
    // 结算
    const stMap = { stun: 'stun', weaken: 'weaken', burn: 'burn', '眩晕': 'stun', '虚弱': 'weaken', '灼烧': 'burn' };
    const stKind = support ? null : (stMap[e.type] || stMap[e.status] || null);
    let anyHit = false;
    for (const t of targets) {
      if (stale(sid)) return;
      const isPrimary = (t === primary) || shape === 'ring8';
      if (support) {
        if (e.type === 'heal') {
          const amount = Math.round(t.maxHp * e.heal);
          healUnit(t, amount);
          Sound.play('heal');
          await sleep(110);
        } else {
          const amount = Math.round(t.maxHp * e.shield);
          t.shield = Math.max(t.shield, 0) + amount;
          addFloat(cellCenter(t.col, t.row).x, cellCenter(t.col, t.row).y - 92 * rowScale(t.row), `护盾 +${amount}`, '#9fe0ff', 20);
          Sound.play('shield');
          await sleep(90);
        }
        continue;
      }
      const mult = isPrimary ? e.mult : e.mult * e.splash;
      const r = calcDamage(u, t, { mult, isSkill: true });
      applyHit(u, t, r, { isSkill: true });
      anyHit = true;
      // 状态：范围/全场附带状态对全部命中目标生效（含 e.status 文本映射，如公孙胜「虚弱」）
      if (t.alive) {
        if (stKind) {
          applyStatus(t, stKind, e.dur || 1);
          Sound.play(stKind === 'stun' ? 'stun' : stKind === 'weaken' ? 'weaken' : 'fire');
        }
        // 谋士被动 奇谋制敌：对所有命中的敌人施加压制
        if (u.passive && u.passive.code === 'disruptor') applyStatus(t, 'atkDown', 1);
      }
      await sleep(90);
      if (stale(sid)) return;
    }
    // 运筹帷幄：全队首次伤害型技能，整次施法全部目标结算完毕后才消耗加成
    if (anyHit && u.side === 'ally' && !st.tacticianUsed && st.units.some(a => a.alive && a.side === 'ally' && a.passive && a.passive.code === 'tactician')) {
      st.tacticianUsed = true;
    }
    await sleep(260);
    if (stale(sid)) return;
    u.frame = 0;
    u.acted = true; u.moved = true;
    st.sel = null;
    busy = false;
    refreshUI();
    await postAction();
  }

  function skillFxKind(def) {
    const n = def.name + (def.description || '');
    if (def.e.type === 'guard') return 'shield';
    if (def.e.type === 'heal') return 'heal';
    if (/雷|电/.test(n)) return 'thunder';
    if (/火|焰|炎|江火|烧/.test(n)) return 'fire';
    if (/箭|矢|羽|射|穿杨/.test(n)) return 'arrow';
    if (/石|落/.test(n)) return 'rock';
    if (/刀|枪|斧|杖|斩|劈|贯|环|震/.test(n)) return 'slash';
    return 'magic';
  }
  function kindColor(k) {
    return { thunder: '#bfe0ff', fire: '#ff9a4a', arrow: '#ffe6a8', rock: '#d6b07a', slash: '#ffe6a8', shield: '#ffe08a', heal: '#8dffc0', magic: '#c9a2ff' }[k] || '#ffe6a8';
  }
  function soundForKind(k) {
    if (k === 'thunder') Sound.play('thunder');
    else if (k === 'fire') Sound.play('fire');
    else if (k === 'arrow') Sound.play('arrow');
    else if (k === 'shield' || k === 'heal') { /* 单独播放 */ }
    else Sound.play('magic');
  }

  function bannerSkill(u, name) {
    // 在施法者头顶弹出技能名
    const p = cellCenter(u.col, u.row);
    addFloat(p.x, p.y - 130 * rowScale(u.row), name, u.side === 'ally' ? '#ffe6a8' : '#ff9a8a', 24, false, 1200);
  }

  async function postAction() {
    const sid = sessionId;
    if (!st || st.phase === 'over') return;
    await flushBossRally();
    if (stale(sid) || st.phase === 'over') return;
    if (checkEnd()) return;
    const allies = aliveOf('ally');
    if (allies.length && allies.every(a => a.acted)) {
      await sleep(420);
      if (stale(sid)) return;
      endPlayerTurn();
    } else if (auto) {
      // 自动战斗统一由 autoNext 串行循环驱动；此处仅在有动作在途时唤醒（重复调用由循环锁去重）
      runAutoPlayerPhase();
    }
  }

  function endPlayerTurn() {
    if (!st || st.phase !== 'player' || busy) return;
    st.sel = null; st.mode = 'idle'; st.reachable = [];
    runEnemyPhase();
  }

  /* ---------------- 伤害与状态 ---------------- */
  function calcDamage(attacker, defender, o = {}) {
    let atk = attacker.atk;
    const pa = attacker.passive;
    if (pa && pa.code === 'quickdraw' && st.round === 1) atk *= 1.15;
    if (pa && pa.code === 'vanguard' && isAdjacentAllyCount(attacker) < 2) atk *= 1.08;
    if (attacker.statuses.atkDown) atk *= 0.92;
    let mult = o.mult != null ? o.mult : 1;
    // 运筹帷幄：全队首次伤害型名将技 +8%（由任意存活友军携带即可；整次施法结束后才消耗）
    if (o.isSkill && attacker.side === 'ally' && !st.tacticianUsed
        && st.units.some(a => a.alive && a.side === 'ally' && a.passive && a.passive.code === 'tactician')) mult *= 1.08;
    let cm = 1;
    if (ROLES[attacker.role] && ROLES[attacker.role].counters === defender.role) cm = COUNTER_HI;
    else if (ROLES[defender.role] && ROLES[defender.role].counters === attacker.role) cm = COUNTER_LO;
    let bonus = 1;
    if (pa && pa.code === 'finisher' && defender.hp < defender.maxHp / 2) bonus *= 1.12;
    if (o.isNormal && pa) {
      if (pa.code === 'marksman' && manhattan(attacker, defender) >= 3) bonus *= 1.12;
      if (pa.code === 'skirmish' && attacker.moved) bonus *= 1.10;
      if (pa.code === 'piercer') bonus *= 1.08;
    }
    if (attacker.statuses.weaken) bonus *= 0.78;
    let dmg = Math.round(atk * mult * cm * bonus);
    let crit = false;
    if (o.canCrit !== false && Math.random() < 0.2) { crit = true; dmg = Math.round(dmg * 1.5); }
    dmg = Math.max(1, dmg);
    if (defender.boss && defender.mech === 'formationShield' && st.units.some(u => u.alive && u.guard)) {
      dmg = Math.max(1, Math.round(dmg * 0.55));
    }
    return { dmg, crit, cm };
  }

  // 统一受击管线：护盾吸收 → 扣血 → 飘字/受击表现 → 倒下或半血机制（百炼筋骨 / 方腊号令）
  // attacker 可为 null（灼烧、毒发、羁绊等无来源伤害）；o.raw 跳过命中特效与音效
  function applyHit(attacker, target, r, o = {}) {
    const p = cellCenter(target.col, target.row);
    const rs = rowScale(target.row);
    // 护盾吸收
    let remain = r.dmg, absorbed = 0, shieldBroke = false;
    if (target.shield > 0) {
      absorbed = Math.min(target.shield, remain); target.shield -= absorbed; remain -= absorbed;
      if (target.shield <= 0) shieldBroke = true;
    }
    target.hp = Math.max(0, target.hp - remain);
    target.flash = 1; target.healFlash = 0;
    target.shakeX = 1;
    if (!o.raw) target.squash = 1;
    if (shieldBroke) spawnBurst(p.x, p.y - 26 * rs, '#ffd76a', 8, 170, 300);
    const allyAtk = !!attacker && attacker.side === 'ally';
    if (allyAtk) st.stats.dmgDealt += remain;
    if (remain > 0) {
      const color = r.crit ? '#ffe15a' : (o.color || (allyAtk ? '#fff1d0' : '#ff8d7e'));
      addFloat(p.x, p.y - 70 * rs, (r.crit ? '暴击 ' : '') + remain, color, r.crit ? 30 : (o.size || 22), r.crit);
    }
    if (absorbed > 0) addFloat(p.x + 26, p.y - 50 * rs, shieldBroke ? `破盾 -${absorbed}` : `护盾 -${absorbed}`, '#9fe0ff', 16, false, 700);
    if (r.cm > 1) addFloat(p.x - 30, p.y - 92 * rs, '克制', '#ffe6a8', 15, false, 800);
    else if (r.cm < 1) addFloat(p.x - 30, p.y - 92 * rs, '被克', '#b9a9c9', 14, false, 800);
    if (target.sheet && target.alive) { target.frame = 5; target._hitUntil = anim.clock + 320; }
    if (!o.raw) {
      spawnBurst(p.x, p.y - 20 * rs, r.crit ? '#ffe15a' : '#ffd9a0', r.crit ? 16 : 8, r.crit ? 190 : 130);
      if (r.crit) { anim.shake = Math.min(1, anim.shake + 0.55); anim.hitstop = performance.now() + 70; Sound.play('crit'); }
      else { anim.shake = Math.min(1, anim.shake + 0.22); Sound.play('hit'); }
    } else {
      anim.shake = Math.min(1, anim.shake + 0.25);
    }
    if (target.hp <= 0) {
      killUnit(target);
    } else {
      // 百炼筋骨：首次半血护盾
      const pa = target.passive;
      if (pa && pa.code === 'unyielding' && !target._unyielded && target.hp < target.maxHp / 2) {
        target._unyielded = true;
        const sh = Math.round(target.maxHp * (pa.shieldRatio || 0.14));
        target.shield += sh;
        addFloat(p.x, p.y - 104 * rs, `护盾 +${sh}`, '#9fe0ff', 19);
        Sound.play('shield');
      }
      queueBossRally(target);
    }
    refreshUI(true);
  }

  function healUnit(t, amount) {
    const p = cellCenter(t.col, t.row);
    const before = t.hp;
    t.hp = Math.min(t.maxHp, t.hp + amount);
    addFloat(p.x, p.y - 70 * rowScale(t.row), `+${t.hp - before}`, '#8dffc0', 22);
    t.healFlash = 1;
    refreshUI(true);
  }

  function applyStatus(t, name, dur) {
    if (!t.alive) return;
    t.statuses[name] = { turns: dur, appliedRound: st.round };
    const p = cellCenter(t.col, t.row);
    const label = { stun: '眩晕', weaken: '虚弱', burn: '灼烧', atkDown: '压制', mark: '标记' }[name] || name;
    addFloat(p.x + 18, p.y - 104 * rowScale(t.row), label, name === 'burn' ? '#ff9a4a' : name === 'weaken' ? '#c9a2ff' : '#ffe08a', 16, false, 900);
    refreshUI(true);
  }

  function killUnit(u) {
    if (!u.alive) return;
    u.alive = false; u.dying = true; u.hp = 0; u.shield = 0;
    u.statuses = {}; u._hitUntil = 0; u.flash = 0; u.healFlash = 0;
    u.frame = u.sheet ? 6 : u.frame;
    const p = cellCenter(u.col, u.row);
    spawnBurst(p.x, p.y - 20, u.side === 'ally' ? '#ffb199' : '#ffe6a8', 22, 210);
    spawnRing(p.x, p.y, '#ffe6a8', 10, 110);
    addFloat(p.x, p.y - 96 * rowScale(u.row), `${u.name} 倒下`, '#ffe6a8', 18, false, 1100);
    anim.shake = Math.min(1, anim.shake + 0.45);
    Sound.play('hit');
    if (u.side === 'enemy') st.stats.kills++;
    if (st.sel === u.uid) st.sel = null;
    // 尸体渐隐
    addTween({ dur: 900, fn: (k) => { u.visAlpha = Math.max(0, 1 - k); }, done: () => { u.dying = false; u.visAlpha = 0; } });
    refreshUI(true);
  }

  /* ---------------- 胜负 ---------------- */
  function checkEnd() {
    if (st.phase === 'over') return true;
    const enemies = aliveOf('enemy').length, allies = aliveOf('ally').length;
    if (enemies === 0) { finish(true); return true; }
    if (allies === 0) { finish(false, '全员倒下'); return true; }
    if (st.round > MAX_ROUND) { finish(false, '达到回合上限'); return true; }
    return false;
  }
  async function finish(win, reason) {
    if (!st || st.phase === 'over') return;
    const sid = sessionId;
    st.phase = 'over';
    st.stats.rounds = Math.min(st.round, MAX_ROUND);
    busy = true;
    st.sel = null; st.mode = 'idle';
    refreshUI();
    if (win) { banner('大 获 全 胜', 'ally'); Sound.play('victory'); }
    else { banner(reason || '败 北', 'enemy'); Sound.play('defeat'); }
    const result = {
      win, retreat: !!st.retreating, elite: st.opts.elite, chapterId: st.opts.chapterId,
      rounds: Math.min(st.round, MAX_ROUND), kills: st.stats.kills, dmgDealt: st.stats.dmgDealt,
      aliveAllies: aliveOf('ally').length,
    };
    await sleep(900);
    if (stale(sid)) return; // 结算前已被外部关闭（例如直接离开战斗页）
    busy = false;
    if (opts && opts.onEnd) opts.onEnd(result);
  }

  /* ---------------- 敌方回合 ---------------- */
  async function runEnemyPhase() {
    const sid = sessionId;
    if (!st || st.phase !== 'player') return;
    st.phase = 'enemy';
    st.reachable = [];
    refreshUI();
    banner('敌方回合', 'enemy');
    await sleep(560);
    if (stale(sid)) return;
    for (const e of aliveOf('enemy')) {
      if (st.phase === 'over') return;
      await enemyAct(e);
      if (stale(sid) || st.phase === 'over') return;
      await sleep(120);
      if (stale(sid)) return;
    }
    if (st.phase === 'over') return;
    // 史文恭毒箭：结算上一回合的标记（移动躲避或毒发后清除「标记」状态）
    await resolveMarks();
    if (stale(sid) || st.phase === 'over') return;
    // Boss 机制（偶数回合）；本回合被眩晕的首领跳过机制技
    if (st.round % 2 === 0) {
      for (const b of aliveOf('enemy')) {
        if (!b.isBoss || !b.mech) continue;
        if (b._stunnedTurn === st.round) continue;
        await bossSpecial(b);
        if (stale(sid) || st.phase === 'over') return;
      }
    }
    // 回合结束效果（灼烧、状态衰减）
    await endOfRoundEffects();
    if (stale(sid) || st.phase === 'over') return;
    if (checkEnd()) return;
    // 新回合：先递增回合数并立即判定 30 回合上限（第 30 回合结束未全灭即判负）
    st.round++;
    if (checkEnd()) return;
    for (const u of st.units) {
      if (!u.alive) continue;
      u.moved = false; u.acted = false; u.moveFrom = null;
      if (u.side === 'ally' && u.statuses.stun) {
        // 友军眩晕：保留状态至整个我方回合结束以便界面显示（眩标/底栏/命令栏文案）
        const sk = u.statuses.stun;
        if (sk.skipped) { delete u.statuses.stun; }
        else {
          sk.skipped = true;
          u.acted = true;
          const p = cellCenter(u.col, u.row);
          addFloat(p.x, p.y - 96 * rowScale(u.row), '眩晕中', '#ffe08a', 18, false, 900);
        }
      }
    }
    st.phase = 'player';
    st.sel = null; st.mode = 'idle';
    roundStartPassives();
    banner('我方回合', 'ally');
    Sound.play('horn');
    refreshUI();
    if (auto) runAutoPlayerPhase();
    await sleep(320);
  }

  async function enemyAct(e) {
    const sid = sessionId;
    if (!e.alive) return;
    if (e.statuses.stun) {
      e._stunnedTurn = st.round;
      delete e.statuses.stun;
      const p = cellCenter(e.col, e.row);
      addFloat(p.x, p.y - 96 * rowScale(e.row), '眩晕中', '#ffe08a', 18, false, 900);
      await sleep(420);
      return;
    }
    const targets = aliveOf('ally');
    if (!targets.length) return;
    // 选目标：最近，平局选血量最低
    let target = targets.slice().sort((a, b) => (manhattan(e, a) - manhattan(e, b)) || (a.hp - b.hp))[0];
    if (e.isBoss && (e.mech === 'formationShield')) {
      // 祝朝奉守在原地
    } else if (manhattan(e, target) > e.range) {
      const { dist, prev } = bfs(e);
      let best = null, bestScore = Infinity;
      for (const [k, d] of dist) {
        if (d === 0) continue;
        const { c, r } = parseKey(k);
        const distT = Math.abs(c - target.col) + Math.abs(r - target.row);
        const score = distT * 10 + d * 0.4 + (c < 4 ? 2 : 0);
        if (score < bestScore) { bestScore = score; best = { c, r }; }
      }
      if (best && (Math.abs(best.c - target.col) + Math.abs(best.r - target.row)) < manhattan(e, target)) {
        const path = pathFrom(cellKey(e.col, e.row), cellKey(best.c, best.r), prev);
        if (path.length) {
          await walkAlong(e, path);
          if (stale(sid)) return;
          e.moved = true;
        }
      }
    }
    if (stale(sid) || st.phase === 'over' || !e.alive) return;
    if (manhattan(e, target) <= e.range) {
      e.frame = 3;
      const dist = manhattan(e, target);
      Sound.play(dist >= 2 ? 'arrow' : 'slash');
      if (dist <= 1) {
        const a = cellCenter(e.col, e.row), b = cellCenter(target.col, target.row);
        await tween(e, { vx: (b.x - a.x) * 0.4, vy: (b.y - a.y) * 0.4 }, 140, 'easeOut');
        if (stale(sid) || st.phase === 'over') return;
        spawnSlash(b.x, b.y - 24 * rowScale(target.row), '#ff9a8a');
        const r = calcDamage(e, target, { mult: 1, isNormal: true });
        applyHit(e, target, r);
        await sleep(220);
        if (stale(sid) || st.phase === 'over') return;
        await tween(e, { vx: 0, vy: 0 }, 160, 'easeIn');
        if (stale(sid) || st.phase === 'over') return;
      } else {
        await sleep(140);
        if (stale(sid) || st.phase === 'over') return;
        spawnProjectile(e, target, e.role === '射手' ? 'arrow' : 'orb', '#ff8f7f');
        await sleep(220);
        if (stale(sid) || st.phase === 'over') return;
        const r = calcDamage(e, target, { mult: 1, isNormal: true });
        applyHit(e, target, r);
        await sleep(160);
        if (stale(sid) || st.phase === 'over') return;
      }
      e.frame = 0;
    }
    e.acted = true;
  }

  async function resolveMarks() {
    const sid = sessionId;
    const remaining = [];
    for (const m of st.marks) {
      const u = st.units.find(x => x.uid === m.uid);
      if (!u || !u.alive) continue; // 目标已倒下，标记作废
      if (u.col !== m.c || u.row !== m.r) { delete u.statuses.mark; continue; } // 已移动躲开毒发，标记解除
      if (m.round >= st.round) { remaining.push(m); continue; }
      delete u.statuses.mark;
      const p = cellCenter(u.col, u.row);
      addFloat(p.x, p.y - 110 * rowScale(u.row), '毒发', '#9fe08a', 20);
      spawnBurst(p.x, p.y - 20, '#8fe07a', 14, 150);
      Sound.play('hit');
      const dmg = Math.max(1, Math.round(u.maxHp * 0.16));
      applyRawDamage(u, dmg, '#8fe07a');
      refreshUI(true);
      await sleep(260);
      if (stale(sid)) return;
      if (!aliveOf('ally').length) { finish(false, '全员倒下'); return; }
    }
    st.marks = remaining;
  }

  // 无来源伤害（灼烧/毒发/羁绊/首领范围技）：走统一受击管线，享受阵盾减伤、护盾吸收、百炼筋骨与半血号令触发
  function applyRawDamage(target, dmg, color, o = {}) {
    let d = Math.max(1, Math.round(dmg));
    if (!o.ignoreFormation && target.boss && target.mech === 'formationShield' && st.units.some(u => u.alive && u.guard)) {
      d = Math.max(1, Math.round(d * 0.55));
    }
    applyHit(null, target, { dmg: d, crit: false, cm: 1 }, { raw: true, color: color || '#fff1d0', size: o.size || 22 });
  }

  // 方腊「山寨号令」：任意伤害途径（普攻/技能/灼烧/羁绊）首次打到半血以下即在统一管线中入队，由动作收尾处触发
  function queueBossRally(t) {
    if (t && t.alive && t.mech === 'rally' && !t._rallied && !t._rallyQueued && t.hp < t.maxHp * 0.5) t._rallyQueued = true;
  }
  async function flushBossRally() {
    if (!st) return;
    const sid = sessionId;
    for (const u of st.units) {
      if (!u._rallyQueued) continue;
      u._rallyQueued = false;
      if (u.alive && !u._rallied) { await bossRally(u); if (stale(sid)) return; }
    }
  }

  async function bossSpecial(b) {
    const sid = sessionId;
    const heroes = aliveOf('ally');
    if (!heroes.length || st.round % 2 !== 0) return;
    if (b.mech === 'moraleBreak') {
      // 高俅：督战令 —— 打击最靠前（列最大）且在 4 格内的好汉并施加虚弱
      const cand = heroes.filter(h => manhattan(b, h) <= 4).sort((a, c) => (c.col - a.col) || (a.hp - c.hp))[0];
      if (!cand) return;
      await bossCastStart(b, '督战令');
      if (stale(sid)) return;
      const p = cellCenter(cand.col, cand.row);
      spawnProjectile(b, cand, 'orb', '#ff7a6a');
      await sleep(260);
      if (stale(sid)) return;
      spawnRing(p.x, p.y, '#ff7a6a', 14, 96);
      // 走统一伤害计算：首领身上的虚弱/压制减攻与职业克制一致生效
      const r = calcDamage(b, cand, { mult: 1.1, isSkill: true, canCrit: false });
      applyHit(b, cand, r, { isSkill: true, color: '#ff9a8a' });
      if (cand.alive) applyStatus(cand, 'weaken', 1);
      refreshUI(true); await sleep(360);
      if (stale(sid)) return;
      if (!aliveOf('ally').length) finish(false, '全员倒下');
    } else if (b.mech === 'formationShield') {
      // 祝朝奉：闭门合围 —— 近身眩晕
      const adj = heroes.filter(h => manhattan(b, h) === 1);
      if (!adj.length) return;
      await bossCastStart(b, '闭门合围');
      if (stale(sid)) return;
      for (const t of adj) {
        const p = cellCenter(t.col, t.row);
        spawnSlash(p.x, p.y - 24 * rowScale(t.row), '#ff9a8a', 1.8);
        const r = calcDamage(b, t, { mult: 1.2, isSkill: true, canCrit: false });
        applyHit(b, t, r, { isSkill: true, color: '#ff9a8a' });
        if (t.alive) { applyStatus(t, 'stun', 1); Sound.play('stun'); }
        await sleep(120);
        if (stale(sid)) return;
      }
      await sleep(300);
      if (stale(sid)) return;
      if (!aliveOf('ally').length) finish(false, '全员倒下');
    } else if (b.mech === 'markedShot') {
      // 史文恭：毒箭点名 —— 标记五格内最远好汉
      const cand = heroes.filter(h => manhattan(b, h) <= 5).sort((a, c) => manhattan(b, c) - manhattan(b, a))[0];
      if (!cand) return;
      await bossCastStart(b, '毒箭点名');
      if (stale(sid)) return;
      spawnProjectile(b, cand, 'arrow', '#9fe08a');
      await sleep(260);
      if (stale(sid)) return;
      const p = cellCenter(cand.col, cand.row);
      spawnRing(p.x, p.y, '#8fe07a', 14, 96);
      spawnSlash(p.x, p.y - 24 * rowScale(cand.row), '#8fe07a', 1.4);
      Sound.play('arrow');
      const r = calcDamage(b, cand, { mult: 1.25, isSkill: true, canCrit: false });
      applyHit(b, cand, r, { isSkill: true, color: '#8fe07a' });
      if (cand.alive) {
        applyStatus(cand, 'mark', 2);
        st.marks.push({ uid: cand.uid, c: cand.col, r: cand.row, round: st.round });
        addFloat(p.x, p.y - 122 * rowScale(cand.row), '下回合需移动！', '#9fe08a', 15, false, 1500);
      }
      refreshUI(true); await sleep(320);
      if (stale(sid)) return;
      if (!aliveOf('ally').length) finish(false, '全员倒下');
    } else if (b.mech === 'rally') {
      // 方腊：江火连营 —— 近处十字五格灼烧
      const cand = heroes.filter(h => manhattan(b, h) <= b.range).sort((a, c) => (manhattan(b, a) - manhattan(b, c)) || (a.hp - c.hp))[0];
      if (!cand) return;
      await bossCastStart(b, '江火连营');
      if (stale(sid)) return;
      const keys = areaCells('cross5', b, cand.col, cand.row);
      for (const k of keys) {
        const { c, r } = parseKey(k);
        const p = cellCenter(c, r);
        spawnBurst(p.x, p.y - 10, '#ff8a3c', 12, 170); spawnRing(p.x, p.y, '#ff7a2a', 10, 84);
      }
      Sound.play('fire');
      for (const k of keys) {
        const { c, r } = parseKey(k);
        const t = unitAt(c, r);
        if (t && t.side === 'ally' && t.alive) {
          const r0 = calcDamage(b, t, { mult: 0.68, isSkill: true, canCrit: false });
          applyHit(b, t, r0, { isSkill: true, color: '#ff9a8a' });
          if (t.alive) applyStatus(t, 'burn', 2);
          await sleep(100);
          if (stale(sid)) return;
        }
      }
      await sleep(300);
      if (stale(sid)) return;
      if (!aliveOf('ally').length) finish(false, '全员倒下');
    }
  }

  async function bossCastStart(b, name) {
    const p = cellCenter(b.col, b.row);
    bannerSkill(b, name);
    hint(`${b.name} 施展「${name}」`, 1500);
    spawnRing(p.x, p.y, '#ff6a5a', 18, 130);
    Sound.play('magic');
    await sleep(420);
  }

  // 方腊半血「山寨号令」：与文案对齐，对全体梁山单位造成一次 12% 攻击的范围伤害，并获得 15% 护盾
  async function bossRally(b) {
    const sid = sessionId;
    b._rallied = true;
    await bossCastStart(b, '山寨号令');
    if (stale(sid)) return;
    const p = cellCenter(b.col, b.row);
    Sound.play('thunder');
    anim.shake = 1;
    for (const t of aliveOf('ally')) {
      const tp = cellCenter(t.col, t.row);
      spawnRing(tp.x, tp.y, '#ff7a6a', 10, 80);
      const r = calcDamage(b, t, { mult: 0.12, isSkill: true, canCrit: false });
      applyHit(b, t, r, { isSkill: true, color: '#ff9a8a' });
      await sleep(70);
      if (stale(sid)) return;
    }
    const sh = Math.round(b.maxHp * 0.15);
    b.shield += sh;
    addFloat(p.x, p.y - 110 * rowScale(b.row), `护盾 +${sh}`, '#9fe0ff', 20);
    Sound.play('shield');
    refreshUI(true);
    await sleep(360);
    if (stale(sid)) return;
    if (!aliveOf('ally').length) finish(false, '全员倒下');
  }

  async function endOfRoundEffects() {
    const sid = sessionId;
    for (const u of st.units) {
      if (!u.alive) continue;
      // 灼烧
      if (u.statuses.burn) {
        const s = u.statuses.burn;
        if (u.side === 'enemy' || s.appliedRound < st.round) {
          const dmg = Math.max(1, Math.round(u.maxHp * 0.08));
          const p = cellCenter(u.col, u.row);
          spawnBurst(p.x, p.y - 14, '#ff8a3c', 8, 130);
          Sound.play('hit');
          applyRawDamage(u, dmg, '#ff9a4a');
          s.turns--;
          if (s.turns <= 0) delete u.statuses.burn;
          refreshUI(true);
          await sleep(130);
          if (stale(sid)) return;
        }
      }
      // 虚弱 / 压制 衰减
      for (const name of ['weaken', 'atkDown']) {
        const s = u.statuses[name];
        if (!s) continue;
        if (u.side === 'enemy' || s.appliedRound < st.round) {
          s.turns--;
          if (s.turns <= 0) delete u.statuses[name];
        }
      }
    }
    // 灼烧打到半血同样触发方腊号令
    await flushBossRally();
    if (stale(sid)) return;
    // 标记：若已移动或记录已失效则清除状态
    for (const u of st.units) {
      if (u.statuses.mark && u.side === 'ally') {
        const m = st.marks.find(x => x.uid === u.uid && x.c === u.col && x.r === u.row);
        if (!m) delete u.statuses.mark;
      }
    }
    refreshUI(true);
  }

  function roundStartPassives() {
    const allies = aliveOf('ally');
    for (const u of allies) {
      const pa = u.passive; if (!pa) continue;
      if (pa.code === 'guard') {
        const sh = Math.round(u.maxHp * (pa.shieldRatio || 0.08));
        if (u.shield < sh) {
          u.shield = sh;
          const p = cellCenter(u.col, u.row);
          addFloat(p.x, p.y - 100 * rowScale(u.row), `护盾 +${sh}`, '#9fe0ff', 17, false, 800);
        }
      }
    }
    for (const u of allies) {
      const pa = u.passive; if (!pa) continue;
      if (pa.code === 'healer') {
        const lowest = allies.filter(a => a.alive).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
        if (lowest && lowest.hp < lowest.maxHp) {
          healUnit(lowest, Math.round(lowest.maxHp * (pa.healRatio || 0.04)));
        }
      }
    }
  }

  function battleStartPassives() {
    const allies = aliveOf('ally');
    for (const u of allies) {
      const pa = u.passive; if (!pa) continue;
      if (pa.code === 'vanguard') {
        const add = Math.round(u.maxHp * (pa.hpRatio || 0.08));
        u.maxHp += add; u.hp += add;
      }
    }
    // 阵图护佑：按实际生命值（而非血量比例）找生命最低的友军；多名 ward 各自生效
    const wards = allies.filter(a => a.passive && a.passive.code === 'ward');
    for (const ward of wards) {
      const lowest = aliveOf('ally').slice().sort((a, b) => (a.hp - b.hp) || (a.hp / a.maxHp - b.hp / b.maxHp))[0];
      if (!lowest) continue;
      const sh = Math.round(lowest.maxHp * (ward.passive.shieldRatio || 0.12));
      lowest.shield += sh;
      const p = cellCenter(lowest.col, lowest.row);
      addFloat(p.x, p.y - 104 * rowScale(lowest.row), `阵图护佑 +${sh}`, '#9fe0ff', 18, false, 1300);
    }
    for (const u of allies) {
      if (u.passive && u.passive.code === 'guard') {
        const sh = Math.round(u.maxHp * (u.passive.shieldRatio || 0.08));
        u.shield = Math.max(u.shield, sh);
      }
    }
  }

  /* ---------------- 羁绊合击 ---------------- */
  async function triggerBonds() {
    const sid = sessionId;
    const teamRanks = st.units.filter(u => u.side === 'ally').map(u => u.ref.rank);
    const totalAtk = st.units.filter(u => u.side === 'ally').reduce((s, u) => s + u.atk, 0);
    for (const bond of DB.bonds) {
      if (!bond.members.every(r => teamRanks.includes(r))) continue;
      const enemies = aliveOf('enemy');
      if (!enemies.length) break;
      hint(`羁绊合击 · ${bond.name}！`, 1800);
      showBondBanner(bond);
      Sound.play('magic');
      let targets = [];
      if (bond.id === 'bond-righteous') {
        // 敌方最前排一名：列最靠前、同列取行号最小者
        const minCol = Math.min(...enemies.map(e => e.col));
        targets = enemies.filter(e => e.col === minCol).sort((a, b) => a.row - b.row).slice(0, 1);
      } else if (bond.id === 'bond-shaolin' || bond.id === 'bond-marksmen') {
        const pool = enemies.slice().sort(() => Math.random() - 0.5);
        targets = pool.slice(0, 2);
      } else {
        targets = enemies;
      }
      for (const t of targets) {
        if (!t.alive) continue;
        const p = cellCenter(t.col, t.row);
        spawnSlash(p.x, p.y - 24 * rowScale(t.row), '#ffe6a8', 1.8);
        spawnRing(p.x, p.y, '#ffe08a', 12, 96);
        // 与羁绊文案一致：全队攻击总和 × 羁绊系数（统一受击管线含阵盾减伤）
        const dmg = Math.max(1, Math.round(totalAtk * bond.ratio));
        applyRawDamage(t, dmg, '#ffe6a8');
        await sleep(120);
        if (stale(sid)) return false;
      }
      banner(bond.name, 'ally');
      refreshUI(true);
      await sleep(360);
      if (stale(sid)) return false;
      await flushBossRally();
      if (stale(sid)) return false;
      if (!aliveOf('enemy').length) { finish(true); return true; }
      if (st.phase === 'over') return true;
    }
    return false;
  }

  /* ---------------- 开战 ---------------- */
  async function startBattle() {
    if (!st || st.phase !== 'deploy' || busy) return;
    const sid = sessionId;
    busy = true;
    st.phase = 'player';
    st.sel = null; st.mode = 'idle';
    Sound.play('confirm');
    banner('开 战', 'ally');
    refreshUI();
    battleStartPassives();
    await sleep(520);
    if (stale(sid)) return;
    const ended = await triggerBonds();
    if (stale(sid)) return;
    if (ended) { busy = false; return; }
    roundStartPassives();
    busy = false;
    refreshUI();
    if (auto) runAutoPlayerPhase();
  }

  /* ---------------- 自动战斗 ---------------- */
  function toggleAuto() {
    if (!st || st.phase === 'over') return;
    auto = !auto;
    st.auto = auto;
    el.auto.classList.toggle('on', auto);
    el.auto.textContent = auto ? '❚❚ 手动' : '▶ 自动';
    Sound.play('click');
    if (auto) {
      if (st.phase === 'deploy') startBattle();
      else if (st.phase === 'player') runAutoPlayerPhase();
    }
  }
  function cycleSpeed() {
    speed = speed === 1 ? 2 : speed === 2 ? 3 : 1;
    if (st) st.speed = speed;
    el.speed.textContent = `速度 ×${speed}`;
    Sound.play('click');
  }
  function runAutoPlayerPhase() {
    if (!auto || !st || st.phase !== 'player' || busy) return;
    autoNext();
  }
  // 自动战斗唯一串行主循环：每次只驱动一名未行动友军，动作收尾后循环继续；循环锁防止重复调度
  async function autoNext() {
    const sid = sessionId;
    if (!auto || !st || st.phase !== 'player') return;
    if (st._autoRunning) return;
    st._autoRunning = true;
    try {
      while (auto && !stale(sid) && st.phase === 'player') {
        const u = aliveOf('ally').find(a => !a.acted && !a.statuses.stun);
        if (!u) break;
        busy = true;
        try { await aiAllyTurn(u); } catch (err) { console.error(err); }
        if (stale(sid)) return;
        busy = false;
        if (st.phase !== 'player') break;
        if (checkEnd()) break;
        if (!auto) {
          refreshUI();
          break;
        }
        await sleep(120);
        if (stale(sid)) return;
      }
    } finally {
      if (sid === sessionId && st) { st._autoRunning = false; busy = false; }
    }
    if (stale(sid)) return;
    if (st.phase === 'player' && auto) {
      await sleep(200);
      if (stale(sid)) return;
      if (auto && st.phase === 'player' && aliveOf('ally').every(a => a.acted)) endPlayerTurn();
    }
  }

  async function aiAllyTurn(u) {
    const sid = sessionId;
    const enemies = aliveOf('enemy');
    if (!enemies.length) return;
    const allies = aliveOf('ally');
    // 1) 支援技判断
    for (let i = 0; i < u.skills.length; i++) {
      const sk = u.skills[i]; if (!sk.unlocked || sk.used) continue;
      const def = sk.def, e = def.e;
      if (e.type === 'heal') {
        const hurt = allies.filter(a => a.hp < a.maxHp * 0.6 && manhattan(u, a) <= def.range).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
        if (hurt) { if (auto) await doSkill(u, i, hurt.col, hurt.row, true); return; }
      }
      if (e.type === 'guard') {
        const near = allies.filter(a => manhattan(u, a) <= def.range && !(a.statuses && a.shield > 0));
        if (near.length >= 2) {
          const center = near.sort((a, b) => near.filter(x => manhattan(x, b) <= 1).length - near.filter(x => manhattan(x, a) <= 1).length)[0];
          if (auto) await doSkill(u, i, center.col, center.row, true); return;
        }
      }
    }
    // 2) 选最近敌人
    let target = enemies.slice().sort((a, b) => (manhattan(u, a) - manhattan(u, b)) || (a.hp - b.hp))[0];
    const myMark = st.marks.find(x => x.uid === u.uid);
    const needMove = (myMark || manhattan(u, target) > u.range) && !u.moved && !u.acted;
    if (needMove) {
      const { dist, prev } = bfs(u);
      let best = null, bestScore = Infinity;
      for (const [k, d] of dist) {
        if (d === 0) continue;
        const { c, r } = parseKey(k);
        // 被史文恭标记：绝不能停在原格，优先走出毒发格再考虑接近敌人
        if (myMark && c === myMark.c && r === myMark.r) continue;
        const distT = Math.abs(c - target.col) + Math.abs(r - target.row);
        const score = Math.max(0, distT - u.range) * 10 + distT * 0.5 + d * 0.1;
        if (score < bestScore) { bestScore = score; best = { c, r }; }
      }
      if (best) {
        const path = pathFrom(cellKey(u.col, u.row), cellKey(best.c, best.r), prev);
        if (path.length) {
          const from = { c: u.col, r: u.row };
          busy = true;
          await walkAlong(u, path);
          if (stale(sid)) return;
          u.moveFrom = from; u.moved = true;
          if (!auto) { busy = false; refreshUI(); return; }
          refreshUI();
          await sleep(90);
          if (stale(sid)) return;
          if (!auto) { busy = false; refreshUI(); return; }
        }
      }
    }
    if (stale(sid) || st.phase === 'over') return;
    if (!auto) { refreshUI(); return; }
    target = enemies.filter(e => e.alive).sort((a, b) => (manhattan(u, a) - manhattan(u, b)) || (a.hp - b.hp))[0];
    if (!target) return;
    // 3) 技能优先
    for (let i = 0; i < u.skills.length; i++) {
      const sk = u.skills[i]; if (!sk.unlocked || sk.used) continue;
      const def = sk.def, e = def.e;
      if (e.type === 'heal' || e.type === 'guard') continue;
      const valid = validSkillTargets(u, def);
      const cand = enemies.filter(en => en.alive && valid.includes(cellKey(en.col, en.row)));
      if (!cand.length) continue;
      const shape = skillShapeOf(e);
      // 选能命中最多敌人的目标，其次是血量最低；0 命中的位置（如 ring8 空放）不参与评分
      let bestT = null, bestScore = 0;
      for (const en of cand) {
        const cells = areaCells(shape, u, en.col, en.row);
        const hit = enemies.filter(x => x.alive && cells.includes(cellKey(x.col, x.row))).length;
        if (!hit) continue;
        const score = hit * 10 + (1 - en.hp / en.maxHp) * 3;
        if (score > bestScore) { bestScore = score; bestT = en; }
      }
      if (bestT) {
        if (auto) await doSkill(u, i, bestT.col, bestT.row, true);
        return;
      }
    }
    // 4) 普攻
    if (manhattan(u, target) <= u.range) {
      if (auto) await doAttack(u, target, true);
      return;
    }
    // 够不着：待机
    if (!auto) return;
    u.acted = true; u.moved = true;
    refreshUI();
  }

  /* ---------------- 动画与特效 ---------------- */
  function tween(obj, props, dur, ease = 'easeOut', done) {
    return new Promise(resolve => {
      const from = {};
      for (const k in props) from[k] = obj[k] || 0;
      addTween({
        dur: dur / speed, ease, from, to: props, obj,
        done: () => { if (done) done(); resolve(); },
      });
    });
  }
  function addTween(tw) {
    tw.t = 0; tw.startClock = anim.clock;
    anim.tweens.push(tw);
  }
  const EASE = {
    linear: k => k,
    easeOut: k => 1 - Math.pow(1 - k, 3),
    easeIn: k => k * k * k,
    back: k => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
  };
  function updateTweens() {
    for (let i = anim.tweens.length - 1; i >= 0; i--) {
      const tw = anim.tweens[i];
      const k = Math.min(1, (anim.clock - tw.startClock) / tw.dur);
      const ek = (EASE[tw.ease] || EASE.easeOut)(k);
      if (tw.fn) tw.fn(k);
      else for (const key in tw.to) tw.obj[key] = tw.from[key] + (tw.to[key] - tw.from[key]) * ek;
      if (k >= 1) { anim.tweens.splice(i, 1); if (tw.done) tw.done(); }
    }
  }

  function addFloat(x, y, text, color = '#fff', size = 20, crit = false, life = 950) {
    anim.floats.push({ x, y, text, color, size, crit, life, maxLife: life, vy: crit ? -62 : -44 });
  }
  function spawnBurst(x, y, color, count = 10, speedMax = 150, gravity = 260) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = rnd(speedMax * 0.3, speedMax);
      anim.effects.push({ type: 'p', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g: gravity, life: rnd(320, 620), maxLife: 620, size: rnd(2.5, 5.5), color });
    }
  }
  function spawnRing(x, y, color, r0 = 10, r1 = 90) {
    anim.effects.push({ type: 'ring', x, y, r0, r1, life: 460, maxLife: 460, color });
  }
  function spawnDome(x, y, color) {
    anim.effects.push({ type: 'dome', x, y, r: 34, r1: 66, life: 760, maxLife: 760, color });
  }
  function spawnSlash(x, y, color, scale = 1) {
    anim.effects.push({ type: 'slash', x, y, angle: rnd(-0.6, 0.6), scale, life: 260, maxLife: 260, color });
  }
  function spawnBolt(x, y) {
    const pts = [];
    const sx = x + rnd(-30, 30), sy = -20;
    const steps = 7;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      pts.push({ x: sx + (x - sx) * k + (i > 0 && i < steps ? rnd(-22, 22) : 0), y: sy + (y - sy) * k });
    }
    anim.effects.push({ type: 'bolt', pts, life: 300, maxLife: 300, color: '#cfe6ff' });
    // 落点光斑
    anim.effects.push({ type: 'ring', x, y, r0: 8, r1: 96, life: 380, maxLife: 380, color: '#cfe6ff' });
  }
  function spawnProjectile(from, to, kind, color, durK = 1) {
    const a = cellCenter(from.col, from.row), b = cellCenter(to.col, to.row);
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    anim.projectiles.push({
      x: a.x, y: a.y - 46 * rowScale(from.row), x0: a.x, y0: a.y - 46 * rowScale(from.row),
      x1: b.x, y1: b.y - 34 * rowScale(to.row), kind, color, t: 0, dur: Math.min(420, 170 + dist * 0.42) * durK,
      startClock: anim.clock,
    });
  }

  function updateAnims(dtMs) {
    const now = performance.now();
    if (anim.hitstop > now) return;
    anim.clock += Math.min(50, dtMs) * speed;
    anim.shake = Math.max(0, anim.shake - Math.min(50, dtMs) * 0.0016 * speed);
    updateTweens();
    // effects
    for (let i = anim.effects.length - 1; i >= 0; i--) {
      const f = anim.effects[i];
      f.life -= dtMs * speed;
      if (f.type === 'p') {
        f.x += f.vx * dtMs / 1000 * speed; f.y += f.vy * dtMs / 1000 * speed;
        f.vy += f.g * dtMs / 1000 * speed;
      }
      if (f.life <= 0) anim.effects.splice(i, 1);
    }
    for (let i = anim.floats.length - 1; i >= 0; i--) {
      const f = anim.floats[i];
      f.life -= dtMs * speed;
      f.y += f.vy * dtMs / 1000 * speed;
      f.vy *= 0.985;
      if (f.life <= 0) anim.floats.splice(i, 1);
    }
    for (let i = anim.projectiles.length - 1; i >= 0; i--) {
      const p = anim.projectiles[i];
      p.t = (anim.clock - p.startClock) / p.dur;
      if (p.t >= 1) anim.projectiles.splice(i, 1);
    }
    // 单位闪白 / 治疗绿闪 & 抖动衰减；受击帧到期后复位为待机帧
    for (const u of st.units) {
      u.flash = Math.max(0, u.flash - dtMs * 0.004 * speed);
      u.healFlash = Math.max(0, (u.healFlash || 0) - dtMs * 0.0025 * speed);
      u.shakeX = Math.max(0, u.shakeX - dtMs * 0.004 * speed);
      u.squash = Math.max(0, (u.squash || 0) - dtMs * 0.006 * speed);
      if (!u.alive) continue;
      if (u.frame === 5 && u._hitUntil && anim.clock > u._hitUntil) { u.frame = 0; u._hitUntil = 0; }
    }
  }

  /* ---------------- 渲染 ---------------- */
  let bannerTimer = 0;
  function banner(text, kind = '') {
    if (!el.banner) return;
    el.banner.textContent = text;
    el.banner.className = 'battle-banner show ' + kind;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { el.banner.className = 'battle-banner'; }, 1050);
  }
  let hintTimer = 0;
  function hint(text, ms = 0) {
    if (!el.hint) return;
    el.hint.textContent = text;
    el.hint.classList.add('show');
    clearTimeout(hintTimer);
    if (ms) hintTimer = setTimeout(() => el.hint.classList.remove('show'), ms);
  }
  function clearHint() { clearTimeout(hintTimer); el.hint.classList.remove('show'); }

  function draw(now) {
    const c = ctx;
    c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    c.clearRect(0, 0, W, H);
    const sh = anim.shake > 0 ? anim.shake * anim.shake * 14 : 0;
    c.save();
    if (sh > 0) c.translate(rnd(-sh, sh), rnd(-sh, sh));
    // 背景
    const bg = img('assets/bg/battlefield.jpg');
    if (bg && bg._ok) c.drawImage(bg, 0, 0, W, H);
    else { c.fillStyle = '#2a1a10'; c.fillRect(0, 0, W, H); }
    // 环境暗角
    const vg = c.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,5,2,0.5)');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);

    const t = now - t0;
    drawHighlights(c, t);
    drawUnits(c, t, now);
    drawProjectiles(c);
    drawEffects(c);
    drawFloats(c);
    c.restore();
  }

  function fillCell(c, cc, r, fill, stroke, lw = 2) {
    const pts = cellCorners(cc, r);
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) c.lineTo(pts[i].x, pts[i].y);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  }

  function drawHighlights(c, t) {
    if (!st) return;
    const pulse = 0.5 + 0.5 * Math.sin(t / 260);
    // 部署区
    if (st.phase === 'deploy') {
      for (let r = 0; r < ROWS; r++) for (let cc = 0; cc < 3; cc++) {
        fillCell(c, cc, r, 'rgba(90, 170, 240, ' + (0.10 + 0.05 * pulse) + ')', 'rgba(140, 205, 255, 0.55)', 1.5);
      }
      const sel = getSel();
      if (sel) fillCell(c, sel.col, sel.row, 'rgba(255, 220, 130, 0.26)', 'rgba(255, 232, 160, 0.95)', 2.5);
      if (hover) {
        if (hover.c <= 2) fillCell(c, hover.c, hover.r, 'rgba(255, 232, 160, 0.14)', 'rgba(255, 232, 160, 0.7)', 2);
      }
      return;
    }
    const sel = getSel();
    // 可移动格
    if (st.phase === 'player' && sel && sel.side === 'ally' && sel.alive && !sel.acted && !sel.moved && st.mode !== 'skill') {
      for (const rc of st.reachable) {
        fillCell(c, rc.c, rc.r, 'rgba(80, 165, 240, 0.22)', 'rgba(130, 200, 255, 0.62)', 1.5);
      }
    }
    // 移动预览路径
    if (st.phase === 'player' && hover && sel && sel.side === 'ally' && sel.alive && !sel.acted && !sel.moved && st.mode !== 'skill') {
      const rc = st.reachable.find(x => x.c === hover.c && x.r === hover.r);
      if (rc) {
        // 悬停路径按「选中单位 + 目标格」缓存，避免每帧重跑 BFS
        const pk = sel.uid + '>' + hover.c + ',' + hover.r;
        if (st._pathKey !== pk) { st._pathKey = pk; const { prev } = bfs(sel); st._path = pathFrom(cellKey(sel.col, sel.row), cellKey(hover.c, hover.r), prev); }
        const path = st._path || [];
        fillCell(c, hover.c, hover.r, 'rgba(255, 232, 160, 0.30)', 'rgba(255, 232, 160, 0.95)', 2.5);
        c.strokeStyle = 'rgba(255, 232, 160, 0.85)'; c.lineWidth = 3; c.setLineDash([8, 6]);
        c.beginPath();
        const sc = cellCenter(sel.col, sel.row);
        c.moveTo(sc.x, sc.y);
        for (const p of path) { const pc = cellCenter(p.c, p.r); c.lineTo(pc.x, pc.y); }
        c.stroke(); c.setLineDash([]);
      }
    }
    // 已选中格
    if (sel && sel.alive) {
      fillCell(c, sel.col, sel.row, 'rgba(255, 226, 150, 0.10)', 'rgba(255, 232, 160, 0.9)', 2.5);
    }
    // 普攻可达敌人
    if (st.phase === 'player' && sel && sel.side === 'ally' && sel.alive && !sel.acted && st.mode !== 'skill') {
      for (const e of aliveOf('enemy')) {
        if (manhattan(sel, e) <= sel.range) fillCell(c, e.col, e.row, 'rgba(255, 80, 60, ' + (0.14 + 0.1 * pulse) + ')', 'rgba(255, 140, 110, 0.9)', 2.2);
      }
    }
    // 技能预览
    if (st.phase === 'player' && st.mode === 'skill' && sel && sel.side === 'ally' && sel.alive) {
      const sk = sel.skills[st.skillIdx]; if (sk) {
        const valid = validSkillTargets(sel, sk.def);
        for (const k of valid) {
          const { c: cc, r } = parseKey(k);
          const isHover = hover && hover.c === cc && hover.r === r;
          fillCell(c, cc, r, isHover ? 'rgba(255, 214, 110, 0.34)' : 'rgba(255, 214, 110, 0.14)', 'rgba(255, 226, 150, 0.8)', 2);
        }
        if (hover && valid.includes(cellKey(hover.c, hover.r))) {
          const cells = areaCells(skillShapeOf(sk.def.e), sel, hover.c, hover.r);
          for (const k of cells) {
            const { c: cc, r } = parseKey(k);
            fillCell(c, cc, r, 'rgba(255, 170, 70, 0.34)', 'rgba(255, 200, 120, 0.95)', 2.5);
          }
        }
      }
    }
    // hover outline
    if (hover && st.mode !== 'skill') fillCell(c, hover.c, hover.r, null, 'rgba(255, 240, 200, 0.45)', 1.5);
  }

  function drawUnits(c, t, now) {
    const list = st.units.filter(u => u.visAlpha > 0.01).slice().sort((a, b) => (a.row - b.row) || (a.col - b.col));
    // Pass 1：阴影、光环、脚底环与角色立绘
    for (const u of list) drawUnitBody(c, u, t, now);
    // Pass 2：血条、护盾条、状态、冠冕、名字与选中三角（统一置顶，杜绝前排武器/帽子遮挡后排血条）
    for (const u of list) drawUnitOverlay(c, u, t, now);
  }

  function drawUnitBody(c, u, t, now) {
    if (u.visAlpha <= 0.01) return;
    const center = cellCenter(u.col, u.row);
    const rs = rowScale(u.row);
    const bob = u.alive ? Math.sin(t / 480 + u.phase) * 2.2 * rs : 0;
    const jitter = u.shakeX > 0 ? Math.sin(now / 18) * 6 * u.shakeX : 0;
    const x = center.x + u.vx + jitter, y = center.y + u.vy + bob;
    const allyActed = u.side === 'ally' && u.alive && u.acted && st.phase !== 'deploy';
    c.save();
    c.globalAlpha = u.visAlpha;
    // 影子
    c.fillStyle = 'rgba(10, 5, 2, 0.42)';
    c.beginPath(); c.ellipse(center.x + u.vx, center.y + 26 * rs, 46 * rs, 12 * rs, 0, 0, Math.PI * 2); c.fill();
    // 阵营底环：未行动友军蓝金呼吸脉冲，已行动友军转灰
    if (u.side === 'ally' && u.alive && st.phase === 'player') {
      if (allyActed) {
        c.strokeStyle = 'rgba(150, 140, 125, 0.5)'; c.lineWidth = 2.2;
      } else {
        const pu = 0.5 + 0.5 * Math.sin(t / 300 + u.phase);
        c.strokeStyle = `rgba(130, 210, 255, ${(0.55 + 0.35 * pu).toFixed(3)})`;
        c.lineWidth = 2.5 + 1.4 * pu;
      }
    } else {
      c.strokeStyle = u.side === 'ally' ? 'rgba(130, 210, 255, 0.55)' : 'rgba(255, 120, 100, 0.6)';
      c.lineWidth = 2.5;
    }
    c.beginPath(); c.ellipse(center.x + u.vx, center.y + 26 * rs, 40 * rs, 10 * rs, 0, 0, Math.PI * 2); c.stroke();
    if (u.side === 'ally' && u.alive && !allyActed && st.phase === 'player') {
      const pu2 = 0.5 + 0.5 * Math.sin(t / 300 + u.phase);
      c.strokeStyle = `rgba(248, 224, 162, ${(0.28 + 0.3 * pu2).toFixed(3)})`; c.lineWidth = 1.6;
      c.beginPath(); c.ellipse(center.x + u.vx, center.y + 26 * rs, 46 * rs, 12 * rs, 0, 0, Math.PI * 2); c.stroke();
    }
    if (u.isBoss) {
      c.strokeStyle = BOSS_AURA[u.heroId] || 'rgba(255, 200, 90, 0.8)'; c.lineWidth = 3.5;
      c.beginPath(); c.ellipse(center.x + u.vx, center.y + 26 * rs, 50 * rs, 13 * rs, 0, 0, Math.PI * 2); c.stroke();
    }
    const drawImg = () => {
      if (u.sheet) {
        const im = img(u.sheet);
        const fr = u.frame || 0;
        const h = 270 * rs * (u.vscale || 1);
        const w = h * 704 / 512;
        if (im && im._ok) c.drawImage(im, fr * 704, 0, 704, 512, x - w / 2, y + 18 * rs - h * 0.855, w, h);
        else { c.fillStyle = '#c0392b'; c.beginPath(); c.arc(x, y - 20 * rs, 26 * rs, 0, Math.PI * 2); c.fill(); }
      } else {
        const im = img(u.img);
        const h = (u.isBoss ? 235 : u.side === 'ally' ? 200 : 218) * rs * (u.vscale || 1);
        if (im && im._ok) c.drawImage(im, x - h / 2, y + 26 * rs - h, h, h);
        else { c.fillStyle = u.side === 'ally' ? '#3c8f7c' : '#a03028'; c.beginPath(); c.arc(x, y - 20 * rs, 26 * rs, 0, Math.PI * 2); c.fill(); }
      }
    };
    // 受击挤压缩放（squash & stretch）+ 已行动友军微降亮度
    const sq = u.squash || 0;
    c.save();
    if (allyActed) c.globalAlpha *= 0.8;
    if (sq > 0.01) { c.translate(x, y + 26 * rs); c.scale(1 - 0.09 * sq, 1 + 0.06 * sq); c.translate(-x, -(y + 26 * rs)); }
    drawImg();
    c.restore();
    const healF = u.healFlash || 0;
    if (u.flash > 0.02 || healF > 0.02) {
      // 受击白闪 / 治疗绿闪（healFlash 独立字段，避免与受击闪互抢）
      const isHeal = healF > u.flash;
      const strength = Math.min(0.75, Math.max(u.flash, healF));
      const rgb = isHeal ? '141,255,192' : '255,255,255';
      const g = c.createRadialGradient(x, y - 30 * rs, 6, x, y - 30 * rs, 54 * rs);
      g.addColorStop(0, `rgba(${rgb},${(0.55 * strength).toFixed(3)})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y - 30 * rs, 56 * rs, 0, Math.PI * 2); c.fill();
      c.globalAlpha = u.visAlpha;
    }
    c.restore();
  }

  function drawUnitOverlay(c, u, t, now) {
    if (u.visAlpha <= 0.01 || !u.alive) return;
    const center = cellCenter(u.col, u.row);
    const rs = rowScale(u.row);
    c.save();
    c.globalAlpha = u.visAlpha;
    // 血条
    const isBoss = !!u.isBoss;
    const bw = (isBoss ? 104 : 76) * rs, bh = (isBoss ? 8 : 6.5) * rs;
    // 血条锚点按实际绘制高度计算：非 Q 版立绘（敌军/首领/3D 头像）的头顶远高于 Q 版，避免血条挡脸
    const drawH = u.sheet ? (isBoss ? 240 : 200) : (isBoss ? 235 : u.side === 'ally' ? 200 : 218);
    const barOff = u.sheet ? (isBoss ? 128 : 112) : (drawH - 26 + 14);
    const bx = center.x + u.vx - bw / 2, by = center.y + u.vy - barOff * rs;
    c.fillStyle = 'rgba(8, 5, 3, 0.82)';
    roundRect(c, bx - 2, by - 2, bw + 4, bh + 4, 4); c.fill();
    const ratio = Math.max(0, u.hp / u.maxHp);
    c.fillStyle = u.side === 'ally' ? (ratio > 0.5 ? '#5fcf8a' : ratio > 0.25 ? '#e8c16a' : '#e2574c') : '#e2574c';
    roundRect(c, bx, by, Math.max(2, bw * ratio), bh, 3); c.fill();
    if (u.shield > 0) {
      c.fillStyle = '#7fd3ff';
      const sw = Math.min(bw, bw * (u.shield / u.maxHp));
      roundRect(c, bx, by - bh - 3 * rs, sw, bh * 0.55, 2); c.fill();
    }
    // 状态字
    const sts = [];
    if (u.statuses.stun) sts.push(['眩', '#ffe08a']);
    if (u.statuses.weaken) sts.push(['弱', '#c9a2ff']);
    if (u.statuses.burn) sts.push(['灼', '#ff9a4a']);
    if (u.statuses.atkDown) sts.push(['压', '#cfd6e0']);
    if (u.statuses.mark) sts.push(['标', '#9fe08a']);
    let sx = bx + bw + 5;
    for (const [ch, col] of sts) {
      c.fillStyle = 'rgba(10, 6, 3, 0.88)'; c.beginPath(); c.arc(sx + 7 * rs, by + bh / 2, 8.5 * rs, 0, Math.PI * 2); c.fill();
      c.strokeStyle = col; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = col; c.font = `${Math.round(10.5 * rs)}px "PingFang SC", "Hiragino Sans GB", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(ch, sx + 7 * rs, by + bh / 2 + 0.5);
      sx += 18 * rs;
    }
    // 复用杂兵立绘的首领：在血条上方绘制专属冠冕徽记（玄紫嵌金）
    const reusedBoss = isBoss && BOSS_IMG[u.heroId] && BOSS_IMG[u.heroId] !== u.heroId;
    if (reusedBoss) drawCrown(c, center.x + u.vx, by - 22 * rs, rs, BOSS_AURA[u.heroId] || '#ffe08a');
    // 名字（首领常显，其他只在选中/悬停时显示）
    const isSel = st.sel === u.uid;
    let nameY = null;
    if (isBoss || isSel) {
      nameY = by - (reusedBoss ? 38 : 6) * rs;
      u._nameY = nameY;
      c.font = `600 ${Math.round(12.5 * rs)}px "PingFang SC", "Hiragino Sans GB", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'bottom';
      c.lineWidth = 3; c.strokeStyle = 'rgba(10, 6, 3, 0.9)';
      c.strokeText(u.name, center.x + u.vx, nameY);
      c.fillStyle = u.side === 'ally' ? '#bfe8ff' : '#ffc4b8';
      c.fillText(u.name, center.x + u.vx, nameY);
    }
    if (isSel && u.alive && st.phase !== 'over') {
      // 选中指示三角：锚定在头顶名字/血条上方（含 Boss 冠冕），不再埋进胸口
      const anchor = (isBoss || isSel) ? ((nameY != null ? nameY : by - 6 * rs) - (reusedBoss ? 14 : 16) * rs) : (by - 14 * rs);
      const arrowY = anchor - Math.sin(t / 240) * 5;
      u._arrowY = arrowY; u._arrowAnchor = anchor;
      c.fillStyle = '#ffe6a8';
      c.beginPath(); c.moveTo(center.x + u.vx - 10, arrowY - 12); c.lineTo(center.x + u.vx + 10, arrowY - 12); c.lineTo(center.x + u.vx, arrowY + 4); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(90, 40, 10, .7)'; c.lineWidth = 1.5; c.stroke();
    }
    c.restore();
  }

  function drawCrown(c, x, y, s, color) {
    c.save();
    c.fillStyle = color; c.strokeStyle = '#f6dc9a'; c.lineWidth = 1.6 * s;
    c.beginPath();
    c.moveTo(x - 10 * s, y + 5 * s); c.lineTo(x - 12 * s, y - 5 * s); c.lineTo(x - 5 * s, y + 0.5 * s);
    c.lineTo(x, y - 8 * s); c.lineTo(x + 5 * s, y + 0.5 * s); c.lineTo(x + 12 * s, y - 5 * s);
    c.lineTo(x + 10 * s, y + 5 * s); c.closePath();
    c.fill(); c.stroke();
    c.fillStyle = '#fff1cf'; c.beginPath(); c.arc(x, y - 8 * s, 1.8 * s, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  function drawProjectiles(c) {
    for (const p of anim.projectiles) {
      const k = Math.max(0, Math.min(1, p.t));
      const x = p.x0 + (p.x1 - p.x0) * k, y = p.y0 + (p.y1 - p.y0) * k;
      const arc = Math.sin(k * Math.PI) * (p.kind === 'arrow' ? 30 : 46);
      const yy = y - arc;
      if (p.kind === 'arrow') {
        const ang = Math.atan2(p.y1 - p.y0, p.x1 - p.x0);
        c.save(); c.translate(x, yy); c.rotate(ang);
        c.strokeStyle = p.color; c.lineWidth = 3.5; c.lineCap = 'round';
        c.beginPath(); c.moveTo(-26, 0); c.lineTo(14, 0); c.stroke();
        c.fillStyle = p.color; c.beginPath(); c.moveTo(22, 0); c.lineTo(8, -5); c.lineTo(8, 5); c.closePath(); c.fill();
        c.restore();
      } else {
        const g = c.createRadialGradient(x, yy, 1, x, yy, 16);
        g.addColorStop(0, '#fff'); g.addColorStop(0.4, p.color); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x, yy, 16, 0, Math.PI * 2); c.fill();
      }
    }
  }

  function drawEffects(c) {
    for (const f of anim.effects) {
      const k = 1 - f.life / f.maxLife;
      c.save();
      if (f.type === 'p') {
        c.globalAlpha = Math.max(0, 1 - k);
        c.fillStyle = f.color;
        c.beginPath(); c.arc(f.x, f.y, f.size * (1 - k * 0.5), 0, Math.PI * 2); c.fill();
      } else if (f.type === 'ring') {
        c.globalAlpha = Math.max(0, 1 - k);
        c.strokeStyle = f.color; c.lineWidth = 4 * (1 - k) + 1;
        c.beginPath(); c.ellipse(f.x, f.y, f.r0 + (f.r1 - f.r0) * k, (f.r0 + (f.r1 - f.r0) * k) * 0.42, 0, 0, Math.PI * 2); c.stroke();
      } else if (f.type === 'dome') {
        c.globalAlpha = Math.max(0, 1 - k * 0.9);
        c.strokeStyle = f.color; c.lineWidth = 4;
        c.beginPath(); c.ellipse(f.x, f.y + 10, f.r + (f.r1 - f.r) * k * 0.4, f.r * 0.9, 0, Math.PI, 0); c.stroke();
        c.globalAlpha *= 0.25; c.fillStyle = f.color;
        c.beginPath(); c.ellipse(f.x, f.y + 10, f.r + (f.r1 - f.r) * k * 0.4, f.r * 0.9, 0, Math.PI, 0); c.fill();
      } else if (f.type === 'slash') {
        c.globalAlpha = Math.max(0, 1 - k);
        c.translate(f.x, f.y); c.rotate(f.angle - 0.5 + k * 0.7);
        c.strokeStyle = f.color; c.lineWidth = 7 * (1 - k * 0.6) * f.scale; c.lineCap = 'round';
        c.beginPath(); c.arc(0, 0, 44 * f.scale, -0.9, 0.9); c.stroke();
        c.globalAlpha *= 0.6; c.lineWidth *= 0.4;
        c.beginPath(); c.arc(0, 0, 60 * f.scale, -0.6, 0.6); c.stroke();
      } else if (f.type === 'bolt') {
        c.globalAlpha = Math.max(0, 1 - k);
        c.strokeStyle = '#eaf4ff'; c.lineWidth = 6; c.lineJoin = 'round'; c.lineCap = 'round';
        c.shadowColor = f.color; c.shadowBlur = 18;
        c.beginPath(); f.pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke();
        c.lineWidth = 2.2; c.strokeStyle = '#fff'; c.stroke();
      }
      c.restore();
    }
  }

  function drawFloats(c) {
    for (const f of anim.floats) {
      const k = 1 - f.life / f.maxLife;
      const alpha = k > 0.72 ? Math.max(0, 1 - (k - 0.72) / 0.28) : 1;
      const pop = k < 0.14 ? 0.6 + 0.4 * (k / 0.14) : 1;
      c.save();
      c.globalAlpha = alpha;
      c.font = `${f.crit ? '900' : '700'} ${Math.round(f.size * pop)}px "Songti SC", "STSong", serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 5; c.strokeStyle = 'rgba(20, 10, 5, 0.92)';
      c.strokeText(f.text, f.x, f.y);
      c.fillStyle = f.color;
      c.fillText(f.text, f.x, f.y);
      c.restore();
    }
  }

  function frame(now) {
    if (!st) return;
    const dt = Math.min(60, now - lastNow); lastNow = now;
    updateAnims(dt);
    draw(now);
    raf = requestAnimationFrame(frame);
  }

  /* ---------------- 界面刷新 ---------------- */
  function statusText(u) {
    const parts = [];
    if (u.statuses.stun) parts.push('眩晕');
    if (u.statuses.weaken) parts.push('虚弱');
    if (u.statuses.burn) parts.push('灼烧');
    if (u.statuses.atkDown) parts.push('压制');
    if (u.statuses.mark) parts.push('标记');
    return parts.join(' · ');
  }
  function unitAva(u) {
    if (u.side === 'ally') return u.ref.q ? `assets/q/${u.ref.q}.webp` : `assets/heroes/${u.heroId}.webp`;
    return u.img;
  }

  let lastStripSig = '';
  function refreshUI() {
    if (!st) return;
    const _sel = getSel();
    st.reachable = (st.phase === 'player' && _sel && _sel.side === 'ally' && _sel.alive && !_sel.acted && !_sel.moved && st.mode !== 'skill') ? reachableFor(_sel) : [];
    // 顶栏
    el.round.textContent = `第 ${st.round} 回合`;
    const ph = st.phase;
    if (el.summary) {
      const boss = st.units.find(u => u.isBoss && u.alive);
      el.summary.textContent = `敌 ${aliveOf('enemy').length} · 我 ${aliveOf('ally').length} · 第 ${st.round} 回合${boss ? ' · ' + boss.boss.mechanicName : ''}`;
    }
    if (el.root) el.root.classList.toggle('tray-on', ph === 'deploy');
    el.phase.className = 'phase-pill ' + (ph === 'deploy' ? 'deploy' : ph === 'player' ? 'ally' : ph === 'enemy' ? 'enemy' : 'enemy');
    el.phase.textContent = ph === 'deploy' ? '布阵阶段' : ph === 'player' ? '我方回合' : ph === 'enemy' ? '敌方回合' : '战斗结束';

    // 底部
    if (ph === 'deploy') {
      el.strip.style.display = 'none';
      el.tray.style.display = 'flex';
      renderDeployTray();
      // 布阵期点选敌军时显示其情报面板（含首领机制）
      const dsel = getSel();
      if (dsel && dsel.side === 'enemy') { el.cmdbar.style.display = 'flex'; renderCmdbar(); }
      else el.cmdbar.style.display = 'none';
      updateHint();
      return;
    }
    el.strip.style.display = 'flex';
    el.cmdbar.style.display = 'flex';
    el.tray.style.display = 'none';
    renderStrip();
    renderCmdbar();
    updateHint();
  }

  function renderDeployTray() {
    const allies = st.units.filter(u => u.side === 'ally');
    const sel = getSel();
    el.tray.innerHTML = `
      <span class="dt-lbl">布阵 · 点好汉再点左侧蓝格</span>
      ${allies.map(u => {
        const inZone = u.col <= 2;
        return `<button class="deploy-chip ${sel && sel.uid === u.uid ? 'selected' : ''} ${inZone ? 'placed' : ''}" data-uid="${u.uid}">
          <span class="dc-ava ${QUALITY[u.quality].cls}"><img src="${unitAva(u)}" alt="" onerror="this.onerror=null;this.src='assets/heroes/${u.heroId}.webp'"></span>
          <span>${u.name}<span class="dc-state"> ${ROLE_SHORT(u.role)} · ${u.hp}</span></span>
        </button>`;
      }).join('')}
      <span class="spacer"></span>
      <button class="btn gold" id="btn-start-battle">布阵完成 · 开战</button>`;
    el.tray.querySelectorAll('.deploy-chip').forEach(b => b.addEventListener('click', () => {
      const u = st.units.find(x => x.uid === b.dataset.uid);
      if (u) { st.sel = st.sel === u.uid ? null : u.uid; Sound.play('select'); refreshUI(); }
    }));
    const sb = el.tray.querySelector('#btn-start-battle');
    if (sb) sb.addEventListener('click', () => startBattle());
  }
  function ROLE_SHORT(role) { return ROLES[role] ? ROLES[role].icon : role; }

  function renderStrip() {
    const units = st.units.filter(u => u.side === 'ally').concat(st.units.filter(u => u.side === 'enemy' && u.alive));
    const sig = units.map(u => `${u.uid}:${u.heroId}:${u.level || ''}:${u.hp}:${u.maxHp}:${u.shield}:${u.alive}:${u.acted}:${st.sel === u.uid}:${statusText(u)}`).join('|');
    if (sig === lastStripSig) return;
    lastStripSig = sig;
    el.strip.innerHTML = units.map(u => {
      const fb = u.side === 'ally' ? ` onerror="this.onerror=null;this.src='assets/heroes/${u.heroId}.webp'"` : ` onerror="this.onerror=null;this.style.visibility='hidden'"`;
      const ratio = Math.max(0, u.hp / u.maxHp) * 100;
      const sts = statusText(u);
      return `<button class="ucard ${u.side === 'enemy' ? 'enemy' : ''} ${st.sel === u.uid ? 'selected' : ''} ${u.alive && u.acted && u.side === 'ally' ? 'acted' : ''} ${!u.alive ? 'dead' : ''}" data-uid="${u.uid}">
        <span class="uc-shield">${u.shield > 0 ? '盾' + u.shield : ''}</span>
        <span class="uc-top">
          <span class="uc-ava ${QUALITY[u.quality].cls}"><img src="${unitAva(u)}" alt=""${fb}></span>
          <span style="min-width:0"><span class="uc-name">${u.name}</span><br><span class="uc-role">${ROLE_SHORT(u.role)}${u.isBoss ? ' · 首领' : ''}${u.side === 'ally' ? ' · Lv.' + u.level : ''}</span></span>
        </span>
        <span class="uc-hp"><i style="width:${ratio}%"></i></span>
        <span class="uc-hptxt"><span>${Math.max(0, u.hp)}/${u.maxHp}</span><span>${u.alive ? '' : '倒下'}</span></span>
        <span class="uc-status">${sts}</span>
      </button>`;
    }).join('');
    el.strip.querySelectorAll('.ucard').forEach(b => b.addEventListener('click', () => selectUnit(b.dataset.uid)));
  }

  function renderCmdbar() {
    const sel = getSel();
    const ph = st.phase;
    let infoHTML, btnsHTML = '';
    if (ph === 'enemy') {
      infoHTML = `<div class="cmd-info"><div class="ci-text"><div class="ci-name">敌方行动中……</div><div class="ci-desc">好汉们稳住阵脚</div></div></div>`;
      el.cmdbar.innerHTML = infoHTML;
      return;
    }
    if (ph === 'over') {
      infoHTML = `<div class="cmd-info"><div class="ci-text"><div class="ci-name">战斗结束</div><div class="ci-desc">结算中……</div></div></div>`;
      el.cmdbar.innerHTML = infoHTML;
      return;
    }
    if (sel && sel.alive) {
      const q = QUALITY[sel.quality];
      const isAlly = sel.side === 'ally';
      const role = ROLES[sel.role];
      const counterTxt = isAlly ? `${role.icon} ${sel.role} · 克${role.counters}` : `${role.icon} ${sel.role} · 被${role.weakTo}克`;
      let desc;
      // R2-08：首领基础数值（攻/移/射）已并入统一 .ci-stats 徽章行，描述只留机制
      if (!isAlly) desc = (sel.isBoss ? `【${sel.boss.mechanicName}】${sel.boss.mechanicDesc}` : (sel.guard ? '存活时为祝朝奉挡下 45% 伤害' : '普通敌军'));
      else if (sel.statuses.stun) desc = '眩晕中：本回合无法行动';
      else if (sel.acted) desc = `本回合已行动 · 被动 ${sel.passive.name}：${sel.passive.desc}`;
      else if (st.mode === 'skill') desc = `「${sel.skills[st.skillIdx].def.name}」：${sel.skills[st.skillIdx].def.description}`;
      else if (sel.moved) desc = `已移动，可攻击或施放技能 · 被动 ${sel.passive.name}：${sel.passive.desc}`;
      else desc = `被动 ${sel.passive.name}：${sel.passive.desc}`;
      const stTxt = statusText(sel);
      const tail = stTxt ? ' · ' + stTxt : (sel.shield > 0 ? ' · 护盾 ' + sel.shield : '');
      const statsHTML = `<div class="ci-stats"><span class="ci-stat">生命<b>${Math.max(0, sel.hp)}/${sel.maxHp}</b></span><span class="ci-stat">攻击<b>${sel.atk}</b></span><span class="ci-stat">移动<b>${sel.move}</b></span><span class="ci-stat">射程<b>${sel.range}</b></span></div>`;
      infoHTML = `<div class="cmd-info">
        <div class="ci-ava ${q.cls}"><img src="${unitAva(sel)}" alt="" onerror="this.onerror=null;this.style.visibility='hidden'"></div>
        <div class="ci-text">
          <div class="ci-name">${sel.epithet && isAlly ? sel.epithet + ' · ' : ''}${sel.name}<small>${counterTxt}${tail}</small></div>
          ${statsHTML}
          <div class="ci-desc" title="${escHTML(desc)}">${escHTML(desc)}</div>
        </div>
      </div>`;
      if (isAlly && !sel.acted) {
        sel.skills.forEach((sk, i) => {
          const armed = st.mode === 'skill' && st.skillIdx === i;
          if (!sk.unlocked) {
            btnsHTML += `<button class="btn skill locked" disabled title="等级 ${LEVEL_UNLOCK_SKILL2} 解锁">觉醒技 <span class="uses">Lv.${LEVEL_UNLOCK_SKILL2}</span></button>`;
          } else if (sk.used) {
            btnsHTML += `<button class="btn skill locked" disabled>${sk.def.name} <span class="uses">已用</span></button>`;
          } else {
            btnsHTML += `<button class="btn skill ${armed ? 'armed' : ''}" data-skill="${i}">${i === 0 ? '名将技' : '觉醒技'} · ${sk.def.name} <span class="uses">${armed ? '选目标' : '1次'}</span></button>`;
          }
        });
        if (sel.moved && sel.moveFrom) btnsHTML += `<button class="btn dark small" data-act="undo">撤回走位</button>`;
        btnsHTML += `<button class="btn dark small" data-act="wait">待机</button>`;
      }
    } else {
      infoHTML = `<div class="cmd-info"><div class="ci-text"><div class="ci-name">${ph === 'player' ? '轮到我方行动' : ''}</div><div class="ci-desc">${ph === 'player' ? '点选好汉：蓝格移动 → 点敌人普攻，或使用名将技' : ''}</div></div></div>`;
    }
    if (ph === 'player') btnsHTML += auto ? `<button class="btn ghost" disabled>自动中…</button>` : `<button class="btn gold" data-act="end">结束回合</button>`;
    el.cmdbar.innerHTML = infoHTML + `<div class="cmd-btns">${btnsHTML}</div>`;
    el.cmdbar.querySelectorAll('[data-skill]').forEach(b => b.addEventListener('click', () => toggleSkillMode(+b.dataset.skill)));
    el.cmdbar.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.act;
      if (a === 'end') { if (st.phase === 'player' && !busy) endPlayerTurn(); }
      else if (a === 'wait') { const s = getSel(); if (s && s.side === 'ally' && s.alive && !busy) { s.acted = true; s.moved = true; st.sel = null; st.mode = 'idle'; st.reachable = []; Sound.play('click'); refreshUI(); postAction(); } }
      else if (a === 'undo') undoMove();
    }));
  }

  function toggleSkillMode(idx) {
    if (!st || st.phase !== 'player' || busy) return;
    const sel = getSel();
    if (!sel || sel.side !== 'ally' || !sel.alive || sel.acted) return;
    const sk = sel.skills[idx];
    if (!sk || !sk.unlocked || sk.used) return;
    if (st.mode === 'skill' && st.skillIdx === idx) { st.mode = 'idle'; Sound.play('cancel'); }
    else {
      if (!validSkillTargets(sel, sk.def).length) {
        toast(skillShapeOf(sk.def.e) === 'ring8' ? `「${sk.def.name}」周围八格没有敌人，先走位靠近再施放` : '射程内没有可作用的目标');
        Sound.play('error'); return;
      }
      st.mode = 'skill'; st.skillIdx = idx; Sound.play('click');
    }
    refreshUI();
  }

  function updateHint() {
    let text = '';
    const sel = getSel();
    if (st.phase === 'deploy') {
      text = (sel && sel.side === 'enemy') ? '敌军情报：点左侧蓝格可继续布阵，点好汉可查看我军' : '点好汉再点左侧蓝格放置；点已站人格子可互换；点敌军查看情报';
    } else if (st.phase === 'enemy') {
      text = '敌方行动中……';
    } else if (st.phase === 'over') {
      text = '';
    } else if (st.mode === 'skill' && sel) {
      text = `选择「${sel.skills[st.skillIdx].def.name}」的目标（金格），点空白处取消`;
    } else if (!sel) {
      text = '点一名好汉：蓝格移动、点敌人普攻、或用名将技';
    } else if (sel.side === 'enemy') {
      text = '敌情：红格为我方普攻可达范围';
    } else if (sel.acted) {
      text = '已行动，换下一位好汉；或点「结束回合」';
    } else if (!sel.moved) {
      text = '点蓝格即移动（走错可点原位撤回）；红格敌人可普攻';
    } else {
      text = '点红格敌人普攻，或使用名将技；也可「撤回走位」';
    }
    if (text) hint(text); else clearHint();
  }

  function showInlineHelp() {
    hint('点好汉 → 蓝格移动 → 点敌人普攻；名将技每场一次；结束回合后敌军行动', 4200);
  }

  let bondBannerTimer = 0;
  function showBondBanner(bond) {
    if (!el.bond || !st) return;
    const members = bond.members.map(r => DB.byRank[r]).filter(Boolean);
    const avas = members.map(h => {
      const u = st.units.find(x => x.side === 'ally' && x.ref && x.ref.rank === h.rank);
      const src = u ? unitAva(u) : (h.q ? `assets/q/${h.q}.webp` : `assets/heroes/${h.id}.webp`);
      return `<span class="bb-ava"><img src="${src}" alt="${escHTML(h.name)}" onerror="this.onerror=null;this.style.visibility='hidden'"></span>`;
    }).join('');
    el.bond.innerHTML = `<span class="bb-avas">${avas}</span><span class="bb-txt"><b>羁绊合击 · ${escHTML(bond.name)}</b><span>${escHTML(bond.target)} · 全队攻击总和的 ${Math.round(bond.ratio * 100)}%</span></span>`;
    el.bond.classList.remove('show'); void el.bond.offsetWidth; el.bond.classList.add('show');
    clearTimeout(bondBannerTimer);
    bondBannerTimer = setTimeout(() => { if (el.bond) el.bond.classList.remove('show'); }, 700);
  }

  function toast(msg) { if (opts && opts.toast) opts.toast(msg); }

  function retreat() {
    if (!st || st.phase === 'over') return;
    st.retreating = true;
    finish(false, '已撤退');
  }
  function dismiss() {
    sessionId++;
    st = null;
    stopLoop();
    anim.tweens = [];
  }
  function getState() { return st; }

  return { open, close, retreat, dismiss, getState, selectUnit, startBattle, toggleAuto, cycleSpeed, endPlayerTurn };
})();
