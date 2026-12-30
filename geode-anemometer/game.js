(() => {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const hud = document.getElementById('hud');
  const scoreVal = document.getElementById('score-val');
  const harmonyVal = document.getElementById('harmony-val');
  const balanceVal = document.getElementById('balance-val');
  const integrityVal = document.getElementById('integrity-val');

  const titleOverlay = document.getElementById('title-overlay');
  const gameoverOverlay = document.getElementById('gameover-overlay');
  const bestBanner = document.getElementById('best-banner');
  const finalScoreEl = document.getElementById('final-score');
  const finalBestEl = document.getElementById('final-best');
  const finalTimeEl = document.getElementById('final-time');

  const startBtn = document.getElementById('start-btn');
  const retryBtn = document.getElementById('retry-btn');
  const restartHudBtn = document.getElementById('restart-hud-btn');

  const BEST_KEY = 'geode_anemometer_best_v1';

  const state = {
    mode: 'title', // 'title' | 'playing' | 'gameover'
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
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
    valveSplit: 0.5, // 0 = all to Amber (left), 1 = all to Cyan (right)
    chuteA: 50, // Amber chute (0..100)
    chuteB: 50, // Cyan chute (0..100)
    harmonyRatio: 0,
    shake: 0,
    flash: 0,
    shardSpawnTimer: 3.2,
    dampenCooldown: 0,
    draggingTower: -1,
    draggingValve: false,
    keys: new Set(),
    towers: [],
    shards: [],
    particles: [],
    windLines: [],
    geodeWalls: [],
    motes: [],
    valvePos: { x: 0, y: 0, r: 28 },
    chuteAPos: { x: 0, y: 0, w: 120, h: 24 },
    chuteBPos: { x: 0, y: 0, w: 120, h: 24 }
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

  function buildGeodeBackdrop() {
    const w = state.width;
    const h = state.height;
    state.geodeWalls = [];

    // Outer jagged crystalline wall shards framing the hollow
    const count = 28;
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const rx = w * 0.5 + Math.cos(t) * w * 0.54;
      const ry = h * 0.5 + Math.sin(t) * h * 0.54;
      const depth = 60 + ((i * 37) % 68);
      const spread = 0.16 + ((i * 19) % 10) * 0.01;
      const hue = i % 3 === 0 ? 270 : i % 3 === 1 ? 196 : 292;
      state.geodeWalls.push({
        ax: rx + Math.cos(t - spread) * 90,
        ay: ry + Math.sin(t - spread) * 90,
        bx: rx + Math.cos(t + spread) * 90,
        by: ry + Math.sin(t + spread) * 90,
        cx: rx - Math.cos(t) * depth,
        cy: ry - Math.sin(t) * depth,
        color: `hsla(${hue}, 62%, ${20 + (i % 4) * 5}%, 0.72)`,
        edge: `hsla(${hue}, 82%, 68%, 0.28)`
      });
    }

    // Ambient floating dust motes
    state.motes = [];
    for (let i = 0; i < 42; i++) {
      state.motes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1 + Math.random() * 2.1,
        speed: 12 + Math.random() * 26,
        alpha: 0.2 + Math.random() * 0.45,
        hue: Math.random() > 0.5 ? '#7cf0ff' : '#ffd289'
      });
    }

    // Wind ribbons
    state.windLines = [];
    for (let i = 0; i < 18; i++) {
      state.windLines.push({
        x: Math.random() * w,
        y: Math.random() * h,
        len: 48 + Math.random() * 72,
        speed: 95 + Math.random() * 120,
        alpha: 0.08 + Math.random() * 0.14
      });
    }
  }

  function layoutEntities() {
    const w = state.width;
    const h = state.height;
    const cx = w * 0.5;
    const cy = h * 0.46;
    const dx = Math.min(w * 0.27, 290);
    const dy = Math.min(h * 0.19, 138);

    const coords = [
      { x: cx - dx, y: cy - dy * 0.55, label: 'I' },
      { x: cx - dx * 0.46, y: cy + dy * 0.42, label: 'II' },
      { x: cx + dx * 0.46, y: cy + dy * 0.42, label: 'III' },
      { x: cx + dx, y: cy - dy * 0.55, label: 'IV' }
    ];

    if (state.towers.length === 0) {
      state.towers = coords.map((c, idx) => ({
        id: idx,
        label: c.label,
        x: c.x,
        y: c.y,
        rotorAngle: idx * 0.5 - 0.6,
        spinAngle: Math.random() * Math.PI * 2,
        speed: 45 + (idx % 2) * 16,
        gauge: 48 + (idx - 1.5) * 8,
        stun: 0,
        hitFlash: 0,
        radius: 34
      }));
    } else {
      coords.forEach((c, idx) => {
        state.towers[idx].x = c.x;
        state.towers[idx].y = c.y;
      });
    }

    state.valvePos = {
      x: cx,
      y: h - Math.min(118, h * 0.17),
      r: 28
    };

    const chuteW = Math.min(200, w * 0.24);
    const chuteY = h - Math.min(62, h * 0.095);
    state.chuteAPos = {
      x: cx - chuteW - Math.min(110, w * 0.12),
      y: chuteY,
      w: chuteW,
      h: 22
    };
    state.chuteBPos = {
      x: cx + Math.min(110, w * 0.12),
      y: chuteY,
      w: chuteW,
      h: 22
    };
  }

  function resize() {
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    canvas.style.width = `${state.width}px`;
    canvas.style.height = `${state.height}px`;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    buildGeodeBackdrop();
    layoutEntities();
  }

  function resetGame() {
    state.elapsed = 0;
    state.score = 0;
    state.integrity = state.maxIntegrity;
    state.windAngle = 0.22;
    state.windTargetAngle = 0.22;
    state.windSpeed = 1.0;
    state.windShiftTimer = 5.5;
    state.selectedTower = 0;
    state.valveSplit = 0.5;
    state.chuteA = 50;
    state.chuteB = 50;
    state.harmonyRatio = 0;
    state.shake = 0;
    state.flash = 0;
    state.shardSpawnTimer = 3.0;
    state.dampenCooldown = 0;
    state.shards = [];
    state.particles = [];
    state.towers = [];
    layoutEntities();
  }

  function startGame() {
    resetGame();
    state.mode = 'playing';
    titleOverlay.classList.add('hidden');
    gameoverOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    syncHud();
  }

  function endGame() {
    state.mode = 'gameover';
    if (state.score > state.best) {
      state.best = Math.floor(state.score);
      localStorage.setItem(BEST_KEY, String(state.best));
    }
    finalScoreEl.textContent = String(Math.floor(state.score));
    finalBestEl.textContent = String(state.best);
    finalTimeEl.textContent = `${Math.floor(state.elapsed)}s`;
    bestBanner.textContent = `Best Score: ${state.best}`;
    gameoverOverlay.classList.remove('hidden');
  }

  function syncHud() {
    scoreVal.textContent = String(Math.floor(state.score));
    harmonyVal.textContent = `${Math.round(state.harmonyRatio * 100)}%`;
    const pctB = Math.round(state.valveSplit * 100);
    const pctA = 100 - pctB;
    balanceVal.textContent = `${pctA} / ${pctB}`;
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
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        r: 2 + Math.random() * 3.5,
        color
      });
    }
  }

  function spawnShard() {
    const targetTower = state.towers[Math.floor(Math.random() * state.towers.length)];
    if (!targetTower) return;

    const side = Math.floor(Math.random() * 3); // 0=left, 1=top, 2=right
    let x = 0;
    let y = 0;
    if (side === 0) {
      x = -36;
      y = 90 + Math.random() * (state.height * 0.55);
    } else if (side === 1) {
      x = 80 + Math.random() * (state.width - 160);
      y = -36;
    } else {
      x = state.width + 36;
      y = 90 + Math.random() * (state.height * 0.55);
    }

    const angle = Math.atan2(targetTower.y - y, targetTower.x - x);
    const speed = 78 + Math.min(82, state.elapsed * 1.15);
    state.shards.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      r: 17,
      pulse: Math.random() * Math.PI * 2,
      targetId: targetTower.id
    });
  }

  function damageHollow(reasonX, reasonY) {
    state.integrity = Math.max(0, state.integrity - 1);
    state.shake = 14;
    state.flash = 0.45;
    spawnBurst(reasonX, reasonY, '#ff5d8f', 22);
    if (state.integrity <= 0) {
      endGame();
    }
  }

  function update(dt) {
    state.time += dt;

    // Ambient motes and wind lines always animate smoothly
    const cosW = Math.cos(state.windAngle);
    const sinW = Math.sin(state.windAngle);
    for (const m of state.motes) {
      m.x += cosW * m.speed * dt + Math.sin(state.time + m.y * 0.02) * 8 * dt;
      m.y += sinW * m.speed * dt;
      if (m.x < -10) m.x = state.width + 10;
      if (m.x > state.width + 10) m.x = -10;
      if (m.y < -10) m.y = state.height + 10;
      if (m.y > state.height + 10) m.y = -10;
    }

    for (const l of state.windLines) {
      l.x += cosW * l.speed * state.windSpeed * dt;
      l.y += sinW * l.speed * state.windSpeed * dt;
      if (l.x < -120) l.x = state.width + 110;
      if (l.x > state.width + 120) l.x = -110;
      if (l.y < -120) l.y = state.height + 110;
      if (l.y > state.height + 120) l.y = -110;
    }

    // Particles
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
      // Gentle idle rotor animation on title screen
      for (const t of state.towers) {
        t.spinAngle += (1.1 + t.id * 0.15) * dt;
      }
      return;
    }

    state.elapsed += dt;
    state.dampenCooldown = Math.max(0, state.dampenCooldown - dt);

    // Keyboard controls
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

    // Wind shifts periodically inside the geode hollow
    state.windShiftTimer -= dt;
    if (state.windShiftTimer <= 0) {
      state.windShiftTimer = Math.max(3.2, 6.2 - state.elapsed * 0.03);
      state.windTargetAngle = (Math.random() - 0.5) * Math.PI * 1.15;
      state.windSpeed = 0.85 + Math.random() * 0.65;
    }
    state.windAngle = lerp(state.windAngle, state.windTargetAngle, dt * 0.85);

    // Update towers
    let minG = 100;
    let maxG = 0;
    let totalGauge = 0;

    for (const t of state.towers) {
      t.stun = Math.max(0, t.stun - dt);
      t.hitFlash = Math.max(0, t.hitFlash - dt * 2.5);

      const align = Math.cos(angleDiff(t.rotorAngle, state.windAngle));
      const capture = Math.max(0.08, (align + 1) * 0.5); // 0.08..1.0
      const targetGauge = clamp(capture * 92 * state.windSpeed, 4, 100);

      if (t.stun > 0) {
        t.gauge = lerp(t.gauge, 10, dt * 2.2);
      } else {
        t.gauge = lerp(t.gauge, targetGauge, dt * 1.45);
      }

      t.spinAngle += (0.5 + (t.gauge / 100) * 8.5) * dt;
      minG = Math.min(minG, t.gauge);
      maxG = Math.max(maxG, t.gauge);
      totalGauge += t.gauge;
    }

    // Harmony when all four towers are equalized
    const spread = maxG - minG;
    state.harmonyRatio = clamp(1 - spread / 52, 0, 1);

    // Throughput into competing Amber (A) and Cyan (B) chutes
    const avgSupply = (totalGauge / state.towers.length) / 100; // 0..1
    const baseDrain = 11.5 + Math.min(6, state.elapsed * 0.045);
    const inflowTotal = avgSupply * 28.5;

    const inflowA = inflowTotal * (1 - state.valveSplit);
    const inflowB = inflowTotal * state.valveSplit;

    state.chuteA = clamp(state.chuteA + (inflowA - baseDrain) * dt, 0, 100);
    state.chuteB = clamp(state.chuteB + (inflowB - baseDrain) * dt, 0, 100);

    // Check chute starvation/overflow
    if (state.chuteA <= 0.1 || state.chuteA >= 99.9) {
      damageHollow(state.chuteAPos.x + state.chuteAPos.w * 0.5, state.chuteAPos.y);
      state.chuteA = 50;
    }
    if (state.chuteB <= 0.1 || state.chuteB >= 99.9) {
      damageHollow(state.chuteBPos.x + state.chuteBPos.w * 0.5, state.chuteBPos.y);
      state.chuteB = 50;
    }

    // Score ticks faster when harmonized & chutes balanced
    const chuteBalance = 1 - Math.abs(state.chuteA - state.chuteB) / 100;
    const mult = 1 + state.harmonyRatio * 2.2 + chuteBalance * 1.1;
    state.score += dt * 10 * mult;

    // Resonant crystal shards
    state.shardSpawnTimer -= dt;
    if (state.shardSpawnTimer <= 0) {
      spawnShard();
      state.shardSpawnTimer = Math.max(1.55, 3.6 - state.elapsed * 0.025);
    }

    for (let i = state.shards.length - 1; i >= 0; i--) {
      const s = state.shards[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.pulse += dt * 7;

      // Remove if offscreen
      if (s.x < -80 || s.x > state.width + 80 || s.y < -80 || s.y > state.height + 80) {
        state.shards.splice(i, 1);
        continue;
      }

      // Check collision with towers
      for (const t of state.towers) {
        const dist = Math.hypot(s.x - t.x, s.y - t.y);
        if (dist < t.radius + s.r * 0.72) {
          // If rotor is feathered perpendicular to the shard path, deflect it safely!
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

  function drawBackground() {
    const w = state.width;
    const h = state.height;
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.44, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    grad.addColorStop(0, '#231647');
    grad.addColorStop(0.55, '#120b26');
    grad.addColorStop(1, '#080512');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle crystalline floor grid arcs
    ctx.save();
    ctx.strokeStyle = 'rgba(130, 100, 220, 0.08)';
    ctx.lineWidth = 1;
    for (let r = 120; r < Math.max(w, h) * 0.65; r += 110) {
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.46, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Geode wall facets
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

    // Wind ribbons
    const cosW = Math.cos(state.windAngle);
    const sinW = Math.sin(state.windAngle);
    ctx.save();
    ctx.lineCap = 'round';
    for (const l of state.windLines) {
      ctx.strokeStyle = `rgba(120, 232, 255, ${l.alpha})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x + cosW * l.len, l.y + sinW * l.len);
      ctx.stroke();
    }
    ctx.restore();

    // Floating dust motes
    for (const m of state.motes) {
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.hue;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawWindCompass() {
    const x = state.width * 0.5;
    const y = 78;
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(18, 12, 36, 0.72)';
    ctx.strokeStyle = 'rgba(87, 230, 255, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.rotate(state.windAngle);
    ctx.strokeStyle = '#57e6ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(15, 0);
    ctx.stroke();

    ctx.fillStyle = '#57e6ff';
    ctx.beginPath();
    ctx.moveTo(19, 0);
    ctx.lineTo(9, -6);
    ctx.lineTo(9, 6);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawConduits() {
    const v = state.valvePos;
    const aX = state.chuteAPos.x + state.chuteAPos.w * 0.5;
    const aY = state.chuteAPos.y;
    const bX = state.chuteBPos.x + state.chuteBPos.w * 0.5;
    const bY = state.chuteBPos.y;

    // Tower pipes to central valve
    ctx.save();
    for (const t of state.towers) {
      ctx.strokeStyle = 'rgba(168, 130, 255, 0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y + t.radius * 0.6);
      ctx.lineTo(v.x, v.y);
      ctx.stroke();
    }

    // Valve to Amber Chute (left)
    ctx.strokeStyle = `rgba(255, 190, 92, ${0.28 + (1 - state.valveSplit) * 0.68})`;
    ctx.lineWidth = 4 + (1 - state.valveSplit) * 5;
    ctx.beginPath();
    ctx.moveTo(v.x, v.y);
    ctx.lineTo(aX, aY);
    ctx.stroke();

    // Valve to Cyan Chute (right)
    ctx.strokeStyle = `rgba(87, 230, 255, ${0.28 + state.valveSplit * 0.68})`;
    ctx.lineWidth = 4 + state.valveSplit * 5;
    ctx.beginPath();
    ctx.moveTo(v.x, v.y);
    ctx.lineTo(bX, bY);
    ctx.stroke();
    ctx.restore();
  }

  function drawChuteBar(rect, value, color, label) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 10, 30, 0.84)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    ctx.stroke();

    // Fill
    const fillW = (value / 100) * (rect.w - 4);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(rect.x + 2, rect.y + 2, Math.max(0, fillW), rect.h - 4, 6);
    ctx.fill();

    // Ideal center zone marker
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    const cx = rect.x + rect.w * 0.5;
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
    ctx.save();
    ctx.translate(v.x, v.y);

    ctx.fillStyle = 'rgba(20, 14, 42, 0.9)';
    ctx.strokeStyle = '#a875ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, v.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Needle tilting between left (Amber) and right (Cyan)
    const tilt = (state.valveSplit - 0.5) * Math.PI * 0.72;
    ctx.rotate(tilt);
    ctx.strokeStyle = '#f3eeff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, -18);
    ctx.stroke();

    ctx.fillStyle = state.valveSplit < 0.5 ? '#ffbe5c' : '#57e6ff';
    ctx.beginPath();
    ctx.arc(0, -18, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#b8a8de';
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VALVE (Q/E or Space)', v.x, v.y + v.r + 16);
  }

  function drawTower(t) {
    const isSelected = state.mode === 'playing' && t.id === state.selectedTower;
    ctx.save();
    ctx.translate(t.x, t.y);

    // Selection ring
    if (isSelected) {
      ctx.strokeStyle = 'rgba(87, 230, 255, 0.75)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, t.radius + 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Quartz pedestal
    ctx.fillStyle = t.hitFlash > 0 ? 'rgba(255, 93, 143, 0.5)' : 'rgba(38, 25, 74, 0.9)';
    ctx.strokeStyle = t.stun > 0 ? '#ff5d8f' : isSelected ? '#57e6ff' : 'rgba(168, 130, 255, 0.65)';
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

    // Directional vane arrow showing rotorAngle
    ctx.save();
    ctx.rotate(t.rotorAngle);
    ctx.strokeStyle = '#ffd289';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-t.radius + 4, 0);
    ctx.lineTo(t.radius + 10, 0);
    ctx.stroke();
    ctx.fillStyle = '#ffd289';
    ctx.beginPath();
    ctx.moveTo(t.radius + 16, 0);
    ctx.lineTo(t.radius + 6, -5);
    ctx.lineTo(t.radius + 6, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Spinning 3-cup anemometer rotor
    ctx.save();
    ctx.rotate(t.spinAngle);
    for (let i = 0; i < 3; i++) {
      const a = (Math.PI * 2 * i) / 3;
      const arm = 21;
      const cx = Math.cos(a) * arm;
      const cy = Math.sin(a) * arm;
      ctx.strokeStyle = 'rgba(220, 244, 255, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(cx, cy);
      ctx.stroke();

      ctx.fillStyle = '#57e6ff';
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, a, a + Math.PI);
      ctx.fill();
    }
    ctx.restore();

    // Center hub
    ctx.fillStyle = '#f3eeff';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    // Vertical wind-speed gauge beside tower
    const gx = t.radius + 24;
    const gy = -34;
    const gw = 11;
    const gh = 68;
    ctx.fillStyle = 'rgba(12, 8, 24, 0.85)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeRect(gx, gy, gw, gh);

    const fillH = (t.gauge / 100) * (gh - 2);
    ctx.fillStyle = t.stun > 0 ? '#ff5d8f' : state.harmonyRatio > 0.75 ? '#57e6ff' : '#a875ff';
    ctx.fillRect(gx + 1, gy + gh - 1 - fillH, gw - 2, fillH);

    // Label
    ctx.fillStyle = '#d7cbff';
    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Tower ${t.label} (${Math.round(t.gauge)}%)`, 0, t.radius + 28);

    ctx.restore();
  }

  function drawShards() {
    for (const s of state.shards) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      const glow = 0.75 + Math.sin(s.pulse) * 0.25;
      ctx.shadowColor = '#ff5d8f';
      ctx.shadowBlur = 14 * glow;

      ctx.fillStyle = '#ff5d8f';
      ctx.strokeStyle = '#ffd1e0';
      ctx.lineWidth = 1.5;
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

  function render() {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }

    drawBackground();
    drawConduits();
    drawWindCompass();

    for (const t of state.towers) {
      drawTower(t);
    }

    drawChuteBar(state.chuteAPos, state.chuteA, '#ffbe5c', 'Amber Chute');
    drawChuteBar(state.chuteBPos, state.chuteB, '#57e6ff', 'Cyan Chute');
    drawValve();
    drawShards();
    drawParticles();

    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255, 93, 143, ${state.flash * 0.35})`;
      ctx.fillRect(0, 0, state.width, state.height);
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

  // Pointer interactions
  function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'playing') return;
    const p = getPointerPos(e);

    // Click shard to dampen/shatter
    for (let i = state.shards.length - 1; i >= 0; i--) {
      const s = state.shards[i];
      if (Math.hypot(p.x - s.x, p.y - s.y) < s.r + 16) {
        state.shards.splice(i, 1);
        state.score += 25;
        spawnBurst(s.x, s.y, '#ffd289', 14);
        return;
      }
    }

    // Drag central valve
    if (Math.hypot(p.x - state.valvePos.x, p.y - state.valvePos.y) <= state.valvePos.r + 14) {
      state.draggingValve = true;
      return;
    }

    // Select & drag tower rotor
    for (const t of state.towers) {
      if (Math.hypot(p.x - t.x, p.y - t.y) <= t.radius + 20) {
        state.selectedTower = t.id;
        state.draggingTower = t.id;
        t.rotorAngle = Math.atan2(p.y - t.y, p.x - t.x);
        return;
      }
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (state.mode !== 'playing') return;
    const p = getPointerPos(e);

    if (state.draggingTower >= 0) {
      const t = state.towers[state.draggingTower];
      if (t) t.rotorAngle = Math.atan2(p.y - t.y, p.x - t.x);
    } else if (state.draggingValve) {
      state.valveSplit = clamp(0.5 + (p.x - state.valvePos.x) / 140, 0.08, 0.92);
    }
  });

  window.addEventListener('pointerup', () => {
    state.draggingTower = -1;
    state.draggingValve = false;
  });

  // Keyboard interactions
  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    state.keys.add(e.code);

    if (state.mode !== 'playing') {
      if (e.code === 'Enter' || e.code === 'Space') startGame();
      return;
    }

    if (e.code === 'Digit1') state.selectedTower = 0;
    if (e.code === 'Digit2') state.selectedTower = 1;
    if (e.code === 'Digit3') state.selectedTower = 2;
    if (e.code === 'Digit4') state.selectedTower = 3;
    if (e.code === 'Space') {
      // Toggle valve bias toward whichever chute is lower
      state.valveSplit = state.chuteA <= state.chuteB ? 0.25 : 0.75;
    }
  });

  window.addEventListener('keyup', (e) => {
    state.keys.delete(e.code);
  });

  window.addEventListener('resize', resize);
  startBtn.addEventListener('click', startGame);
  retryBtn.addEventListener('click', startGame);
  restartHudBtn.addEventListener('click', startGame);

  // Initialize
  bestBanner.textContent = `Best Score: ${state.best}`;
  resize();
  requestAnimationFrame(loop);
})();
