/* 界面：标题、主城、征战地图、剧情、酒肆、名册、弹窗 */
const UI = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const SCREENS = ['title', 'hub', 'journey', 'battle', 'recruit', 'roster'];
  const BOSS_ART = {
    'boss-gao-qiu': 'assets/portraits/boss-gao-qiu.webp',
    'boss-zhu-chaofeng': 'assets/portraits/enemy-vanguard.webp',
    'boss-shi-wengong': 'assets/portraits/enemy-archer.webp',
    'boss-fang-la': 'assets/portraits/enemy-strategist.webp',
  };
  const MUSIC = { title: 'hub', hub: 'hub', journey: 'hub', roster: 'hub', recruit: 'recruit', battle: 'battle' };
  const state = { screen: 'title', journeySel: null, journeyElite: false, journeyClosed: false, roster: { filter: 'owned', role: 'all', sel: null } };

  function toast(msg) {
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 2500);
  }
  function heroArt(h) { return h.q ? `assets/q/${h.q}.webp` : `assets/heroes/${h.id}.webp`; }
  function heroDetailArt(h) { return heroArt(h); }
  // 非 Q 版好汉 img 的兜底：资源缺失时留白而不是破图
  const plainImgErr = ` onerror="this.onerror=null;this.style.visibility='hidden'"`;
  // 国风内联 SVG 图标（symbol 定义在 index.html）
  const ico = (n) => `<svg class="ico" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;

  /* ---------------- 遮罩统一管理 ----------------
     每个弹窗通过 openOverlay(html, ctx) 打开：
     ctx.dismissible=false 时 Escape 不关闭（战斗结算）；
     ctx.cleanup 在任意关闭路径上统一执行（如注销剧情键盘监听）；
     ctx.onDismiss 仅在 Escape / 遮罩点击等「取消」路径执行。 */
  let overlayCtx = null;
  function openOverlay(html, ctx = {}) {
    const ov = $('#overlay');
    overlayCtx = ctx;
    ov.className = 'show';
    ov.innerHTML = html;
  }
  function closeOverlay(dismissed = false) {
    const ov = $('#overlay');
    const ctx = overlayCtx; overlayCtx = null;
    if (ov) { ov.className = ''; ov.innerHTML = ''; }
    if (ctx) {
      if (ctx.cleanup) { try { ctx.cleanup(); } catch (e) { /* 忽略清理异常 */ } }
      if (dismissed) {
        // 取消路径清理焦点，避免空格/回车误触重开弹窗
        const ae = document.activeElement;
        if (ae && ae !== document.body && typeof ae.blur === 'function') ae.blur();
        if (ctx.onDismiss) { try { ctx.onDismiss(); } catch (e) { /* 忽略回调异常 */ } }
      }
    }
  }

  /* ---------------- 顶栏 ---------------- */
  function topbarHTML(opts = {}) {
    const d = Save.data;
    return `<div class="topbar">
      ${opts.back ? `<button class="icon-btn" data-nav="${opts.back}" title="返回" aria-label="返回">←</button>` : ''}
      ${opts.showUser !== false ? `<div class="user-chip"><span class="avatar">${escHTML((d.name || '义').slice(0, 1))}</span>${escHTML(d.name)}</div>` : ''}
      <span class="chip"><span class="ic" aria-hidden="true">${ico('coin')}</span><span class="lbl">铜钱</span><b data-res-chip="coins">${fmtNum(d.coins)}</b></span>
      <span class="chip"><span class="ic" aria-hidden="true">${ico('grain')}</span><span class="lbl">粮草</span><b data-res-chip="grain">${fmtNum(d.grain)}</b></span>
      <span class="chip"><span class="ic" aria-hidden="true">${ico('token')}</span><span class="lbl">军令</span><b data-res-chip="tokens">${d.tokens}</b><span class="lbl">/${TOKEN_MAX}</span></span>
      <span class="spacer"></span>
      <button class="icon-btn ${d.music ? '' : 'off'}" data-audio="music" title="背景音乐" aria-label="背景音乐">♪</button>
      <button class="icon-btn ${d.sfx ? '' : 'off'}" data-audio="sfx" title="音效" aria-label="音效">${d.sfx ? ico('bell') : ico('mute')}</button>
      <button class="icon-btn" data-help title="玩法说明" aria-label="玩法说明">?</button>
    </div>`;
  }
  function bindTopbar(root) {
    $$('[data-nav]', root).forEach(b => b.addEventListener('click', () => { Sound.play('page'); go(b.dataset.nav); }));
    $$('[data-audio]', root).forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.audio;
      if (k === 'music') { Save.data.music = !Save.data.music; Sound.setMusicOn(Save.data.music); b.classList.toggle('off', !Save.data.music); }
      else { Save.data.sfx = !Save.data.sfx; Sound.setSfxOn(Save.data.sfx); b.innerHTML = Save.data.sfx ? ico('bell') : ico('mute'); b.classList.toggle('off', !Save.data.sfx); if (Save.data.sfx) Sound.play('click'); }
      Save.save();
    }));
    $$('[data-help]', root).forEach(b => b.addEventListener('click', () => { Sound.play('click'); showHelp(); }));
  }
  function refreshResourceChips() {
    const d = Save.data;
    if (!d) return;
    $$('[data-res-chip="coins"]').forEach(n => { n.textContent = fmtNum(d.coins); });
    $$('[data-res-chip="grain"]').forEach(n => { n.textContent = fmtNum(d.grain); });
    $$('[data-res-chip="tokens"]').forEach(n => { n.textContent = d.tokens; });
  }

  /* ---------------- 屏幕切换 ---------------- */
  function go(name, params = {}) {
    closeOverlay();
    if (Save.data) Save.dailyReset();
    state.screen = name;
    if (name === 'battle') { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-battle')); return; }
    Battle.close(); Battle.dismiss();
    if (name === 'journey') { state.journeyClosed = false; if (params.select != null) { state.journeySel = params.select; state.journeyElite = !!params.elite; } }
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
    if (name === 'title') renderTitle();
    else if (name === 'hub') renderHub();
    else if (name === 'journey') renderJourney();
    else if (name === 'recruit') renderRecruit();
    else if (name === 'roster') renderRoster();
    if (MUSIC[name]) Sound.setTrack(MUSIC[name], name === 'recruit' ? 0.4 : 0.42);
  }

  /* ---------------- 标题页 ---------------- */
  function renderTitle() {
    const root = $('#screen-title');
    const hasSave = Save.has() && Save.data;
    const d = Save.data;
    root.innerHTML = `
      <div class="title-inner">
        <div class="title-vertical">是好汉就上山</div>
        <div class="title-seal">梁山聚义 · 战棋重制</div>
        <div class="title-card">
          <h2>替天行道</h2>
          <p class="sub">Q 版水浒战棋重制版。聚义梁山，招募一百单八将，布阵征战六段山河。</p>
          ${hasSave ? `
            <button class="btn" id="btn-continue">继续征途 · ${escHTML(d.name)}</button>
            <button class="btn dark" id="btn-restart" style="margin-top:10px">重新开始</button>
          ` : `
            <label for="name-input">好汉名号（最多 8 字）</label>
            <input id="name-input" class="name-input" maxlength="8" placeholder="例如：及时雨" value="及时雨" autocomplete="off">
            <button class="btn" id="btn-start">开始聚义</button>
          `}
        </div>
      </div>
      <div class="title-foot">原创 Q 版水浒战棋 · 单机玩法 · 进度保存在本机浏览器</div>`;
    const cont = $('#btn-continue', root);
    if (cont) cont.addEventListener('click', () => { Sound.play('confirm'); go('hub'); });
    const restart = $('#btn-restart', root);
    if (restart) restart.addEventListener('click', async () => {
      const ok = await confirmModal('重新开始', '将清空本机存档（等级、已招募好汉与通关进度），重新取名开始。确定吗？', '重新开始', '再想想');
      if (ok) { Save.reset(); Sound.play('click'); renderTitle(); }
    });
    const start = $('#btn-start', root);
    if (start) {
      const input = $('#name-input', root);
      const doStart = () => {
        Save.start(input.value);
        Sound.ensure(); Sound.play('confirm');
        Sound.setMusicOn(Save.data.music); Sound.setSfxOn(Save.data.sfx);
        toast(`欢迎，${Save.data.name}！点选山寨匾额开始聚义`);
        go('hub');
      };
      start.addEventListener('click', doStart);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') doStart(); });
      setTimeout(() => input.focus(), 60);
    }
  }

  /* ---------------- 主城 ---------------- */
  function renderHub() {
    const root = $('#screen-hub');
    const d = Save.data;
    const nextId = Save.nextChapterId();
    const nextCh = nextId ? DB.chapterById[nextId] : null;
    const team = Save.teamHeroes();
    const spots = [
      { key: 'journey', x: 42, y: 31, glyph: '战', name: '聚义厅 · 征战', tag: nextCh ? `待启 · 第${nextId}章 ${nextCh.name}` : '六章皆已平定 · 可再战精英', badge: nextCh ? '!' : '', primary: true },
      { key: 'recruit', x: 17, y: 50, glyph: '酒', name: '聚义酒肆 · 招贤', tag: '铜钱招贤 · 单抽 / 十连', badge: '' },
      { key: 'roster', x: 80, y: 46, glyph: '将', name: '一百单八将', tag: `已得 ${Object.keys(d.roster).length}/108 · 编队养成`, badge: '' },
    ];
    root.innerHTML = `
      ${topbarHTML()}
      <div class="hub-stage">
        ${spots.map(s => `<button class="hotspot ${s.primary ? 'primary' : ''}" style="--hx:${s.x}%;top:${s.y}%" data-go="${s.key}">
          ${s.badge ? `<span class="badge">${s.badge}</span>` : ''}
          <span class="plaque"><span class="glyph">${s.glyph}</span>${s.name}</span>
          <span class="tag">${s.tag}</span>
        </button>`).join('')}
      </div>
      <div class="hub-bottom">
        <div class="hub-team">
          <span class="tm-lbl">上阵五虎</span>
          ${team.map(t => `<span class="tm-ava ${QUALITY[t.hero.quality].cls}" title="${escHTML(t.hero.epithet)} · ${escHTML(t.hero.name)} Lv.${t.level}" data-roster="${t.hero.id}">
            <img src="${heroArt(t.hero)}" alt="${escHTML(t.hero.name)}"${heroImgAttr(t.hero)}><span class="lv">${t.level}</span></span>`).join('')}
          <span class="power">战力 <b>${fmtNum(DB.teamPower(d.team))}</b></span>
        </div>
      </div>`;
    bindTopbar(root);
    $$('[data-go]', root).forEach(b => b.addEventListener('click', () => { Sound.play('confirm'); go(b.dataset.go); }));
    $$('[data-roster]', root).forEach(b => b.addEventListener('click', () => { state.roster.sel = b.dataset.roster; go('roster'); }));
  }

  /* ---------------- 征战地图 ---------------- */
  function renderJourney() {
    const root = $('#screen-journey');
    const d = Save.data;
    if (state.journeySel == null && !state.journeyClosed) state.journeySel = Save.nextChapterId() || 1;
    const sel = state.journeySel != null ? DB.chapterById[state.journeySel] : null;
    const unlocked = id => Save.chapterUnlocked(id);
    let pathD = '';
    DB.chapters.forEach((c, i) => {
      const x = c.x * 10, y = c.y * 5.62;
      pathD += (i === 0 ? `M${x},${y}` : ` L${x},${y}`);
    });
    root.innerHTML = `
      ${topbarHTML({ back: 'hub' })}
      <div class="page-head">
        <div class="page-title">征战 · 六段山河</div>
        <div class="page-sub">普通耗军令 2 · 精英耗军令 5 · 每日恢复至 ${TOKEN_MAX} · ${REFILL_GRAIN} 粮草可补 ${REFILL_TOKENS} 军令</div>
        <span class="spacer" style="flex:1"></span>
        <button class="btn dark small" id="btn-refill">补给军令 +${REFILL_TOKENS} · ${REFILL_GRAIN} 粮草</button>
      </div>
      <div class="journey-stage">
        <svg class="journey-svg" viewBox="0 0 1000 562" preserveAspectRatio="none" aria-hidden="true">
          <path d="${pathD}" fill="none" stroke="rgba(20,12,6,.7)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="${pathD}" fill="none" stroke="rgba(248,224,162,.82)" stroke-width="3.5" stroke-dasharray="2 14" stroke-linecap="round"/>
        </svg>
        ${DB.chapters.map(c => {
          const p = d.progress[c.id];
          const un = unlocked(c.id);
          const cls = [c.id === state.journeySel ? 'selected' : '', !un ? 'locked' : '', p.normal ? 'cleared' : '', (un && !p.normal && Save.nextChapterId() === c.id) ? 'current' : ''].join(' ');
          const stars = p.normal ? (p.elite ? '普通✓ 精英✓' : '已通关') : un ? '可挑战' : '未解锁';
          return `<button class="jnode ${cls}" style="left:${c.x}%;top:${c.y}%" data-ch="${c.id}">
            <span class="orb">${un ? c.id : '锁'}</span>
            <span class="jn-name">${c.name}</span>
            <span class="jstars">${stars}</span>
          </button>`;
        }).join('')}
      </div>
      <div id="jcard-box"></div>`;
    bindTopbar(root);
    $$('.jnode', root).forEach(b => b.addEventListener('click', () => {
      state.journeySel = +b.dataset.ch; state.journeyClosed = false;
      state.journeyElite = !!d.progress[state.journeySel].normal && !d.progress[state.journeySel].elite && state.journeyElite;
      Sound.play('select');
      renderJourney();
    }));
    $('#btn-refill', root).addEventListener('click', () => {
      if (d.tokens >= TOKEN_MAX) { toast('军令已满'); return; }
      if (!Save.spend('grain', REFILL_GRAIN)) { toast(`粮草不足（需要 ${REFILL_GRAIN}）`); Sound.play('error'); return; }
      const add = Math.min(REFILL_TOKENS, TOKEN_MAX - d.tokens);
      d.tokens += add; Save.save(); Sound.play('buy');
      toast(`军令 +${add}（当前 ${d.tokens}/${TOKEN_MAX}）`); renderJourney();
    });
    root.classList.toggle('card-open', !!sel);
    if (sel) renderJourneyCard(sel); else $('#jcard-box').innerHTML = '';
  }

  function renderJourneyCard(c) {
    const box = $('#jcard-box');
    if (!box) return;
    const d = Save.data;
    const un = Save.chapterUnlocked(c.id);
    const p = d.progress[c.id];
    const elite = state.journeyElite && p.normal;
    const boss = c.bossId ? DB.bosses[c.bossId] : null;
    const mult = elite ? ELITE_REWARD_MULT : 1;
    const rw = { gold: Math.round(c.reward.gold * mult), grain: Math.round(c.reward.grain * mult) };
    const eliteFirst = elite && !p.elite;
    const eliteBonus = Math.round(c.reward.gold * ELITE_FIRST_BONUS_GOLD);
    const rh = DB.byRank[c.rewardHeroRank];
    const firstClear = !p.normal && !p.elite;
    const cost = elite ? 5 : 2;
    box.innerHTML = `<div class="jcard">
      <button class="jc-close" data-close-jcard aria-label="关闭">✕</button>
      <div class="jc-kicker">第${'一二三四五六'[c.id - 1]}章 · ${c.terrain || ''}</div>
      <h3>${c.name}</h3>
      <div class="jc-sub">${c.title}${c.place ? ' · ' + c.place : ''}</div>
      ${un ? `
        <div class="jc-brief">${c.brief}</div>
        <div class="jc-meta">
          <b>目标：</b>${c.goal || '击破全部敌军'}<br>
          <b>敌军：</b>${c.enemyName}${boss ? ` · 首领 ${boss.name}` : ''}<br>
          ${boss ? `<b>首领机制 · ${boss.mechanicName}：</b>${boss.mechanicDesc}` : ''}
        </div>
        <div class="diff-toggle">
          <button class="${elite ? '' : 'on'}" data-diff="normal" ${elite ? '' : 'aria-pressed="true"'}>普通<small>敌军 ×1.0 · 奖励 ×1.0</small></button>
          <button class="${elite ? 'on' : ''}" data-diff="elite" ${p.normal ? '' : 'disabled title="先通关普通难度" '}>精英<small>敌军 ×${ELITE_ENEMY_MULT.toFixed(2)} · 奖励 ×${ELITE_REWARD_MULT}</small></button>
        </div>
        <div class="jc-rewards">
          <span class="chip">${ico('coin')} 铜钱 <b>+${rw.gold}</b></span>
          <span class="chip">${ico('grain')} 粮草 <b>+${rw.grain}</b></span>
          ${eliteFirst ? `<span class="chip">${ico('gift')} 精英首通 <b>+${eliteBonus} 铜钱</b></span>` : ''}
          <span class="chip">${ico('token')} 军令 <b>-${cost}</b></span>
          ${firstClear && rh ? `<span class="chip quality-${rh.quality}"><span class="q-dot"></span>首通好汉 <b>${rh.epithet} · ${rh.name}</b></span>` : ''}
        </div>
        <div class="jc-actions">
          <button class="btn" data-go-story>观看剧情 · 出征</button>
          <button class="btn gold" data-go-battle>直接布阵</button>
        </div>
      ` : `
        <div class="jc-brief">此地位于更远的山河，需要先通关上一章才会开放。</div>
        <div class="jc-meta">${c.hook || ''}</div>
        <div class="jc-actions"><button class="btn dark" data-close-jcard>知道了</button></div>
      `}
    </div>`;
    $$('[data-close-jcard]', box).forEach(b => b.addEventListener('click', () => { state.journeySel = null; state.journeyClosed = true; box.innerHTML = ''; renderJourney(); }));
    $$('[data-diff]', box).forEach(b => b.addEventListener('click', () => { state.journeyElite = b.dataset.diff === 'elite'; Sound.play('click'); renderJourneyCard(c); }));
    const gs = $('[data-go-story]', box); if (gs) gs.addEventListener('click', () => startChapterFlow(c.id, elite, true));
    const gb = $('[data-go-battle]', box); if (gb) gb.addEventListener('click', () => startChapterFlow(c.id, elite, false));
  }

  function startChapterFlow(chapterId, elite, withStory) {
    const d = Save.data;
    if (!Save.chapterUnlocked(chapterId)) { toast('尚未解锁'); return; }
    const cost = elite ? 5 : 2;
    if (d.tokens < cost) { toast(`军令不足（需要 ${cost}），可在征战页用粮草补给`); Sound.play('error'); return; }
    const chapter = DB.chapterById[chapterId];
    const begin = () => {
      if (!Save.spend('tokens', cost)) { toast('军令不足'); return; }
      Sound.play('march');
      go('battle');
      Battle.open({
        chapterId, elite, team: Save.teamHeroes(),
        onEnd: onBattleEnd,
        onHelp: showHelp,
        onRetreat: doRetreat,
        toast,
      });
    };
    if (withStory && chapter.beats && chapter.beats.length) showStory(chapter, begin);
    else begin();
  }

  async function doRetreat() {
    const ok = await confirmModal('撤退', '撤退将放弃本次战斗（已消耗的军令不退还）。确定撤退吗？', '撤退', '继续战斗');
    if (ok) Battle.retreat();
  }

  function onBattleEnd(result) {
    const d = Save.data;
    const c = DB.chapterById[result.chapterId];
    if (result.retreat) {
      Battle.close(); Battle.dismiss();
      toast('已撤退，调整阵容再来');
      go('journey', { select: result.chapterId, elite: result.elite });
      return;
    }
    if (result.win) {
      const wasCleared = d.progress[c.id].normal || d.progress[c.id].elite;
      const eliteFirst = result.elite && !d.progress[c.id].elite;
      const mult = result.elite ? ELITE_REWARD_MULT : 1;
      const gold = Math.round(c.reward.gold * mult);
      const grain = Math.round(c.reward.grain * mult);
      const eliteBonus = eliteFirst ? Math.round(c.reward.gold * ELITE_FIRST_BONUS_GOLD) : 0;
      d.coins += gold + eliteBonus; d.grain += grain;
      if (result.elite) { d.progress[c.id].elite = true; d.progress[c.id].normal = true; }
      else d.progress[c.id].normal = true;
      let newHero = null, dupBonus = 0;
      if (!wasCleared) {
        const rh = DB.byRank[c.rewardHeroRank];
        if (rh && Save.grantHero(rh.id)) newHero = rh;
        else if (rh) { dupBonus = DUP_HERO_REFUND; d.coins += dupBonus; }
      }
      const fullTeam = d.team.length >= TEAM_MAX;
      Save.save();
      Sound.play('coin');
      const nextId = c.id < DB.chapters.length ? c.id + 1 : null;
      const nextCh = nextId ? DB.chapterById[nextId] : null;
      showResult({
        win: true, chapter: c, elite: result.elite, gold, grain, eliteBonus, newHero, dupBonus, fullTeam, rounds: result.rounds,
        nextCh,
        onRetry: () => { Battle.close(); Battle.dismiss(); startChapterFlow(c.id, result.elite, false); },
        onNext: nextId ? () => { Battle.close(); Battle.dismiss(); state.journeySel = nextId; state.journeyElite = false; go('journey', { select: nextId, elite: false }); } : null,
        onBack: () => { Battle.close(); Battle.dismiss(); go('journey', { select: c.id, elite: result.elite }); },
      });
    } else {
      showResult({
        win: false, chapter: c, elite: result.elite, rounds: result.rounds,
        onRetry: () => { Battle.close(); Battle.dismiss(); startChapterFlow(c.id, result.elite, false); },
        onBack: () => { Battle.close(); Battle.dismiss(); state.roster.filter = 'owned'; go('roster'); },
        onBackJourney: () => { Battle.close(); Battle.dismiss(); go('journey', { select: c.id, elite: result.elite }); },
      });
    }
  }

  function showResult(o) {
    const overlay = $('#overlay');
    // 结算弹窗不可用 Escape 关闭，避免停留在 phase==='over' 的战斗页软锁；只能通过按钮离开
    openOverlay(`<div class="ov-backdrop"></div>
      <div class="modal result-card">
        <div class="result-seal ${o.win ? '' : 'lose'}">${o.win ? '胜' : '败'}</div>
        <h2>${o.win ? (o.elite ? '精英告捷' : '大获全胜') : '暂落下风'}</h2>
        <div class="rs-sub">${o.win
          ? `第${'一二三四五六'[o.chapter.id - 1]}章 · ${o.chapter.name}${o.elite ? '（精英）' : ''} · 历时 ${o.rounds} 回合`
          : `${o.chapter.name} · 敌军势大。升级好汉、调整站位或先挑战普通难度后再来。`}</div>
        ${o.win ? `
          <div class="result-rewards">
            <span class="chip">${ico('coin')} 铜钱 <b>+${o.gold}</b></span>
            ${o.eliteBonus ? `<span class="chip">${ico('gift')} 精英首通 <b>+${o.eliteBonus} 铜钱</b></span>` : ''}
            <span class="chip">${ico('grain')} 粮草 <b>+${o.grain}</b></span>
            ${o.dupBonus ? `<span class="chip">${ico('coin')} 重复好汉折算 <b>+${o.dupBonus}</b></span>` : ''}
          </div>
          ${o.newHero ? `<div class="result-hero quality-${o.newHero.quality}">
            <div class="rh-art"><img src="${heroDetailArt(o.newHero)}" alt="${escHTML(o.newHero.name)}"${heroImgAttr(o.newHero)}></div>
            <div class="rh-txt"><b>${escHTML(o.newHero.epithet)} · ${escHTML(o.newHero.name)}</b>新好汉入伙！${ROLES[o.newHero.role].icon} ${o.newHero.role} · ${QUALITY[o.newHero.quality].name}将 —— ${o.fullTeam ? '已收入名册（上阵已满 5 人，请到名册调整编队）' : '已加入上阵队列'}</div>
          </div>` : ''}
          ${o.dupBonus ? `<div class="rs-stats">首通奖励好汉已提前拥有，已折算为 +${o.dupBonus} 铜钱发放</div>` : ''}
          ${(o.newHero || o.dupBonus) ? '' : `<div class="rs-stats">本次获得常规奖励</div>`}
          <div class="m-actions">
            <button class="btn dark small" data-res="retry">再战</button>
            <button class="btn dark small" data-res="back">返回地图</button>
            ${o.onNext ? `<button class="btn gold" data-res="next">下一章 · ${o.nextCh.name}</button>` : ''}
          </div>
        ` : `
          <div class="m-actions">
            <button class="btn dark small" data-res="backJourney">返回地图</button>
            <button class="btn dark small" data-res="back">调整阵容</button>
            <button class="btn gold" data-res="retry">再战一次</button>
          </div>`}
      </div>`, { dismissible: false });
    $$('[data-res]', overlay).forEach(b => b.addEventListener('click', () => {
      Sound.play('click'); closeOverlay(false);
      const a = b.dataset.res;
      if (a === 'retry') o.onRetry();
      else if (a === 'next') o.onNext();
      else if (a === 'backJourney') { o.onBackJourney ? o.onBackJourney() : o.onBack(); }
      else o.onBack();
    }));
  }

  /* ---------------- 剧情 ---------------- */
  function speakerInfo(id, chapter) {
    if (id === '旁白') return { name: '旁白', narr: true, art: null };
    if (DB.byId[id]) {
      const h = DB.byId[id];
      return { name: `${h.epithet} · ${h.name}`, narr: false, art: heroDetailArt(h), hero: h };
    }
    if (DB.bosses[id]) {
      const b = DB.bosses[id];
      return { name: `${b.epithet || '首领'} · ${b.name}`, narr: false, art: BOSS_ART[id] || 'assets/portraits/enemy-vanguard.webp' };
    }
    return { name: id, narr: true, art: null };
  }
  function showStory(chapter, onDone) {
    const overlay = $('#overlay');
    const beats = chapter.beats;
    let idx = 0;
    let closed = false;
    function onKey(e) {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); }
      // Escape 由全局弹窗管理处理：等同取消出征（返回征战地图，不扣军令）
    }
    function cleanup() { window.removeEventListener('keydown', onKey); }
    openOverlay(`
      <div class="ov-backdrop"></div>
      <div class="story-wrap">
        <div class="story-top">
          <div class="story-title">
            <div class="st-kicker">第${'一二三四五六'[chapter.id - 1]}章 · ${chapter.place || ''}${chapter.year ? ' · ' + chapter.year + '年' + (chapter.season || '') : ''}</div>
            <h3>${chapter.name} —— ${chapter.title}</h3>
          </div>
          <span style="flex:1"></span>
          <button class="btn dark small" id="story-skip">跳过剧情 ▶▶</button>
        </div>
        <div class="story-box" id="story-box">
          <div class="story-ava" id="story-ava"></div>
          <div class="story-text">
            <span class="story-speaker" id="story-speaker"></span>
            <div class="story-line" id="story-line"></div>
            <div class="story-foot">
              <span class="story-foot-l">
                <span class="dots" id="story-dots"></span>
                <span class="story-prog" id="story-progress"></span>
              </span>
              <span class="next-hint">点击 / 空格 继续 · Esc 取消 ▸</span>
            </div>
          </div>
        </div>
      </div>`, { dismissible: true, cleanup });
    const lineEl = $('#story-line'), spEl = $('#story-speaker'), avaEl = $('#story-ava'), dotsEl = $('#story-dots'), progEl = $('#story-progress');
    function render() {
      const [sid, text] = beats[idx];
      const info = speakerInfo(sid, chapter);
      spEl.textContent = info.name;
      spEl.style.display = info.narr ? 'none' : '';
      lineEl.textContent = text;
      if (info.narr) { avaEl.className = 'story-ava narr show'; avaEl.textContent = '书'; }
      else {
        avaEl.className = 'story-ava show'; avaEl.innerHTML = '';
        const im = document.createElement('img'); im.src = info.art; im.alt = info.name;
        // 单一 error 处理器：首次失败切到 3D 兜底，仅当兜底也失败才隐藏
        im.addEventListener('error', () => {
          if (info.hero && !im.dataset.fb) { im.dataset.fb = '1'; im.src = `assets/heroes/${info.hero.id}.webp`; }
          else { im.style.visibility = 'hidden'; }
        });
        avaEl.appendChild(im);
      }
      dotsEl.innerHTML = beats.map((_, i) => `<i class="${i === idx ? 'on' : ''}"></i>`).join('');
      progEl.textContent = `${idx + 1} / ${beats.length}`;
      Sound.play('page');
    }
    function next() {
      if (closed) return;
      idx++;
      if (idx >= beats.length) { finish(); return; }
      render();
    }
    function finish() {
      if (closed) return;
      closed = true;
      cleanup();
      closeOverlay(false);
      onDone();
    }
    $('#story-box', overlay).addEventListener('click', next);
    $('#story-skip', overlay).addEventListener('click', e => { e.stopPropagation(); finish(); });
    window.addEventListener('keydown', onKey);
    render();
  }

  /* ---------------- 聚义酒肆 ---------------- */
  const RECRUIT_RATES = [['blue', 0.50], ['purple', 0.35], ['red', 0.13], ['diamond', 0.02]];
  const RECRUIT_COST = { single: RECRUIT_SINGLE_COST, ten: RECRUIT_TEN_COST };
  const DUP_REFUND = RECRUIT_DUP_REFUND;
  function rollHero(minTier = 0) {
    let r = Math.random(), q = 'blue';
    for (const [k, w] of RECRUIT_RATES) { if (r < w) { q = k; break; } r -= w; }
    if (QUALITY[q].tier < minTier) q = minTier === 3 ? (Math.random() < 0.87 ? 'red' : 'diamond') : 'red';
    const pool = DB.heroes.filter(h => h.quality === q);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function renderRecruit() {
    const root = $('#screen-recruit');
    const d = Save.data;
    root.innerHTML = `
      ${topbarHTML({ back: 'hub' })}
      <div class="page-head"><div class="page-title">聚义酒肆 · 招贤</div><div class="page-sub">单机招募，无真实付费；重复好汉化为铜钱</div></div>
      <div class="recruit-body">
        <div class="recruit-speech">
          <div class="keeper"></div>
          <div class="bubble"><b>掌柜：</b>“客官请坐！今日酒旗迎风，手气想来不差。铜钱招贤，童叟无欺。”</div>
        </div>
        <div class="recruit-cards">
          <div class="rcard">
            <span class="rc-tag">招贤</span>
            <h3>单抽 · 招贤令</h3>
            <div class="rc-desc">随机结识一位梁山好汉。已拥有的好汉会化为 ${DUP_REFUND} 铜钱。</div>
            <div class="rc-rates">
              <span class="quality-blue">蓝 50%</span><span class="quality-purple">紫 35%</span><span class="quality-red">红 13%</span><span class="quality-diamond">暗金 2%</span>
            </div>
            <button class="btn" data-recruit="single">招贤 ×1 <span class="rc-cost">${ico('coin')} ${RECRUIT_COST.single}</span></button>
          </div>
          <div class="rcard">
            <span class="rc-tag">十连必出红</span>
            <h3>十连 · 聚义宴</h3>
            <div class="rc-desc">一次结识十位好汉，其中至少一位为红将或暗金将。</div>
            <div class="rc-rates"><span class="quality-red">保底 1 红 / 暗金</span><span class="quality-blue">其余按常规概率</span></div>
            <button class="btn gold" data-recruit="ten">十连招贤 <span class="rc-cost">${ico('coin')} ${RECRUIT_COST.ten}</span></button>
          </div>
          <div class="rcard">
            <span class="rc-tag">定向</span>
            <h3>指名 · 求贤帖</h3>
            <div class="rc-desc">去「一百单八将」任选一位未招募的好汉直接请上山，按品质定价：${TARGET_COST_TEXT} 铜钱。</div>
            <div class="rc-rates"><span class="quality-diamond">已得 ${Object.keys(d.roster).length} / 108</span></div>
            <button class="btn dark" id="btn-to-roster">去名册选将</button>
          </div>
        </div>
      </div>`;
    bindTopbar(root);
    $$('[data-recruit]', root).forEach(b => b.addEventListener('click', () => doRecruit(b.dataset.recruit)));
    $('#btn-to-roster', root).addEventListener('click', () => { state.roster.filter = 'missing'; state.roster.role = 'all'; go('roster'); });
  }
  function doRecruit(kind) {
    const d = Save.data;
    const n = kind === 'ten' ? 10 : 1;
    const cost = kind === 'ten' ? RECRUIT_COST.ten : RECRUIT_COST.single;
    if (d.coins < cost) { toast(`铜钱不足（需要 ${cost}）`); Sound.play('error'); return; }
    Save.spend('coins', cost);
    const results = [];
    let hasHigh = false;
    for (let i = 0; i < n; i++) {
      const h = rollHero(0);
      if (QUALITY[h.quality].tier >= 3) hasHigh = true;
      results.push(h);
    }
    if (kind === 'ten' && !hasHigh) results[n - 1] = rollHero(3);
    let refund = 0;
    const cards = results.map(h => {
      const owned = !!d.roster[h.id];
      let joined = false;
      if (owned) { refund += DUP_REFUND; }
      else { d.roster[h.id] = { level: 1 }; if (d.team.length < TEAM_MAX) { d.team.push(h.id); joined = true; } }
      return { hero: h, isNew: !owned, joined };
    });
    if (refund > 0) d.coins += refund;
    Save.save();
    Sound.play('buy');
    refreshResourceChips();
    showReveal(cards, refund);
  }
  function showReveal(cards, refund) {
    const overlay = $('#overlay');
    const newCards = cards.filter(c => c.isNew);
    const newCount = newCards.length;
    const allJoined = newCards.length > 0 && newCards.every(c => c.joined);
    const recruitTail = newCount ? (allJoined ? ' · 新好汉已加入上阵队列' : ' · 新好汉已收入名册，可前往编队调整') : '';
    const best = cards.reduce((a, b) => QUALITY[b.hero.quality].tier > QUALITY[a.hero.quality].tier ? b : a, cards[0]);
    openOverlay(`<div class="ov-backdrop"></div>
      <div class="modal" style="width:min(720px, calc(100vw - 24px))">
        <h3>聚义招贤 · ${newCount} 位新好汉入伙</h3>
        <div class="reveal-grid">
          ${cards.map((c, i) => `<div class="reveal-card ${QUALITY[c.hero.quality].cls} ${c.hero.quality === 'diamond' || c.hero.quality === 'red' ? 'diamond' : ''}" style="animation-delay:${i * 70}ms">
            ${c.isNew ? '<span class="rv-new">新</span>' : '<span class="rv-dup">重复</span>'}
            <div class="rv-art"><img src="${heroDetailArt(c.hero)}" alt="${escHTML(c.hero.name)}"${heroImgAttr(c.hero)}></div>
            <div class="rv-name">${escHTML(c.hero.name)}</div>
            <div class="rv-epi">${escHTML(c.hero.epithet)} · ${c.hero.role}</div>
          </div>`).join('')}
        </div>
        <p style="text-align:center;font-size:13px;color:var(--text-dim);margin:8px 0 0">${refund > 0 ? `重复好汉已化为 ${refund} 铜钱返还 · ` : ''}高稀有度：${escHTML(best.hero.epithet)} · ${escHTML(best.hero.name)}（${QUALITY[best.hero.quality].name}）${recruitTail}</p>
        <div class="m-actions" style="justify-content:center">
          <button class="btn dark small" id="rv-again">再来一次</button>
          <button class="btn gold" id="rv-ok">收下</button>
        </div>
      </div>`, { dismissible: true, onDismiss: () => { if (state.screen === 'recruit') renderRecruit(); } });
    const ok = () => { closeOverlay(false); if (state.screen === 'recruit') renderRecruit(); };
    $('#rv-ok', overlay).addEventListener('click', ok);
    $('#rv-again', overlay).addEventListener('click', () => { closeOverlay(false); doRecruit(cards.length === 10 ? 'ten' : 'single'); });
  }

  /* ---------------- 一百单八将 ---------------- */
  function renderRoster() {
    const root = $('#screen-roster');
    const d = Save.data;
    if (!state.roster.sel || !DB.byId[state.roster.sel]) state.roster.sel = d.team[0] || null;
    state.roster.sheet = false;
    root.innerHTML = `
      ${topbarHTML({ back: 'hub' })}
      <div class="roster-body" id="roster-body">
        <div class="roster-main">
          <div class="team-slots" id="team-slots"></div>
          <div class="filters" id="roster-filters"></div>
          <div class="roster-grid" id="roster-grid"></div>
        </div>
        <aside class="roster-detail" id="roster-detail"></aside>
        <div class="rd-quickbar" id="rd-quickbar"></div>
      </div>`;
    bindTopbar(root);
    renderTeamSlots();
    renderRosterFilters();
    renderRosterGrid();
    renderRosterDetail();
  }
  function renderTeamSlots() {
    const d = Save.data;
    const box = $('#team-slots'); if (!box) return;
    box.innerHTML = `<span class="ts-lbl">上阵 ${d.team.length}/${TEAM_MAX}</span>` + d.team.map(id => {
      const h = DB.byId[id];
      return `<span class="ts-slot quality-${h.quality}">
        <span class="ts-ava"><img src="${heroArt(h)}" alt="${escHTML(h.name)}"${heroImgAttr(h)}></span>${escHTML(h.name)}
        <button data-remove="${h.id}" title="下阵" aria-label="下阵 ${escHTML(h.name)}" ${d.team.length <= 1 ? 'disabled' : ''}>✕</button>
      </span>`;
    }).join('') + Array.from({ length: TEAM_MAX - d.team.length }).map(() => `<span class="ts-slot empty">空位</span>`).join('');
    $$('[data-remove]', box).forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const r = Save.toggleTeam(b.dataset.remove);
      if (!r.ok) { toast(r.msg); Sound.play('error'); return; }
      Sound.play('click'); state.roster.sel = b.dataset.remove;
      renderTeamSlots(); renderRosterGrid(); renderRosterDetail(); renderRosterFilters();
    }));
  }
  function renderRosterFilters() {
    const d = Save.data;
    const box = $('#roster-filters'); if (!box) return;
    const f = state.roster;
    box.innerHTML = `
      <div class="fgroup">
        ${[['owned', '已得'], ['missing', '未得'], ['all', '全部']].map(([k, n]) => `<button class="fbtn ${f.filter === k ? 'on' : ''}" data-filter="${k}">${n}</button>`).join('')}
      </div>
      <div class="fgroup">
        ${[['all', '全职业'], ['战士', '战士'], ['射手', '射手'], ['谋士', '谋士']].map(([k, n]) => `<button class="fbtn ${f.role === k ? 'on' : ''}" data-role="${k}">${n}</button>`).join('')}
      </div>
      <span class="fcount">已得 ${Object.keys(d.roster).length}/108 · 上阵战力 ${fmtNum(DB.teamPower(d.team))}</span>`;
    $$('[data-filter]', box).forEach(b => b.addEventListener('click', () => { state.roster.filter = b.dataset.filter; Sound.play('click'); renderRosterFilters(); renderRosterGrid(); }));
    $$('[data-role]', box).forEach(b => b.addEventListener('click', () => { state.roster.role = b.dataset.role; Sound.play('click'); renderRosterFilters(); renderRosterGrid(); }));
  }
  function renderRosterGrid() {
    const box = $('#roster-grid'); if (!box) return;
    const f = state.roster, d = Save.data;
    const list = DB.heroes.filter(h => {
      if (f.filter === 'owned' && !d.roster[h.id]) return false;
      if (f.filter === 'missing' && d.roster[h.id]) return false;
      if (f.role !== 'all' && h.role !== f.role) return false;
      return true;
    });
    box.innerHTML = list.map(h => {
      const owned = !!d.roster[h.id];
      const lv = owned ? d.roster[h.id].level : 1;
      const inTeam = d.team.includes(h.id);
      return `<button class="hero-card ${QUALITY[h.quality].cls} ${owned ? '' : 'locked'} ${state.roster.sel === h.id ? 'selected' : ''}" data-hero="${h.id}">
        <span class="hc-rank">${h.rank}</span>
        ${owned ? `<span class="hc-lv">Lv.${lv}</span>` : ''}
        <span class="hc-role">${ROLES[h.role].icon}</span>
        ${inTeam ? '<span class="hc-team">上阵</span>' : ''}
        <span class="hc-art"><img src="${heroArt(h)}" alt="${escHTML(h.name)}" loading="lazy"${heroImgAttr(h)}></span>
        <span class="hc-name">${escHTML(h.name)}</span>
        <span class="hc-epi">${escHTML(h.epithet)}</span>
        ${owned ? '' : '<span class="hc-lock">未招募</span>'}
      </button>`;
    }).join('') || `<div class="rd-empty" style="grid-column:1/-1">没有符合条件的好汉</div>`;
    $$('.hero-card', box).forEach(b => b.addEventListener('click', () => {
      state.roster.sel = b.dataset.hero; Sound.play('select');
      $$('.hero-card', box).forEach(x => x.classList.toggle('selected', x.dataset.hero === state.roster.sel));
      renderRosterDetail();
    }));
  }
  function renderRosterDetail() {
    const box = $('#roster-detail'); if (!box) return;
    const d = Save.data;
    const h = state.roster.sel ? DB.byId[state.roster.sel] : null;
    if (!h) { box.innerHTML = `<div class="rd-empty">点选一位好汉<br>查看属性、技能与养成</div>`; return; }
    const owned = !!d.roster[h.id];
    const lv = owned ? d.roster[h.id].level : 1;
    const st = DB.stats(h, lv);
    const nextCost = DB.levelCost(h, lv);
    const inTeam = d.team.includes(h.id);
    const q = QUALITY[h.quality];
    const canLevel = owned && lv < MAX_LEVEL && d.coins >= nextCost;
    const targetCost = RECRUIT_TARGET_COST[h.quality] || 350;
    const canRecruit = !owned && d.coins >= targetCost;
    const skill2Unlocked = lv >= LEVEL_UNLOCK_SKILL2;
    const teamRanks = d.team.map(id => DB.byId[id].rank);
    box.innerHTML = `
      <div class="rd-head">
        <div class="rd-art ${q.cls}"><img src="${heroDetailArt(h)}" alt="${escHTML(h.name)}"${heroImgAttr(h)}>${h.q ? '<span class="rd-special">专属立绘</span>' : ''}</div>
        <div class="rd-meta">
          <div class="rd-name">${escHTML(h.name)}</div>
          <div class="rd-epi"><b>${escHTML(h.epithet)}</b> · ${escHTML(h.star)}</div>
          <div class="rd-tags">
            <span class="rd-tag ${q.cls}"><span class="q-dot"></span> ${q.name}将</span>
            <span class="rd-tag">${ROLES[h.role].icon} ${h.role}</span>
            <span class="rd-tag">第 ${h.rank} 位</span>
          </div>
        </div>
      </div>
      <div class="rd-bio">${escHTML(h.bio)}${h.story ? ' ' + escHTML(h.story.text.slice(0, 70)) + '…' : ''}</div>
      <div class="rd-stats">
        <div class="rd-stat"><b>${st.hp}</b><span>生命</span></div>
        <div class="rd-stat"><b>${st.atk}</b><span>攻击</span></div>
        <div class="rd-stat"><b>${st.move}</b><span>移动</span></div>
        <div class="rd-stat"><b>${st.range}</b><span>射程</span></div>
      </div>
      <div class="rd-block">
        <h4>职业克制 <small>${ROLES[h.role].desc} · 克制 ×${COUNTER_HI} / 被克 ×${COUNTER_LO}</small></h4>
      </div>
      <div class="rd-block">
        <h4>被动 · ${escHTML(h.passive.name)} <small>${escHTML(h.passive.trigger)}</small></h4>
        <p>${escHTML(h.passive.desc)}</p>
      </div>
      ${h.skills.map((s, i) => {
        const locked = i === 1 && !skill2Unlocked;
        return `<div class="rd-block ${locked ? 'locked' : ''}">
          <h4>${i === 0 ? '名将技' : '觉醒技'} · ${escHTML(s.name)} <small>主动 · 射程 ${s.range} · 每场 1 次${locked ? ' · Lv.' + LEVEL_UNLOCK_SKILL2 + ' 解锁' : ''}</small></h4>
          <p>${locked ? `升级到 Lv.${LEVEL_UNLOCK_SKILL2} 后可携带第二个主动技上阵。` : escHTML(s.description)}</p>
        </div>`;
      }).join('')}
      <div class="rd-block">
        <h4>羁绊合击 <small>上阵队列满足名单即开场触发</small></h4>
        ${DB.bonds.map(b => {
          const active = b.members.every(r => teamRanks.includes(r));
          const have = b.members.filter(r => teamRanks.includes(r)).length;
          const names = b.members.map(r => DB.byRank[r] ? DB.byRank[r].name : '').join('、');
          return `<p class="rd-bond ${active ? 'on' : ''}">${active ? '✦ ' : ''}<b>${b.name}</b>（${names}）${escHTML(b.description)} <em>${active ? '已激活' : `${have}/${b.members.length}`}</em></p>`;
        }).join('')}
      </div>
      ${owned ? `
        <div class="rd-block">
          <div class="rd-lv" style="margin-bottom:8px">
            <span class="lv-badge">等级 Lv.${lv} / ${MAX_LEVEL}</span>
            <span class="lv-bar"><i style="width:${lv / MAX_LEVEL * 100}%"></i></span>
          </div>
          <div class="rd-actions">
            <button class="btn gold small" data-level ${canLevel ? '' : 'disabled'}>${lv >= MAX_LEVEL ? '已满级' : `升级 · ${ico('coin')} ${nextCost}`}</button>
            <button class="btn dark small" data-team>${inTeam ? '下阵' : '上阵'}</button>
          </div>
          ${lv >= MAX_LEVEL ? '' : `<p style="font-size:11.5px;color:var(--text-dim);margin-top:8px">升级后：生命 ${DB.stats(h, lv + 1).hp} · 攻击 ${DB.stats(h, lv + 1).atk}${lv + 1 === LEVEL_UNLOCK_SKILL2 ? ' · 解锁觉醒技' : ''} · 品质越高升级费用越高</p>`}
        </div>
      ` : `
        <div class="rd-block">
          <div class="rd-actions">
            <button class="btn gold" data-recruit-target ${canRecruit ? '' : 'disabled'}>招募 · ${ico('coin')} ${targetCost}</button>
          </div>
          ${canRecruit ? '' : `<p style="font-size:11.5px;color:var(--text-dim);margin-top:8px">铜钱不足（${q.name}将需 ${targetCost}）。可在聚义酒肆招贤或征战获取。</p>`}
        </div>`}
    `;
    // 竖屏底部常驻操作条：头像 + 等级 + 升级 / 上阵下阵 / 详情抽屉
    const qb = $('#rd-quickbar');
    if (qb) {
      const sheetOpen = !!state.roster.sheet;
      qb.innerHTML = `<span class="qb-ava ${q.cls}"><img src="${heroDetailArt(h)}" alt=""${heroImgAttr(h)}></span>
        <span class="qb-info"><span class="qb-name">${escHTML(h.name)}</span><br><span class="qb-sub">${owned ? `Lv.${lv} · ${q.name}将 · ${st.hp}血 / ${st.atk}攻` : `${q.name}将 · 未招募`}</span></span>
        ${owned
          ? `<button class="btn gold small" data-level ${canLevel ? '' : 'disabled'}>${lv >= MAX_LEVEL ? '已满级' : `升级 · ${ico('coin')} ${nextCost}`}</button>
             <button class="btn dark small" data-team>${inTeam ? '下阵' : '上阵'}</button>`
          : `<button class="btn gold small" data-recruit-target ${canRecruit ? '' : 'disabled'}>招募 · ${ico('coin')} ${targetCost}</button>`}
        <button class="btn dark small" data-sheet>${sheetOpen ? '收起' : '详情'}</button>`;
    }
    const bindAll = (sel, fn) => { for (const root of [box, qb]) { const b = root && $(sel, root); if (b) b.addEventListener('click', fn); } };
    const doLevel = () => {
      if (lv >= MAX_LEVEL) return;
      if (!Save.spend('coins', nextCost)) { toast('铜钱不足'); Sound.play('error'); return; }
      d.roster[h.id].level++; Save.save();
      Sound.play('levelup');
      toast(`${h.epithet} · ${h.name} 升到 Lv.${d.roster[h.id].level}${d.roster[h.id].level === LEVEL_UNLOCK_SKILL2 ? '，解锁觉醒技！' : ''}`);
      refreshResourceChips(); renderRosterGrid(); renderRosterDetail(); renderRosterFilters();
    };
    const doTeam = () => {
      const r = Save.toggleTeam(h.id);
      if (!r.ok) { toast(r.msg); Sound.play('error'); return; }
      Sound.play('select');
      renderTeamSlots(); renderRosterGrid(); renderRosterDetail(); renderRosterFilters();
    };
    const doRecruitTarget = () => {
      if (!Save.spend('coins', targetCost)) { toast('铜钱不足'); Sound.play('error'); return; }
      Save.grantHero(h.id); Save.save();
      Sound.play('buy'); toast(`${h.epithet} · ${h.name} 入伙！`);
      refreshResourceChips(); renderTeamSlots(); renderRosterGrid(); renderRosterDetail(); renderRosterFilters();
    };
    const doSheet = () => {
      state.roster.sheet = !state.roster.sheet;
      const body = $('#roster-body');
      if (body) body.classList.toggle('sheet-open', state.roster.sheet);
      if (qb) { const b = $('[data-sheet]', qb); if (b) b.textContent = state.roster.sheet ? '收起' : '详情'; }
      Sound.play('click');
    };
    bindAll('[data-level]', doLevel);
    bindAll('[data-team]', doTeam);
    bindAll('[data-recruit-target]', doRecruitTarget);
    for (const root of [box, qb]) { const b = root && $('[data-sheet]', root); if (b) b.addEventListener('click', doSheet); }
  }

  /* ---------------- 弹窗 ---------------- */
  function confirmModal(title, text, okLabel = '确定', cancelLabel = '取消') {
    return new Promise(resolve => {
      const ov = $('#overlay');
      let done = false;
      const finish = v => { if (done) return; done = true; resolve(v); };
      openOverlay(`<div class="ov-backdrop"></div>
        <div class="modal">
          <h3>${title}</h3>
          <p>${text}</p>
          <div class="m-actions">
            <button class="btn dark small" data-c="0">${cancelLabel}</button>
            <button class="btn gold" data-c="1">${okLabel}</button>
          </div>
        </div>`, { dismissible: true, onDismiss: () => finish(false) });
      $$('[data-c]', ov).forEach(b => b.addEventListener('click', () => {
        const v = b.dataset.c === '1'; Sound.play('click'); closeOverlay(false); finish(v);
      }));
    });
  }
  function showHelp() {
    const ov = $('#overlay');
    const items = [
      ['标', '<b>目标</b>：击破全部敌军即获胜；我方全灭或超过 30 回合则失败。'],
      ['阵', '<b>布阵</b>：开战前把好汉放到左侧三列蓝格。点好汉、再点蓝格放置；点已站人的格子可互换位置；点敌军可查看其射程与首领机制。'],
      ['行', '<b>行动</b>：每回合每位好汉可沿蓝格移动一次（点击蓝格即走，走错可点原位或「撤回走位」），再普攻或施放一次技能。'],
      ['技', '<b>名将技</b>：每场战斗限用一次。先点技能按钮，金色格为可选目标；悬停可预览全部命中格，再点目标格释放。'],
      ['克', '<b>职业克制</b>：战士克射手、射手克谋士、谋士克战士（×1.35）；被克 ×0.78。暴击 20% 概率 ×1.5。'],
      ['状', '<b>状态</b>：眩晕跳过下次行动；虚弱伤害 -22%；灼烧每回合损失 8% 生命；护盾先挡伤害。'],
      ['绊', '<b>羁绊合击</b>：特定好汉同队开场自动触发合击，名单与倍率在名册的「羁绊合击」栏可查。'],
      ['强', '<b>成长</b>：铜钱用于升级（Lv.3 解锁第二技能）与招募；蓝紫将升级更便宜，适合过渡。'],
      ['存', '<b>存档</b>：进度保存在本机浏览器 localStorage，可在下方重置。'],
    ];
    openOverlay(`<div class="ov-backdrop"></div>
      <div class="modal">
        <h3>玩法说明</h3>
        <div class="help-grid">${items.map(([ic, t]) => `<div class="help-item"><span class="hi-ic">${ic}</span><span>${t}</span></div>`).join('')}</div>
        <div class="m-actions" style="justify-content:space-between">
          <button class="btn dark small" id="help-reset">重置本地存档</button>
          <button class="btn gold" id="help-ok">知道了</button>
        </div>
      </div>`, { dismissible: true });
    $('#help-ok', ov).addEventListener('click', () => { Sound.play('click'); closeOverlay(false); });
    $('#help-reset', ov).addEventListener('click', async () => {
      const ok = await confirmModal('重置存档', '将清空本机全部进度（铜钱、好汉、等级、通关记录），确定吗？', '清空并回到标题', '取消');
      if (ok) { Save.reset(); go('title'); }
    });
    $('.ov-backdrop', ov).addEventListener('click', () => closeOverlay(true));
  }

  /* ---------------- 键盘 ---------------- */
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const ov = $('#overlay');
    if (!ov.classList.contains('show')) return;
    if (overlayCtx && overlayCtx.dismissible === false) return; // 结算弹窗不可用 Esc 关闭
    closeOverlay(true);
  });
  // 跨午夜停留页面时自动刷新每日军令
  setInterval(() => {
    if (!Save.data || state.screen === 'battle') return;
    if (Save.dailyReset()) { refreshResourceChips(); toast(`新的一天，军令恢复至 ${TOKEN_MAX}`); }
  }, 30000);

  return { go, toast, showHelp, closeOverlay, confirmModal, get screen() { return state.screen; } };
})();
