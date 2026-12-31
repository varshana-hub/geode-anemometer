(() => {
  'use strict';

  const LOGICAL_W = 960;
  const LOGICAL_H = 540;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const canvasFrame = document.getElementById('canvas-frame');
  const stageWrap = document.getElementById('stage-wrap');

  const scoreVal = document.getElementById('score-val');
  const harmonyVal = document.getElementById('harmony-val');
  const timeVal = document.getElementById('time-val');
  const balanceVal = document.getElementById('balance-val');
  const integrityVal = document.getElementById('integrity-val');
  const pointerReadout = document.getElementById('pointer-readout');

  const titleOverlay = document.getElementById('title-overlay');
  const gameoverOverlay = document.getElementById('gameover-overlay');
  const bestBanner = document.getElementById('best-banner');
  const finalScoreEl = document.getElementById('final-score');
  const finalBestEl = document.getElementById('final-best');
  const finalTimeEl = document.getElementById('final-time');
  const outcomeEyebrowEl = document.getElementById('outcome-eyebrow');
  const outcomeTitleEl = document.getElementById('outcome-title');
  const outcomeReasonEl = document.getElementById('outcome-reason');

  const startBtn = document.getElementById('start-btn');
  const nextLevelBtn = document.getElementById('next-level-btn');
  const retryBtn = document.getElementById('retry-btn');
  const playAgainBtn = document.getElementById('play-again-btn');
  const muteBtn = document.getElementById('mute-btn');
  const restartHudBtn = document.getElementById('restart-hud-btn');

  // Lightweight original Web Audio synthesizer (unlocked on first user gesture)
  let audioCtx = null;
  let audioMuted = false;

  function ensureAudio() {
    if (audioMuted) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playCue(type, delta = 0) {
    if (audioMuted) return;
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;

    if (type === 'action') {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      const f0 = delta > 0 ? 440 : 520;
      const f1 = delta > 0 ? 350 : 680;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 0.085);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'warning') {
      [0, 0.11].forEach((offset) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now + offset);
        gain.gain.setValueAtTime(0.045, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.09);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.095);
      });
    } else if (type === 'complete') {
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'triangle';
        const t0 = now + i * 0.09;
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.085, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t0);
        osc.stop(t0 + 0.26);
      });
    }
  }

  function toggleMute() {
    audioMuted = !audioMuted;
    if (muteBtn) {
      muteBtn.textContent = audioMuted ? 'Muted' : 'Sound: On';
      muteBtn.setAttribute('aria-pressed', String(audioMuted));
    }
  }

  // Stored separately so Level 1 rules remain completely untouched
  const LEVEL2_CONSTRAINTS = {
    shardsActive: true,
    chuteLethal: true,
    maxResistanceSpread: 0.3
  };

  // Separate Level 1 (intro two-node) and Level 2 (high-pressure 4-tower finale) configs
  const LEVEL_CONFIGS = {
    1: {
      name: 'LEVEL 1 • INTRO',
      badge: 'INTRO • RESONANT SHARDS INACTIVE',
      shardsActive: false,
      chuteLethal: false,
      towers: [
        { x: 290, y: 268, label: 'I', rotorAngle: -1.15, gauge: 22, spinAngle: 0, resistance: 0.6 },
        { x: 670, y: 268, label: 'II', rotorAngle: 0.22, gauge: 76, spinAngle: 0.8, resistance: 0.6 }
      ]
    },
    2: {
      name: 'LEVEL 2 • FINALE',
      badge: 'LEVEL 2 • HIGH-PRESSURE FINALE • SHARDS ACTIVE',
      shardsActive: true,
      chuteLethal: true,
      maxResistanceSpread: 0.3,
      surgeRecoverySec: 4.8,
      surgeWarningSec: 2.2,
      surgeActiveSec: 3.0,
      surgeSpawnInterval: 1.05,
      chuteBaseDrain: 10.6,
      chuteRate: 0.78,
      windShiftSec: 4.5,
      towers: [
        { x: 165, y: 185, label: 'I', rotorAngle: -0.95, gauge: 30, spinAngle: 0.1, resistance: 0.6 },
        { x: 355, y: 305, label: 'II', rotorAngle: 0.35, gauge: 74, spinAngle: 0.7, resistance: 0.6 },
        { x: 605, y: 305, label: 'III', rotorAngle: -0.6, gauge: 42, spinAngle: 1.3, resistance: 0.6 },
        { x: 795, y: 185, label: 'IV', rotorAngle: 0.8, gauge: 68, spinAngle: 1.9, resistance: 0.6 }
      ]
    }
  };

  const BEST_KEY = 'geode_anemometer_best_v1';
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RESIST_STEP = 0.1;
  const RESIST_MIN = 0.2;
  const RESIST_MAX = 1.0;

  // Shared action mapped to both keyboard (W/S, ↑/↓) and pointer (+/- buttons)
  function adjustTowerResistance(towerId, delta) {
    const t = state.towers[towerId];
    if (!t) return;
    const next = Math.round(clamp(t.resistance + delta, RESIST_MIN, RESIST_MAX) * 100) / 100;
    if (next !== t.resistance) {
      t.resistance = next;
      t.resistPulse = 1.0;
      t.lastResistDelta = delta;
      state.selectedTower = t.id;
      playCue('action', delta);
      spawnBurst(t.x, t.y + t.radius + 44, delta > 0 ? '#ffbe5c' : '#57e6ff', prefersReducedMotion ? 0 : 6);
    } else {
      // Distinct invalid-action cue when already at min (20%) or max (100%) resistance
      t.invalidCue = 1.0;
      playCue('warning');
    }
  }

  function clearHeldInput() {
    state.keys.clear();
    state.draggingTower = -1;
    state.draggingValve = false;
  }

  function getResistanceButtons(t) {
    const by = t.y + t.radius + 44;
    return {
      minus: { x: t.x - 42, y: by, r: 10 },
      plus: { x: t.x + 42, y: by, r: 10 }
    };
  }

  const state = {
    mode: 'title', // 'title' | 'playing' | 'won' | 'gameover'
    level: 1,
    dpr: 1,
    time: 0,
    elapsed: 0,
    score: 0,
    best: Number(localStorage.getItem(BEST_KEY) || 0),
    integrity: 3,
    maxIntegrity: 3,
    windAngle: 0.25,
    windTargetAngle: 0.25,
    windSpeed: 1.0,
    windShiftTimer: 5.5,
    selectedTower: 0,
    valveSplit: 0.5, // 0 = Amber (left), 1 = Cyan (right)
    chuteA: 50,
    chuteB: 50,
    harmonyRatio: 0,
    spread: 54,
    fastestGauge: 76,
    slowestGauge: 22,
    allSpinning: true,
    level1Cleared: false,
    level1Credited: false,
    hudFrozen: false,
    frozenScore: 0,
    frozenTime: 0,
    frozenSplit: 0.5,
    shake: 0,
    flash: 0,
    shardSpawnTimer: 3.0,
    surgePhase: 'idle', // 'idle' | 'recovery' | 'warning' | 'active'
    surgeTimer: 4.5,
    surgeBurstTimer: 0.9,
    introHintDone: false,
    shardsActive: false,
    draggingTower: -1,
    draggingValve: false,
    keys: new Set(),
    towers: [],
    shards: [],
    particles: [],
    windLines: [],
    geodeWalls: [],
    motes: [],
    valvePos: { x: 480, y: 424, r: 26, shape: 'dial', state: 'idle', reset: { split: 0.5 } },
    chuteAPos: { x: 108, y: 470, w: 224, h: 22, shape: 'chute-bar', state: 'idle', reset: { value: 50 } },
    chuteBPos: { x: 628, y: 470, w: 224, h: 22, shape: 'chute-bar', state: 'idle', reset: { value: 50 } }
  };

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function angleDiff(a, b) {
    let d = (a - b + Math.PI) % (Math.PI * 2);
    if (d < 0) d += Math.PI * 2;
    return d - Math.PI;
  }

  // Fit 960x540 logical canvas strictly inside the reserved stage area
  function fitCanvasToWindow() {
    const pad = 20;
    const availW = Math.max(160, stageWrap.clientWidth - pad);
    const availH = Math.max(90, stageWrap.clientHeight - pad);
    const scale = Math.min(availW / LOGICAL_W, availH / LOGICAL_H);

    const cssW = Math.floor(LOGICAL_W * scale);
    const cssH = Math.floor(LOGICAL_H * scale);

    canvasFrame.style.width = `${cssW}px`;
    canvasFrame.style.height = `${cssH}px`;

    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(LOGICAL_W * state.dpr);
    canvas.height = Math.floor(LOGICAL_H * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  // Map any client pointer coordinate into the 960x540 logical space via bounding rect
  function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return { x: 0, y: 0 };
    }
    const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
    return {
      x: clamp(x, 0, LOGICAL_W),
      y: clamp(y, 0, LOGICAL_H)
    };
  }

  function buildGeodeBackdrop() {
    state.geodeWalls = [];
    const count = 28;
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const rx = LOGICAL_W * 0.5 + Math.cos(t) * LOGICAL_W * 0.52;
      const ry = LOGICAL_H * 0.5 + Math.sin(t) * LOGICAL_H * 0.52;
      const depth = 42 + ((i * 31) % 52);
      const spread = 0.16 + ((i * 19) % 8) * 0.01;
      const hue = i % 3 === 0 ? 270 : i % 3 === 1 ? 196 : 292;
      state.geodeWalls.push({
        ax: rx + Math.cos(t - spread) * 76,
        ay: ry + Math.sin(t - spread) * 76,
        bx: rx + Math.cos(t + spread) * 76,
        by: ry + Math.sin(t + spread) * 76,
        cx: rx - Math.cos(t) * depth,
        cy: ry - Math.sin(t) * depth,
        color: `hsla(${hue}, 38%, ${11 + (i % 3) * 3}%, 0.68)`,
        edge: `hsla(${hue}, 42%, 44%, 0.16)`
      });
    }

    state.motes = [];
    for (let i = 0; i < 38; i++) {
      state.motes.push({
        x: Math.random() * LOGICAL_W,
        y: Math.random() * LOGICAL_H,
        r: 1 + Math.random() * 1.9,
        speed: 14 + Math.random() * 26,
        alpha: 0.12 + Math.random() * 0.22,
        hue: Math.random() > 0.5 ? '#5b8ea8' : '#7b6fa8'
      });
    }

    state.windLines = [];
    for (let i = 0; i < 16; i++) {
      state.windLines.push({
        x: Math.random() * LOGICAL_W,
        y: Math.random() * LOGICAL_H,
        len: 44 + Math.random() * 68,
        speed: 95 + Math.random() * 115,
        alpha: 0.09 + Math.random() * 0.14
      });
    }
  }

  function layoutEntities() {
    const cfg = LEVEL_CONFIGS[state.level] || LEVEL_CONFIGS[1];
    state.towers = cfg.towers.map((c, idx) => ({
      id: idx,
      label: c.label,
      x: c.x,
      y: c.y,
      radius: state.level === 2 ? 32 : 38,
      shape: 'hex-rotor',
      state: idx === 0 ? 'selected' : 'idle', // 'idle' | 'selected' | 'completed'
      rotorAngle: c.rotorAngle,
      spinAngle: c.spinAngle,
      gauge: c.gauge,
      resistance: c.resistance,
      resistPulse: 0,
      lastResistDelta: 0,
      invalidCue: 0,
      stun: 0,
      hitFlash: 0,
      reset: {
        rotorAngle: c.rotorAngle,
        spinAngle: c.spinAngle,
        gauge: c.gauge,
        resistance: c.resistance,
        stun: 0,
        hitFlash: 0
      }
    }));

    state.valvePos = { x: 480, y: 424, r: 26, shape: 'dial', state: 'idle', reset: { split: 0.5 } };
    state.chuteAPos = { x: 108, y: 470, w: 224, h: 22, shape: 'chute-bar', state: 'idle', reset: { value: 50 } };
    state.chuteBPos = { x: 628, y: 470, w: 224, h: 22, shape: 'chute-bar', state: 'idle', reset: { value: 50 } };
  }

  function resetGame(level = state.level) {
    const cfg = LEVEL_CONFIGS[level] || LEVEL_CONFIGS[1];
    state.level = level;
    state.elapsed = 0;
    state.score = 0;
    state.integrity = state.maxIntegrity;
    state.windAngle = 0.22;
    state.windTargetAngle = 0.22;
    state.windSpeed = state.level === 2 ? 1.15 : 1.0;
    state.windShiftTimer = state.level === 2 ? 4.2 : 5.5;
    state.selectedTower = 0;
    state.harmonyRatio = 0;
    state.spread = 54;
    state.fastestGauge = 76;
    state.slowestGauge = 22;
    state.allSpinning = true;
    state.level1Cleared = false;
    state.level1Credited = false;
    state.hudFrozen = false;
    state.frozenScore = 0;
    state.frozenTime = 0;
    state.frozenSplit = 0.5;
    state.shake = 0;
    state.flash = 0;
    state.shardSpawnTimer = 2.4;
    state.surgePhase = state.level === 2 ? 'recovery' : 'idle';
    state.surgeTimer = cfg.surgeRecoverySec || 4.5;
    state.surgeBurstTimer = cfg.surgeSpawnInterval || 1.05;
    state.introHintDone = state.level === 2;
    state.shardsActive = cfg.shardsActive;
    state.shards = [];
    state.particles = [];
    clearHeldInput();

    layoutEntities();

    state.valveSplit = state.valvePos.reset.split;
    state.valvePos.state = 'idle';
    state.chuteA = state.chuteAPos.reset.value;
    state.chuteAPos.state = 'idle';
    state.chuteB = state.chuteBPos.reset.value;
    state.chuteBPos.state = 'idle';
  }

  function startGame(level = 1) {
    resetGame(level);
    state.mode = 'playing';
    titleOverlay.classList.add('hidden');
    gameoverOverlay.classList.add('hidden');
    if (nextLevelBtn) nextLevelBtn.classList.add('hidden');
    if (playAgainBtn) playAgainBtn.classList.add('hidden');
    syncHud();
  }

  function startNextLevel() {
    startGame(2);
  }

  function showOutcome(mode, eyebrow, title, reason) {
    state.mode = mode;
    clearHeldInput();
    if (state.score > state.best) {
      state.best = Math.floor(state.score);
      localStorage.setItem(BEST_KEY, String(state.best));
    }
    if (outcomeEyebrowEl) outcomeEyebrowEl.textContent = eyebrow;
    if (outcomeTitleEl) outcomeTitleEl.textContent = title;
    if (outcomeReasonEl) outcomeReasonEl.textContent = reason;
    finalScoreEl.textContent = String(Math.floor(state.score));
    finalBestEl.textContent = String(state.best);
    finalTimeEl.textContent = `${state.elapsed.toFixed(1)}s`;
    bestBanner.textContent = `Best Score: ${state.best}`;
    gameoverOverlay.classList.remove('hidden');
  }

  function endGame(reason = 'Hollow integrity depleted before the gauges were equalized.') {
    if (state.mode !== 'playing') return;
    state.hudFrozen = true;
    state.frozenScore = state.score;
    state.frozenTime = state.elapsed;
    state.frozenSplit = state.valveSplit;
    syncHud();
    if (nextLevelBtn) nextLevelBtn.classList.add('hidden');
    if (playAgainBtn) playAgainBtn.classList.remove('hidden');
    showOutcome('gameover', 'Hollow Fractured', 'Run Failed', reason);
  }

  function syncHud() {
    if (state.hudFrozen) {
      scoreVal.textContent = String(Math.floor(state.frozenScore));
      harmonyVal.textContent = '100% ✓';
      if (timeVal) timeVal.textContent = `${state.frozenTime.toFixed(1)}s`;
      const pctB = Math.round(state.frozenSplit * 100);
      balanceVal.textContent = `${100 - pctB} / ${pctB}`;
    } else {
      scoreVal.textContent = String(Math.floor(state.score));
      harmonyVal.textContent = `${Math.round(state.harmonyRatio * 100)}%`;
      if (timeVal) timeVal.textContent = `${state.elapsed.toFixed(1)}s`;
      const pctB = Math.round(state.valveSplit * 100);
      balanceVal.textContent = `${100 - pctB} / ${pctB}`;
    }
    integrityVal.textContent = '◆ '.repeat(Math.max(0, state.integrity)) + '◇ '.repeat(Math.max(0, state.maxIntegrity - state.integrity));
  }

  function spawnBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const sp = 45 + Math.random() * 140;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.42 + Math.random() * 0.34,
        maxLife: 0.76,
        r: 2 + Math.random() * 3.2,
        color
      });
    }
  }

  function spawnShard() {
    const target = state.towers[Math.floor(Math.random() * state.towers.length)];
    if (!target) return;

    const side = Math.floor(Math.random() * 3);
    let x = 0;
    let y = 0;
    if (side === 0) {
      x = -28;
      y = 70 + Math.random() * 260;
    } else if (side === 1) {
      x = 80 + Math.random() * (LOGICAL_W - 160);
      y = -28;
    } else {
      x = LOGICAL_W + 28;
      y = 70 + Math.random() * 260;
    }

    const angle = Math.atan2(target.y - y, target.x - x);
    const speed = 78 + Math.min(82, state.elapsed * 1.1);
    state.shards.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      r: 16,
      pulse: Math.random() * Math.PI * 2
    });
  }

  function damageHollow(x, y, reason = 'Resonant crystal shard shattered Hollow Integrity.') {
    if (state.mode !== 'playing') return;
    state.integrity = Math.max(0, state.integrity - 1);
    state.shake = 12;
    state.flash = 0.42;
    spawnBurst(x, y, '#ff5d8f', 20);
    if (state.integrity <= 0) {
      endGame(reason);
    }
  }

  function update(dt) {
    state.time += dt;

    const cosW = Math.cos(state.windAngle);
    const sinW = Math.sin(state.windAngle);
    for (const m of state.motes) {
      m.x += cosW * m.speed * dt + Math.sin(state.time + m.y * 0.02) * 8 * dt;
      m.y += sinW * m.speed * dt;
      if (m.x < -8) m.x = LOGICAL_W + 8;
      if (m.x > LOGICAL_W + 8) m.x = -8;
      if (m.y < -8) m.y = LOGICAL_H + 8;
      if (m.y > LOGICAL_H + 8) m.y = -8;
    }

    for (const l of state.windLines) {
      l.x += cosW * l.speed * state.windSpeed * dt;
      l.y += sinW * l.speed * state.windSpeed * dt;
      if (l.x < -100) l.x = LOGICAL_W + 90;
      if (l.x > LOGICAL_W + 100) l.x = -90;
      if (l.y < -100) l.y = LOGICAL_H + 90;
      if (l.y > LOGICAL_H + 100) l.y = -90;
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 36);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.4);

    if (state.mode !== 'playing') {
      for (const t of state.towers) {
        t.spinAngle += (1.1 + t.id * 0.14) * dt;
      }
      return;
    }

    state.elapsed += dt;

    const selected = state.towers[state.selectedTower];
    if (selected) {
      const rotSpeed = 2.6;
      if (state.keys.has('ArrowLeft') || state.keys.has('KeyA')) {
        selected.rotorAngle -= rotSpeed * dt;
      }
      if (state.keys.has('ArrowRight') || state.keys.has('KeyD')) {
        selected.rotorAngle += rotSpeed * dt;
      }
    }
    if (state.keys.has('KeyQ')) {
      state.valveSplit = clamp(state.valveSplit - dt * 0.9, 0.08, 0.92);
    }
    if (state.keys.has('KeyE')) {
      state.valveSplit = clamp(state.valveSplit + dt * 0.9, 0.08, 0.92);
    }

    state.windShiftTimer -= dt;
    if (state.windShiftTimer <= 0) {
      state.windShiftTimer = Math.max(3.2, 6.2 - state.elapsed * 0.03);
      state.windTargetAngle = (Math.random() - 0.5) * Math.PI * 1.15;
      state.windSpeed = 0.85 + Math.random() * 0.65;
    }
    state.windAngle = lerp(state.windAngle, state.windTargetAngle, dt * 0.85);

    let minG = 100;
    let maxG = 0;
    let totalGauge = 0;
    for (const t of state.towers) {
      t.stun = Math.max(0, t.stun - dt);
      t.hitFlash = Math.max(0, t.hitFlash - dt * 2.5);
      t.resistPulse = Math.max(0, (t.resistPulse || 0) - dt * 3.2);
      t.invalidCue = Math.max(0, (t.invalidCue || 0) - dt * 3.5);

      const align = Math.cos(angleDiff(t.rotorAngle, state.windAngle));
      const capture = Math.max(0.08, (align + 1) * 0.5);
      // Higher vane resistance dampens wind capture & spin speed
      const resistFactor = 1.4 - t.resistance; // 0.4..1.2
      const targetGauge = clamp(capture * 92 * state.windSpeed * resistFactor, 4, 100);

      t.gauge = t.stun > 0 ? lerp(t.gauge, 10, dt * 2.2) : lerp(t.gauge, targetGauge, dt * 1.45);
      t.spinAngle += (0.5 + (t.gauge / 100) * 8.5) * dt;
      minG = Math.min(minG, t.gauge);
      maxG = Math.max(maxG, t.gauge);
      totalGauge += t.gauge;
    }

    // Level 1 mechanic: compare fastest vs slowest readings while keeping all towers spinning
    state.fastestGauge = maxG;
    state.slowestGauge = minG;
    state.spread = Math.max(0, maxG - minG);
    state.allSpinning = state.towers.every((t) => t.gauge > 8);

    // Separate Level 2 constraint check: vane resistance spread must stay <= 30%
    let rMin = 1;
    let rMax = 0;
    for (const t of state.towers) {
      rMin = Math.min(rMin, t.resistance);
      rMax = Math.max(rMax, t.resistance);
    }
    state.resistanceSpread = Math.round((rMax - rMin) * 100);
    state.level2ConstraintOk = state.level !== 2 || (rMax - rMin) <= LEVEL2_CONSTRAINTS.maxResistanceSpread + 0.001;

    state.harmonyRatio = state.allSpinning && state.level2ConstraintOk
      ? clamp(1 - state.spread / 52, 0, 1)
      : 0;
    state.level1Cleared = state.allSpinning && state.spread <= 10 && state.level2ConstraintOk;

    // Update explicit interactive object states: 'idle' | 'selected' | 'completed'
    for (const t of state.towers) {
      if (state.level1Cleared || state.harmonyRatio >= 0.8) {
        t.state = 'completed';
      } else if (t.id === state.selectedTower) {
        t.state = 'selected';
      } else {
        t.state = 'idle';
      }
    }
    state.valvePos.state = state.draggingValve
      ? 'selected'
      : Math.abs(state.chuteA - state.chuteB) <= 10
        ? 'completed'
        : 'idle';
    state.chuteAPos.state = Math.abs(state.chuteA - 50) <= 10 ? 'completed' : 'idle';
    state.chuteBPos.state = Math.abs(state.chuteB - 50) <= 10 ? 'completed' : 'idle';

    // Mark the first-interaction hint done once the gauges are equalized (harmony >= 80%)
    if (!state.introHintDone && state.harmonyRatio >= 0.8) {
      state.introHintDone = true;
      spawnBurst(LOGICAL_W * 0.5, 268, '#57e6ff', 18);
    }

    // Final victory check: require every mandatory condition and guarantee only one result appears
    const chutesBalanced = state.chuteAPos.state === 'completed' && state.chuteBPos.state === 'completed';
    const allMandatoryMet =
      state.mode === 'playing' &&
      state.integrity > 0 &&
      state.allSpinning &&
      state.spread <= 10 &&
      state.level2ConstraintOk &&
      chutesBalanced &&
      !state.level1Credited;

    if (allMandatoryMet) {
      state.level1Credited = true;
      state.score += 250;
      state.hudFrozen = true;
      state.frozenScore = state.score;
      state.frozenTime = state.elapsed;
      state.frozenSplit = state.valveSplit;
      spawnBurst(LOGICAL_W * 0.5, 268, '#52f2b0', 26);
      playCue('complete');
      syncHud();
      if (state.level === 1 && nextLevelBtn) nextLevelBtn.classList.remove('hidden');
      if (playAgainBtn) playAgainBtn.classList.remove('hidden');
      showOutcome(
        'won',
        state.level === 1 ? 'Level 1 Complete' : 'Final Victory',
        state.level === 1 ? 'Gauges Equalized' : 'Hollow Mastered',
        `All ${state.towers.length} towers stayed spinning (Δ${Math.round(state.spread)}%), resistances balanced (ΔR ${state.resistanceSpread}%), and both chutes stabilized.`
      );
      return;
    }

    // Chutes respond faster and become lethal in Level 2 using config limits
    const cfg = LEVEL_CONFIGS[state.level] || LEVEL_CONFIGS[1];
    const avgSupply = (totalGauge / state.towers.length) / 100;
    const baseDrain = cfg.chuteBaseDrain || 9.0;
    const inflowTotal = avgSupply * (cfg.chuteLethal ? 26.0 : 18.0);
    const rate = cfg.chuteRate || 0.35;

    state.chuteA = clamp(state.chuteA + (inflowTotal * (1 - state.valveSplit) - baseDrain) * dt * rate, cfg.chuteLethal ? 0 : 18, cfg.chuteLethal ? 100 : 82);
    state.chuteB = clamp(state.chuteB + (inflowTotal * state.valveSplit - baseDrain) * dt * rate, cfg.chuteLethal ? 0 : 18, cfg.chuteLethal ? 100 : 82);

    if (cfg.chuteLethal) {
      if (state.chuteA <= 0.1) {
        damageHollow(state.chuteAPos.x + state.chuteAPos.w * 0.5, state.chuteAPos.y, 'Amber chute starved (0%) and fractured the hollow.');
        state.chuteA = 50;
      } else if (state.chuteA >= 99.9) {
        damageHollow(state.chuteAPos.x + state.chuteAPos.w * 0.5, state.chuteAPos.y, 'Amber chute overflowed (100%) and fractured the hollow.');
        state.chuteA = 50;
      }
      if (state.chuteB <= 0.1) {
        damageHollow(state.chuteBPos.x + state.chuteBPos.w * 0.5, state.chuteBPos.y, 'Cyan chute starved (0%) and fractured the hollow.');
        state.chuteB = 50;
      } else if (state.chuteB >= 99.9) {
        damageHollow(state.chuteBPos.x + state.chuteBPos.w * 0.5, state.chuteBPos.y, 'Cyan chute overflowed (100%) and fractured the hollow.');
        state.chuteB = 50;
      }
    }

    const chuteBalance = 1 - Math.abs(state.chuteA - state.chuteB) / 100;
    state.score += dt * 10 * (1 + state.harmonyRatio * 2.2 + chuteBalance * 1.1);

    // Keep later hazards (resonant crystal shards) inactive in Level 1.
    // In Level 2, drive the Resonant Shard Surge cycle: recovery -> warning -> active -> recovery.
    if (state.shardsActive) {
      state.surgeTimer -= dt;
      if (state.surgePhase === 'recovery' && state.surgeTimer <= 0) {
        state.surgePhase = 'warning';
        state.surgeTimer = cfg.surgeWarningSec || 2.2;
        playCue('warning');
      } else if (state.surgePhase === 'warning' && state.surgeTimer <= 0) {
        state.surgePhase = 'active';
        state.surgeTimer = cfg.surgeActiveSec || 3.0;
        state.surgeBurstTimer = 0.1;
      } else if (state.surgePhase === 'active') {
        state.surgeBurstTimer -= dt;
        if (state.surgeBurstTimer <= 0) {
          spawnShard();
          state.surgeBurstTimer = cfg.surgeSpawnInterval || 1.05;
        }
        if (state.surgeTimer <= 0) {
          state.surgePhase = 'recovery';
          state.surgeTimer = cfg.surgeRecoverySec || 4.8;
        }
      }

      if (state.surgePhase !== 'active') {
        state.shardSpawnTimer -= dt;
        if (state.shardSpawnTimer <= 0) {
          spawnShard();
          state.shardSpawnTimer = Math.max(1.8, 3.6 - state.elapsed * 0.025);
        }
      }
    }

    for (let i = state.shards.length - 1; i >= 0; i--) {
      const s = state.shards[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.pulse += dt * 7;

      if (s.x < -70 || s.x > LOGICAL_W + 70 || s.y < -70 || s.y > LOGICAL_H + 70) {
        state.shards.splice(i, 1);
        continue;
      }

      for (const t of state.towers) {
        if (Math.hypot(s.x - t.x, s.y - t.y) < t.radius + s.r * 0.72) {
          const approachAngle = Math.atan2(s.vy, s.vx);
          const feather = Math.abs(Math.sin(angleDiff(t.rotorAngle, approachAngle)));
          if (feather > 0.76) {
            state.score += 35;
            spawnBurst(s.x, s.y, '#57e6ff', 14);
          } else {
            t.stun = 1.4;
            t.hitFlash = 1.0;
            damageHollow(t.x, t.y);
          }
          state.shards.splice(i, 1);
          break;
        }
      }
    }

    syncHud();
  }

  function drawCornerBrackets() {
    const len = 18;
    const pad = 8;
    ctx.save();
    ctx.strokeStyle = 'rgba(87, 230, 255, 0.55)';
    ctx.lineWidth = 2;

    // Top-left (0,0)
    ctx.beginPath();
    ctx.moveTo(pad, pad + len);
    ctx.lineTo(pad, pad);
    ctx.lineTo(pad + len, pad);
    // Top-right (960,0)
    ctx.moveTo(LOGICAL_W - pad - len, pad);
    ctx.lineTo(LOGICAL_W - pad, pad);
    ctx.lineTo(LOGICAL_W - pad, pad + len);
    // Bottom-left (0,540)
    ctx.moveTo(pad, LOGICAL_H - pad - len);
    ctx.lineTo(pad, LOGICAL_H - pad);
    ctx.lineTo(pad + len, LOGICAL_H - pad);
    // Bottom-right (960,540)
    ctx.moveTo(LOGICAL_W - pad - len, LOGICAL_H - pad);
    ctx.lineTo(LOGICAL_W - pad, LOGICAL_H - pad);
    ctx.lineTo(LOGICAL_W - pad, LOGICAL_H - pad - len);
    ctx.stroke();
    ctx.restore();
  }

  function drawBackground() {
    // Low-contrast deep obsidian/amethyst background so usable objects stand out clearly
    const grad = ctx.createRadialGradient(LOGICAL_W * 0.5, LOGICAL_H * 0.44, 30, LOGICAL_W * 0.5, LOGICAL_H * 0.5, 580);
    grad.addColorStop(0, '#171029');
    grad.addColorStop(0.55, '#0d081a');
    grad.addColorStop(1, '#05030b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    ctx.save();
    ctx.strokeStyle = 'rgba(130, 100, 220, 0.05)';
    ctx.lineWidth = 1;
    for (let r = 110; r < 520; r += 100) {
      ctx.beginPath();
      ctx.arc(LOGICAL_W * 0.5, LOGICAL_H * 0.46, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    for (const f of state.geodeWalls) {
      ctx.beginPath();
      ctx.moveTo(f.ax, f.ay);
      ctx.lineTo(f.bx, f.by);
      ctx.lineTo(f.cx, f.cy);
      ctx.closePath();
      ctx.fillStyle = f.color;
      ctx.fill();
      ctx.strokeStyle = f.edge;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    const cosW = Math.cos(state.windAngle);
    const sinW = Math.sin(state.windAngle);
    ctx.save();
    ctx.lineCap = 'round';
    for (const l of state.windLines) {
      ctx.strokeStyle = `rgba(120, 232, 255, ${l.alpha})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x + cosW * l.len, l.y + sinW * l.len);
      ctx.stroke();
    }
    ctx.restore();

    for (const m of state.motes) {
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.hue;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawCornerBrackets();
  }

  function drawWindCompass() {
    ctx.save();
    ctx.translate(LOGICAL_W * 0.5, 62);
    ctx.fillStyle = 'rgba(18, 12, 36, 0.78)';
    ctx.strokeStyle = 'rgba(87, 230, 255, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.rotate(state.windAngle);
    ctx.strokeStyle = '#57e6ff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(13, 0);
    ctx.stroke();

    ctx.fillStyle = '#57e6ff';
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(8, -5);
    ctx.lineTo(8, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#b8a8de';
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WIND VECTOR', LOGICAL_W * 0.5, 98);
  }

  function drawConduits() {
    const v = state.valvePos;
    const aX = state.chuteAPos.x + state.chuteAPos.w * 0.5;
    const aY = state.chuteAPos.y;
    const bX = state.chuteBPos.x + state.chuteBPos.w * 0.5;
    const bY = state.chuteBPos.y;

    ctx.save();
    for (const t of state.towers) {
      ctx.strokeStyle = 'rgba(168, 130, 255, 0.28)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y + t.radius * 0.65);
      ctx.lineTo(v.x, v.y);
      ctx.stroke();
    }

    ctx.strokeStyle = `rgba(255, 190, 92, ${0.28 + (1 - state.valveSplit) * 0.7})`;
    ctx.lineWidth = 4 + (1 - state.valveSplit) * 4.5;
    ctx.beginPath();
    ctx.moveTo(v.x, v.y);
    ctx.lineTo(aX, aY);
    ctx.stroke();

    ctx.strokeStyle = `rgba(87, 230, 255, ${0.28 + state.valveSplit * 0.7})`;
    ctx.lineWidth = 4 + state.valveSplit * 4.5;
    ctx.beginPath();
    ctx.moveTo(v.x, v.y);
    ctx.lineTo(bX, bY);
    ctx.stroke();
    ctx.restore();
  }

  function drawChuteBar(rect, value, color, label) {
    const isCompleted = rect.state === 'completed';
    ctx.save();
    ctx.fillStyle = 'rgba(15, 10, 30, 0.86)';
    ctx.strokeStyle = isCompleted ? '#52f2b0' : 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = isCompleted ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    ctx.stroke();

    const fillW = (value / 100) * (rect.w - 4);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(rect.x + 2, rect.y + 2, Math.max(0, fillW), rect.h - 4, 6);
    ctx.fill();

    const cx = rect.x + rect.w * 0.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, rect.y - 3);
    ctx.lineTo(cx, rect.y + rect.h + 3);
    ctx.stroke();

    ctx.fillStyle = '#f3eeff';
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${label}: ${Math.round(value)}%`, cx, rect.y - 8);
    ctx.restore();
  }

  function drawValve() {
    const v = state.valvePos;
    const isSelected = v.state === 'selected';
    const isCompleted = v.state === 'completed';
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.fillStyle = 'rgba(20, 14, 42, 0.92)';
    ctx.strokeStyle = isCompleted ? '#52f2b0' : isSelected ? '#57e6ff' : '#a875ff';
    ctx.lineWidth = isSelected || isCompleted ? 3 : 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, v.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.rotate((state.valveSplit - 0.5) * Math.PI * 0.72);
    ctx.strokeStyle = '#f3eeff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 9);
    ctx.lineTo(0, -17);
    ctx.stroke();

    ctx.fillStyle = state.valveSplit < 0.5 ? '#ffbe5c' : '#57e6ff';
    ctx.beginPath();
    ctx.arc(0, -17, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#b8a8de';
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CHUTE VALVE', v.x, v.y + v.r + 16);
  }

  function drawTower(t) {
    const isSelected = state.mode === 'playing' && t.state === 'selected';
    const isCompleted = state.mode === 'playing' && t.state === 'completed';
    const invalidOffset = !prefersReducedMotion && t.invalidCue > 0
      ? Math.sin(t.invalidCue * Math.PI * 6) * 4 * t.invalidCue
      : 0;
    ctx.save();
    // Visual-only horizontal cue; underlying collision shape (t.x, t.y, t.radius) stays aligned
    ctx.translate(t.x + invalidOffset, t.y);

    // Clear success outline (hexagonal halo aligned to quartz facet tower)
    if (isCompleted) {
      const pulse = prefersReducedMotion ? 0 : Math.sin(state.time * 4) * 1.5;
      ctx.strokeStyle = 'rgba(82, 242, 176, 0.92)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = Math.cos(a) * (t.radius + 11 + pulse);
        const py = Math.sin(a) * (t.radius + 11 + pulse);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else if (isSelected) {
      ctx.strokeStyle = 'rgba(87, 230, 255, 0.82)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, t.radius + 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Animated ring tied to vane resistance adjustment
    if (t.resistPulse > 0) {
      const expand = prefersReducedMotion ? 4 : (1 - t.resistPulse) * 18;
      ctx.strokeStyle = t.lastResistDelta > 0
        ? `rgba(255, 190, 92, ${t.resistPulse * 0.85})`
        : `rgba(87, 230, 255, ${t.resistPulse * 0.85})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, t.radius + 6 + expand, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Invalid-action crimson rim when hitting min/max resistance limit
    ctx.fillStyle = t.hitFlash > 0 || t.invalidCue > 0.3
      ? 'rgba(255, 93, 143, 0.48)'
      : isCompleted
        ? 'rgba(22, 56, 54, 0.92)'
        : 'rgba(38, 25, 74, 0.9)';
    ctx.strokeStyle = t.stun > 0 || t.invalidCue > 0
      ? '#ff5d8f'
      : isCompleted
        ? '#52f2b0'
        : isSelected
          ? '#57e6ff'
          : 'rgba(168, 130, 255, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = Math.cos(a) * t.radius;
      const py = Math.sin(a) * t.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.rotate(t.rotorAngle);
    ctx.strokeStyle = '#ffd289';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-t.radius + 4, 0);
    ctx.lineTo(t.radius + 9, 0);
    ctx.stroke();
    ctx.fillStyle = '#ffd289';
    ctx.beginPath();
    ctx.moveTo(t.radius + 15, 0);
    ctx.lineTo(t.radius + 6, -5);
    ctx.lineTo(t.radius + 6, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.rotate(t.spinAngle);
    for (let i = 0; i < 3; i++) {
      const a = (Math.PI * 2 * i) / 3;
      const cx = Math.cos(a) * 19;
      const cy = Math.sin(a) * 19;
      ctx.strokeStyle = 'rgba(220, 244, 255, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(cx, cy);
      ctx.stroke();

      ctx.fillStyle = '#57e6ff';
      ctx.beginPath();
      ctx.arc(cx, cy, 5, a, a + Math.PI);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = '#f3eeff';
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Vertical wind-speed gauge
    const gx = t.radius + 22;
    const gy = -32;
    const gw = 10;
    const gh = 64;
    ctx.fillStyle = 'rgba(12, 8, 24, 0.85)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeRect(gx, gy, gw, gh);

    const fillH = (t.gauge / 100) * (gh - 2);
    ctx.fillStyle = t.stun > 0 ? '#ff5d8f' : state.harmonyRatio > 0.75 ? '#57e6ff' : '#a875ff';
    ctx.fillRect(gx + 1, gy + gh - 1 - fillH, gw - 2, fillH);

    ctx.fillStyle = '#d7cbff';
    ctx.font = '700 11.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Tower ${t.label} (${Math.round(t.gauge)}%)`, 0, t.radius + 25);

    // Per-tower vane resistance control: [-]  R: 60%  [+]
    const ry = t.radius + 44;
    ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffd289';
    ctx.fillText(`R: ${Math.round(t.resistance * 100)}%`, 0, ry + 3.5);

    for (const [bx, sym] of [[-42, '−'], [42, '+']]) {
      ctx.fillStyle = 'rgba(20, 14, 42, 0.92)';
      ctx.strokeStyle = isSelected ? '#57e6ff' : 'rgba(168, 130, 255, 0.6)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bx, ry, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f3eeff';
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(sym, bx, ry + 4);
    }

    ctx.restore();
  }

  function drawShards() {
    for (const s of state.shards) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      const glow = 0.75 + Math.sin(s.pulse) * 0.25;
      ctx.shadowColor = '#ff5d8f';
      ctx.shadowBlur = 12 * glow;
      ctx.fillStyle = '#ff5d8f';
      ctx.strokeStyle = '#ffd1e0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(s.r * 1.2, 0);
      ctx.lineTo(-s.r * 0.7, -s.r * 0.62);
      ctx.lineTo(-s.r * 0.35, 0);
      ctx.lineTo(-s.r * 0.7, s.r * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawIntroHint() {
    if (state.mode !== 'playing' || state.introHintDone) return;
    const t = state.towers[0];
    if (!t) return;

    const pulse = 0.72 + Math.sin(state.time * 4.2) * 0.28;
    const bx = t.x;
    const by = t.y - 78;

    ctx.save();
    ctx.strokeStyle = `rgba(255, 210, 137, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.radius + 18 + pulse * 4, 0, Math.PI * 2);
    ctx.stroke();

    const text = 'Angle rotor to match Tower II';
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(text).width + 22;
    const h = 28;
    ctx.fillStyle = 'rgba(14, 10, 28, 0.94)';
    ctx.strokeStyle = '#ffd289';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bx - w * 0.5, by - h * 0.5, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe8b8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx, by);
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }

    drawBackground();
    drawConduits();
    drawWindCompass();

    for (const t of state.towers) drawTower(t);

    drawChuteBar(state.chuteAPos, state.chuteA, '#ffbe5c', 'Amber Chute');
    drawChuteBar(state.chuteBPos, state.chuteB, '#57e6ff', 'Cyan Chute');
    drawValve();
    drawShards();
    drawParticles();
    drawIntroHint();

    // Live Level 1 comparison readout: fastest vs slowest & spinning constraint
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    const spreadColor = state.level1Cleared ? '#52f2b0' : state.allSpinning ? '#d7cbff' : '#ff5d8f';
    ctx.fillStyle = spreadColor;
    const statusText = state.level1Cleared
      ? `SYNCED • Δ${Math.round(state.spread)}% (All Spinning)`
      : `FAST ${Math.round(state.fastestGauge)}%  −  SLOW ${Math.round(state.slowestGauge)}%  =  Δ${Math.round(state.spread)}%`;
    ctx.fillText(statusText, LOGICAL_W * 0.5, 134);
    if (!state.allSpinning) {
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ff5d8f';
      ctx.fillText('Keep all towers spinning (>8%)', LOGICAL_W * 0.5, 152);
    } else if (state.level === 2 && !state.level2ConstraintOk) {
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffbe5c';
      ctx.fillText(`Balance vane resistance (ΔR ${state.resistanceSpread}% > 30%)`, LOGICAL_W * 0.5, 152);
    }
    ctx.restore();

    // Subtle status pill reflecting active level configuration
    ctx.save();
    ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = state.level === 2 ? 'rgba(255, 93, 143, 0.88)' : 'rgba(184, 168, 222, 0.72)';
    ctx.textAlign = 'right';
    const lvlCfg = LEVEL_CONFIGS[state.level] || LEVEL_CONFIGS[1];
    ctx.fillText(lvlCfg.badge, LOGICAL_W - 22, 24);
    ctx.restore();

    // Level 2 Resonant Shard Surge visual warning, active glow, and recovery badge
    if (state.level === 2 && state.mode === 'playing' && state.surgePhase !== 'idle') {
      ctx.save();
      if (state.surgePhase === 'warning') {
        const pulse = 0.35 + Math.abs(Math.sin(state.time * 8)) * 0.45;
        ctx.strokeStyle = `rgba(255, 190, 92, ${pulse})`;
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, LOGICAL_W - 6, LOGICAL_H - 6);
        ctx.fillStyle = '#ffbe5c';
        ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`⚠ RESONANT SURGE INCOMING (${state.surgeTimer.toFixed(1)}s)`, LOGICAL_W * 0.5, 24);
      } else if (state.surgePhase === 'active') {
        const pulse = 0.45 + Math.abs(Math.sin(state.time * 12)) * 0.4;
        ctx.strokeStyle = `rgba(255, 93, 143, ${pulse})`;
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, LOGICAL_W - 8, LOGICAL_H - 8);
        ctx.fillStyle = '#ff5d8f';
        ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`⚡ SURGE ACTIVE (${state.surgeTimer.toFixed(1)}s) — DEFLECT OR CLICK SHARDS`, LOGICAL_W * 0.5, 24);
      } else {
        ctx.fillStyle = 'rgba(87, 230, 255, 0.72)';
        ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`RECOVERY WINDOW (${state.surgeTimer.toFixed(1)}s)`, LOGICAL_W * 0.5, 24);
      }
      ctx.restore();
    }

    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255, 93, 143, ${state.flash * 0.35})`;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    ctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  canvas.addEventListener('pointermove', (e) => {
    const p = getPointerPos(e);
    pointerReadout.textContent = `${Math.round(p.x)}, ${Math.round(p.y)} / 960×540`;

    if (state.mode !== 'playing') return;
    if (state.draggingTower >= 0) {
      const t = state.towers[state.draggingTower];
      if (t) t.rotorAngle = Math.atan2(p.y - t.y, p.x - t.x);
    } else if (state.draggingValve) {
      state.valveSplit = clamp(0.5 + (p.x - state.valvePos.x) / 140, 0.08, 0.92);
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'playing') return;
    const p = getPointerPos(e);

    for (let i = state.shards.length - 1; i >= 0; i--) {
      const s = state.shards[i];
      if (Math.hypot(p.x - s.x, p.y - s.y) < s.r + 16) {
        state.shards.splice(i, 1);
        state.score += 25;
        spawnBurst(s.x, s.y, '#ffd289', 14);
        return;
      }
    }

    // Exact sprite-bounds contact checks in 960x540 canvas coordinates
    if (Math.hypot(p.x - state.valvePos.x, p.y - state.valvePos.y) <= state.valvePos.r) {
      state.draggingValve = true;
      state.valvePos.state = 'selected';
      return;
    }

    for (const t of state.towers) {
      const btns = getResistanceButtons(t);
      if (Math.hypot(p.x - btns.minus.x, p.y - btns.minus.y) <= btns.minus.r) {
        adjustTowerResistance(t.id, -RESIST_STEP);
        return;
      }
      if (Math.hypot(p.x - btns.plus.x, p.y - btns.plus.y) <= btns.plus.r) {
        adjustTowerResistance(t.id, RESIST_STEP);
        return;
      }
      if (Math.hypot(p.x - t.x, p.y - t.y) <= t.radius) {
        state.selectedTower = t.id;
        state.draggingTower = t.id;
        t.rotorAngle = Math.atan2(p.y - t.y, p.x - t.x);
        return;
      }
    }
  });

  window.addEventListener('pointerup', () => {
    state.draggingTower = -1;
    state.draggingValve = false;
  });

  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    state.keys.add(e.code);

    if (e.code === 'KeyM') {
      toggleMute();
      return;
    }
    if (e.code === 'KeyR') {
      startGame(state.level);
      return;
    }

    if (state.mode !== 'playing') {
      if (e.code === 'Enter' || e.code === 'Space') startGame(state.level);
      return;
    }

    if (e.code === 'Digit1') state.selectedTower = 0;
    if (e.code === 'Digit2' && state.towers[1]) state.selectedTower = 1;
    if (e.code === 'Digit3' && state.towers[2]) state.selectedTower = 2;
    if (e.code === 'Digit4' && state.towers[3]) state.selectedTower = 3;
    if (!e.repeat && (e.code === 'ArrowUp' || e.code === 'KeyW')) {
      adjustTowerResistance(state.selectedTower, RESIST_STEP);
    }
    if (!e.repeat && (e.code === 'ArrowDown' || e.code === 'KeyS')) {
      adjustTowerResistance(state.selectedTower, -RESIST_STEP);
    }
    if (e.code === 'Space') {
      state.valveSplit = state.chuteA <= state.chuteB ? 0.25 : 0.75;
    }
  });

  window.addEventListener('keyup', (e) => {
    state.keys.delete(e.code);
  });

  window.addEventListener('blur', clearHeldInput);

  window.addEventListener('resize', fitCanvasToWindow);
  startBtn.addEventListener('click', () => { ensureAudio(); startGame(1); });
  if (nextLevelBtn) nextLevelBtn.addEventListener('click', () => { ensureAudio(); startNextLevel(); });
  if (playAgainBtn) playAgainBtn.addEventListener('click', () => { ensureAudio(); startGame(1); });
  if (muteBtn) muteBtn.addEventListener('click', toggleMute);
  retryBtn.addEventListener('click', () => { ensureAudio(); startGame(state.level); });
  restartHudBtn.addEventListener('click', () => { ensureAudio(); startGame(state.level); });

  bestBanner.textContent = `Best Score: ${state.best}`;
  buildGeodeBackdrop();
  layoutEntities();
  fitCanvasToWindow();

  // Single-loop guard so repeated Start / Next / Retry / Play Again transitions never stack loops
  let loopStarted = false;
  if (!loopStarted) {
    loopStarted = true;
    requestAnimationFrame(loop);
  }
})();
