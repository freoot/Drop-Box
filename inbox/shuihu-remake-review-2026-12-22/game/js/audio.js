/* 音效（WebAudio 合成）与背景音乐（循环音频） */
const Sound = (() => {
  let ctx = null, sfxBus = null, unlockBound = false;
  let sfxOn = true;
  let musicOn = true;
  const audio = new Audio();
  audio.loop = true; audio.preload = 'auto'; audio.volume = 0;
  let curTrack = null, fadeTimer = 0, targetVol = 0.42;
  let inTimer = 0;
  const TRACKS = {
    hub: 'assets/audio/daily-guzheng.m4a',
    recruit: 'assets/audio/daily-pipa.m4a',
    battle: 'assets/audio/battle-spirited.m4a',
    boss: 'assets/audio/battle-boss.m4a',
  };

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.5; sfxBus.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function bindUnlock() {
    if (unlockBound) return; unlockBound = true;
    const h = () => { ensure(); if (musicOn && curTrack && audio.paused) audio.play().catch(() => {}); };
    window.addEventListener('pointerdown', h, { passive: true });
    window.addEventListener('keydown', h);
  }
  function tone(freq, dur, o = {}) {
    const c = ensure(); if (!c) return;
    const t0 = c.currentTime + (o.delay || 0);
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain || 0.18), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(sfxBus);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }
  function noise(dur, o = {}) {
    const c = ensure(); if (!c) return;
    const t0 = c.currentTime + (o.delay || 0);
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.frequency.value = o.freq || 1200; f.Q.value = o.q || 0.9;
    const g = c.createGain(); g.gain.setValueAtTime(o.gain || 0.22, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start(t0);
  }
  const SFX = {
    click() { tone(660, 0.06, { type: 'triangle', gain: 0.1 }); tone(990, 0.05, { type: 'sine', gain: 0.05, delay: 0.01 }); },
    hover() { tone(880, 0.03, { type: 'sine', gain: 0.035 }); },
    select() { tone(520, 0.07, { type: 'triangle', gain: 0.13 }); tone(780, 0.08, { type: 'triangle', gain: 0.1, delay: 0.045 }); },
    confirm() { tone(523, 0.08, { type: 'triangle', gain: 0.14 }); tone(784, 0.08, { type: 'triangle', gain: 0.13, delay: 0.07 }); tone(1046, 0.14, { type: 'triangle', gain: 0.12, delay: 0.14 }); },
    cancel() { tone(420, 0.08, { type: 'triangle', gain: 0.11, to: 300 }); },
    error() { tone(200, 0.14, { type: 'square', gain: 0.07, to: 150 }); },
    step() { noise(0.07, { freq: 500, q: 0.6, gain: 0.1 }); tone(140, 0.06, { type: 'sine', gain: 0.09 }); },
    slash() { noise(0.14, { freq: 2600, q: 1.4, gain: 0.28 }); tone(900, 0.1, { type: 'sawtooth', gain: 0.06, to: 260 }); },
    hit() { noise(0.16, { freq: 420, q: 0.7, gain: 0.34 }); tone(110, 0.16, { type: 'sine', gain: 0.3, to: 55 }); },
    crit() { noise(0.2, { freq: 700, q: 0.8, gain: 0.4 }); tone(160, 0.22, { type: 'triangle', gain: 0.34, to: 48 }); tone(1320, 0.14, { type: 'square', gain: 0.06, delay: 0.02 }); },
    arrow() { noise(0.12, { freq: 3200, q: 2.2, gain: 0.2 }); tone(1500, 0.14, { type: 'sine', gain: 0.07, to: 500 }); },
    magic() { tone(720, 0.24, { type: 'sine', gain: 0.12, to: 1500 }); tone(1080, 0.28, { type: 'triangle', gain: 0.07, to: 700, delay: 0.04 }); noise(0.2, { freq: 2400, q: 1.1, gain: 0.1, delay: 0.03 }); },
    thunder() { noise(0.34, { freq: 900, q: 0.4, gain: 0.42, type: 'lowpass' }); tone(70, 0.36, { type: 'sawtooth', gain: 0.24, to: 40 }); tone(1600, 0.1, { type: 'square', gain: 0.08, to: 200 }); },
    fire() { noise(0.42, { freq: 420, q: 0.5, gain: 0.32, type: 'lowpass' }); noise(0.25, { freq: 1600, q: 0.8, gain: 0.12, delay: 0.04 }); },
    heal() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.26, { type: 'sine', gain: 0.11, delay: i * 0.06 })); },
    shield() { tone(392, 0.24, { type: 'sine', gain: 0.13 }); tone(587, 0.3, { type: 'sine', gain: 0.11, delay: 0.04 }); tone(1568, 0.2, { type: 'sine', gain: 0.04, delay: 0.02 }); },
    stun() { tone(1100, 0.12, { type: 'square', gain: 0.07, to: 300 }); noise(0.16, { freq: 2000, q: 1.8, gain: 0.16 }); },
    weaken() { tone(340, 0.24, { type: 'sawtooth', gain: 0.09, to: 150 }); },
    move() { noise(0.12, { freq: 900, q: 0.7, gain: 0.08 }); },
    coin() { tone(1318, 0.09, { type: 'triangle', gain: 0.12 }); tone(1760, 0.12, { type: 'triangle', gain: 0.1, delay: 0.06 }); },
    buy() { tone(660, 0.08, { type: 'triangle', gain: 0.12 }); tone(990, 0.12, { type: 'triangle', gain: 0.11, delay: 0.07 }); tone(1320, 0.16, { type: 'sine', gain: 0.09, delay: 0.14 }); },
    levelup() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.11, delay: i * 0.055 })); },
    victory() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.32, { type: 'triangle', gain: 0.15, delay: i * 0.1 })); noise(0.3, { freq: 3000, q: 0.8, gain: 0.06, delay: 0.1 }); },
    defeat() { [440, 392, 330, 262].forEach((f, i) => tone(f, 0.36, { type: 'triangle', gain: 0.13, delay: i * 0.16 })); },
    page() { noise(0.09, { freq: 1800, q: 0.6, gain: 0.08 }); },
    horn() { tone(196, 0.5, { type: 'sawtooth', gain: 0.1, to: 220 }); tone(294, 0.55, { type: 'sawtooth', gain: 0.07, delay: 0.05 }); },
    march() { tone(98, 0.22, { type: 'triangle', gain: 0.2 }); tone(147, 0.24, { type: 'triangle', gain: 0.13, delay: 0.08 }); },
  };
  function play(name) {
    if (!sfxOn) return;
    try { if (SFX[name]) SFX[name](); } catch (e) { /* 音频失败不影响游戏 */ }
  }
  function setTrack(track, vol) {
    bindUnlock();
    if (track === curTrack) return;
    curTrack = track;
    clearInterval(fadeTimer); clearInterval(inTimer);
    targetVol = vol || 0.42;
    if (!track) { fadeOut(); return; }
    const url = TRACKS[track];
    if (!url) return;
    if (!musicOn) { audio.pause(); audio.src = url; audio.volume = 0; return; }
    const swap = () => {
      audio.src = url; audio.volume = 0;
      const p = audio.play();
      if (p && p.catch) p.catch(() => {});
      fadeIn();
    };
    if (!audio.src || audio.paused) { swap(); return; }
    // 短淡出后切换
    let v = audio.volume;
    fadeTimer = setInterval(() => {
      v = Math.max(0, v - 0.08);
      audio.volume = v;
      if (v <= 0) { clearInterval(fadeTimer); fadeTimer = 0; swap(); }
    }, 30);
  }
  function fadeIn() {
    clearInterval(inTimer);
    if (!musicOn) { audio.volume = 0; return; }
    inTimer = setInterval(() => {
      const target = musicOn ? targetVol : 0;
      audio.volume = Math.min(target, audio.volume + 0.03);
      if (audio.volume >= target) { clearInterval(inTimer); inTimer = 0; }
    }, 60);
  }
  function fadeOut() {
    clearInterval(inTimer); inTimer = 0;
    if (audio.volume <= 0) { audio.pause(); return; }
    inTimer = setInterval(() => {
      audio.volume = Math.max(0, audio.volume - 0.06);
      if (audio.volume <= 0) { clearInterval(inTimer); inTimer = 0; audio.pause(); }
    }, 40);
  }
  function setMusicOn(on) {
    musicOn = on;
    if (on) {
      if (curTrack && audio.src) { const p = audio.play(); if (p && p.catch) p.catch(() => {}); fadeIn(); }
    } else { fadeOut(); }
  }
  function setSfxOn(on) { sfxOn = on; }
  return { play, setTrack, setMusicOn, setSfxOn, ensure, get musicOn() { return musicOn; }, get sfxOn() { return sfxOn; } };
})();
