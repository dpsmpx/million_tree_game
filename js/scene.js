/* scene.js: деревня на закате. Человечки носят золото из рудника в деревню.
   Только рисование: экономика считается в game.js, здесь всё косметика (число человечков = min(рабочие, лимит)). */
(function (global) {
  'use strict';
  const DT = global.DT;
  const { ECON, fmt, fmtRate } = DT;

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  // принимает '#rrggbb' и 'rgb(r,g,b)' (результат mix можно снова смешивать)
  const hex = h => h.charCodeAt(0) === 35
    ? [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
    : h.slice(h.indexOf('(') + 1, -1).split(',').map(Number);
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return 'rgb(' + Math.round(lerp(A[0], B[0], t)) + ',' + Math.round(lerp(A[1], B[1], t)) + ',' + Math.round(lerp(A[2], B[2], t)) + ')'; };

  // Небо по фазе суток 0..1: закат, сумерки, ночь, рассвет, день
  const SKY = [
    { t: 0.00, top: '#2d2a6e', bot: '#ff8a5c' },   // закат
    { t: 0.16, top: '#14153d', bot: '#7a4a8e' },   // сумерки
    { t: 0.32, top: '#070b1f', bot: '#1a2a5e' },   // ночь
    { t: 0.62, top: '#0a1030', bot: '#223a74' },   // глубокая ночь
    { t: 0.76, top: '#3b3f86', bot: '#f2a07b' },   // рассвет
    { t: 0.88, top: '#4f9bdc', bot: '#cfe9ff' },   // день
    { t: 1.00, top: '#2d2a6e', bot: '#ff8a5c' },   // снова закат
  ];
  function sky(ph) {
    let k = 1;
    while (k < SKY.length - 1 && ph > SKY[k].t) k++;
    const a = SKY[k - 1], b = SKY[k], f = clamp((ph - a.t) / (b.t - a.t), 0, 1);
    return { top: mix(a.top, b.top, f), bot: mix(a.bot, b.bot, f) };
  }
  // насколько темно: закат 0.05, сумерки 0.55, ночь 1, рассвет 0.35, день 0
  const NIGHT = [[0, 0.05], [0.16, 0.55], [0.32, 1], [0.62, 1], [0.76, 0.35], [0.88, 0], [1, 0.05]];
  function nightness(ph) {
    let k = 1;
    while (k < NIGHT.length - 1 && ph > NIGHT[k][0]) k++;
    const a = NIGHT[k - 1], b = NIGHT[k];
    return lerp(a[1], b[1], clamp((ph - a[0]) / (b[0] - a[0]), 0, 1));
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function seeded(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

  const SHIRTS = ['#e8604c', '#4cc9a8', '#f2c14e', '#5b8def', '#c678dd', '#f08fc0', '#8bd450', '#ff9f43'];
  const HATS = ['#6b3f2a', '#3a3f6b', '#7a2e3b', '#2f5d50', '#8a6a2f'];

  function createScene(canvas, game) {
    const ctx = canvas.getContext('2d');
    let VW = 300, cam = 0, W = 300, H = 200, dpr = 1, u = 1, groundY = 140, baseX = 50, mineX = 250;
    let agents = [], popups = [], parts = [], T = 0, popGold = 0, popT = 0, shake = 0, baseGlow = 0, mineGlow = 0;
    let rnd = seeded(7), stars = [], pines = [], hills = [];

    function layout() {
      u = H / 300;
      groundY = H * 0.66;
      baseX = VW * 0.17; mineX = VW * 0.82;
      const r = seeded(11);
      stars = Array.from({ length: 70 }, () => ({ x: r() * W, y: r() * groundY * 0.8, s: 0.4 + r() * 1.2, p: r() * TAU }));
      pines = Array.from({ length: 36 }, (_, k) => ({ x: (k + 0.3 + r() * 0.4) / 36 * W, s: 0.7 + r() * 0.8, z: r() < 0.5 ? 0 : 1 }));
      hills = [0, 1, 2].map(k => ({ amp: [0.10, 0.07, 0.04][k] * H, base: groundY - [0.20, 0.08, 0.02][k] * H, f1: [2.1, 3.3, 4.6][k], f2: [5.3, 7.1, 9.7][k], ph: [0.6, 2.1, 4.4][k] }));
    }
    function resize(w, h, ratio) {
      VW = Math.max(50, w); W = Math.max(1500, VW * 3); H = Math.max(50, h); dpr = ratio || 1;
      canvas.width = Math.round(VW * dpr); canvas.height = Math.round(H * dpr);
      layout();
    }

    // ---------- человечки ----------
    const target = () => clamp(Math.floor(game.d.workers + 1e-9), 1, Math.min(140, Math.floor(W * H / 2400)));
    const walkT = () => clamp(ECON.WALK / game.d.speed, 0.75, 3.2);
    function newAgent(spread) {
      const lane = rnd();
      const a = { lane, shirt: SHIRTS[Math.floor(rnd() * SHIRTS.length)], hat: HATS[Math.floor(rnd() * HATS.length)], j: 0.9 + rnd() * 0.25,
        ph: 'toMine', p: 0, step: rnd() * TAU, hold: 0, x: baseX, wob: rnd() * TAU, dx: rnd() - 0.5 };
      if (spread) { const r = rnd(); a.ph = r < 0.4 ? 'toMine' : r < 0.55 ? 'dig' : 'toBase'; a.p = rnd(); }
      return a;
    }
    const laneY = lane => groundY + H * (0.07 + 0.19 * lane);
    function agentX(a) {
      const x0 = baseX + 40 * u + a.lane * 10 * u + a.dx * 16 * u, x1 = mineX - 34 * u - (1 - a.lane) * 12 * u + a.dx * 26 * u;
      return a.ph === 'toMine' ? lerp(x0, x1, a.p) : a.ph === 'toBase' ? lerp(x1, x0, a.p) : a.ph === 'dig' ? x1 : x0;
    }
    function updateAgents(dt) {
      const want = target();
      while (agents.length < want) { const a = newAgent(agents.length < 3 && T < 1 ? false : T > 1); agents.push(a); if (T > 1) burst(baseX + 40 * u, laneY(a.lane) - 10 * u, '#ffe08a', 6); }
      if (agents.length > want) agents.length = want;
      const wt = walkT(), gather = Math.max(0.9, ECON.GATHER * 0.7);
      for (const a of agents) {
        a.step += dt * (6 + 6 / wt);
        if (a.ph === 'toMine') { a.p += dt / (wt * a.j); if (a.p >= 1) { a.p = 0; a.ph = 'dig'; a.hold = 0; } }
        else if (a.ph === 'dig') {
          a.hold += dt;
          if (((a.hold * 3 + a.wob) % 1) < dt * 3) { burst(agentX(a) + 12 * u, laneY(a.lane) - 6 * u, '#ffd35a', 2); mineGlow = 1; }
          if (a.hold >= gather * a.j) { a.ph = 'toBase'; a.p = 0; }
        }
        else if (a.ph === 'toBase') { a.p += dt / (wt * a.j); if (a.p >= 1) { a.p = 0; a.ph = 'drop'; a.hold = 0; deposit(a); } }
        else { a.hold += dt; if (a.hold > 0.25) { a.ph = 'toMine'; a.p = 0; } }
      }
    }
    function deposit(a) {
      baseGlow = 1;
      // одна всплывающая надпись не чаще раза в ~0.6 с: сумма золота, накопленная с прошлой
      if (popT >= 0.6 && popGold > 0 && popups.length < 6) {
        popups.push({ x: baseX + 20 * u + rnd() * 70 * u, y: groundY + H * 0.04, text: '+' + fmtRate(popGold), age: 0, life: 1.2, color: '#ffe08a', size: 11 * u + 3 });
        popGold = 0; popT = 0;
      }
      burst(baseX + 40 * u, laneY(a.lane) - 14 * u, '#ffd35a', 3);
    }
    function burst(x, y, color, n) {
      for (let k = 0; k < n && parts.length < 260; k++) parts.push({ x, y, vx: (rnd() - 0.5) * 60 * u, vy: -(20 + rnd() * 50) * u, age: 0, life: 0.5 + rnd() * 0.5, color, s: (0.8 + rnd() * 1.2) * Math.max(0.8, u) });
    }

    // ---------- ввод ----------
    function tap(px, py) {
      px += cam;
      const r = game.tap();
      shake = 1; mineGlow = 1;
      popups.push({ x: px, y: py - 10 * u, text: (r.crit ? '!! +' : '+') + fmtRate(r.v), age: 0, life: r.crit ? 1.4 : 0.9, color: r.crit ? '#ff9a5c' : '#fff3c4', size: (r.crit ? 19 : 14) * Math.max(u, 0.8) + 2 });
      burst(px, py, r.crit ? '#ff9a5c' : '#ffd35a', r.crit ? 14 : 6);
      return r;
    }

    // ---------- рисование ----------
    function drawSky(ph, night) {
      const c = sky(ph), g = ctx.createLinearGradient(0, 0, 0, groundY);
      g.addColorStop(0, c.top); g.addColorStop(1, c.bot);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, groundY + 2);
      if (night > 0.05) {
        for (const s of stars) {
          ctx.globalAlpha = night * (0.5 + 0.5 * Math.sin(T * 1.5 + s.p));
          ctx.fillStyle = '#fff'; ctx.fillRect(s.x, s.y, s.s, s.s);
        }
        ctx.globalAlpha = 1;
      }
      // солнце и луна идут по дуге
      const body = (x, y, r, col, glow) => {
        const g2 = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 4);
        g2.addColorStop(0, glow); g2.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x, y, r * 4, 0, TAU); ctx.fill();
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      };
      if (ph < 0.06 || ph > 0.78) {   // солнце: рассвет, день и закат (игра начинается, когда оно ещё над холмами)
        const f = ph > 0.78 ? (ph - 0.78) / 0.28 : (ph + 0.22) / 0.28;
        body(lerp(W * 0.1, W * 0.9, f), groundY - (0.05 + Math.sin(f * Math.PI) * 0.46) * H, 13 * u + 3, '#ffe9a8', 'rgba(255,190,110,0.55)');
      }
      if (night > 0.35) {
        const f = clamp((ph - 0.18) / 0.5, 0, 1);
        ctx.globalAlpha = clamp((night - 0.35) / 0.4, 0, 1);
        body(lerp(W * 0.8, W * 0.2, f), groundY - Math.sin(f * Math.PI) * H * 0.38 - H * 0.04, 8 * u + 2, '#f4f1ff', 'rgba(170,190,255,0.35)');
        ctx.globalAlpha = 1;
      }
    }
    function drawHills(ph, night) {
      const c = sky(ph);
      hills.forEach((h, k) => {
        ctx.beginPath(); ctx.moveTo(0, groundY + 2);
        for (let x = 0; x <= W + 8; x += 8) {
          const y = h.base - (Math.sin(x / W * h.f1 * 3 + h.ph) * 0.6 + Math.sin(x / W * h.f2 * 3 + h.ph * 2) * 0.4) * h.amp;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W + 8, groundY + 2); ctx.closePath();
        const dark = mix(c.bot, '#0b1030', 0.55 + k * 0.15 + night * 0.15);
        ctx.fillStyle = dark; ctx.fill();
      });
    }
    function drawGround(ph, night) {
      const g = ctx.createLinearGradient(0, groundY, 0, H);
      g.addColorStop(0, mix('#3d6b4f', '#16304a', 0.35 + night * 0.5));
      g.addColorStop(1, mix('#1f4034', '#0b1830', 0.45 + night * 0.5));
      ctx.fillStyle = g; ctx.fillRect(0, groundY, W, H - groundY);
      // тропа между деревней и рудником
      const y0 = groundY + H * 0.12, y1 = groundY + H * 0.2;
      ctx.beginPath(); ctx.moveTo(baseX + 20 * u, y0); ctx.quadraticCurveTo(W * 0.5, y0 - 8 * u, mineX - 20 * u, y0 + 2 * u);
      ctx.lineTo(mineX - 10 * u, y1 + 6 * u); ctx.quadraticCurveTo(W * 0.5, y1 + 14 * u, baseX + 20 * u, y1 + 10 * u); ctx.closePath();
      ctx.fillStyle = mix('#8a6a47', '#2a2a48', 0.25 + night * 0.55); ctx.globalAlpha = 0.7; ctx.fill(); ctx.globalAlpha = 1;
    }
    function drawPine(x, y, s, night) {
      const h = 46 * u * s, w = 18 * u * s;
      ctx.fillStyle = '#3a2a22'; ctx.fillRect(x - 1.6 * u * s, y - 6 * u * s, 3.2 * u * s, 6 * u * s);
      for (let k = 0; k < 3; k++) {
        const yy = y - 6 * u * s - k * h * 0.26;
        ctx.beginPath(); ctx.moveTo(x, yy - h * 0.42); ctx.lineTo(x + w * (1 - k * 0.22) / 2, yy); ctx.lineTo(x - w * (1 - k * 0.22) / 2, yy); ctx.closePath();
        ctx.fillStyle = mix('#2c6b4a', '#0d2a36', 0.3 + night * 0.55 + k * 0.05); ctx.fill();
      }
    }
    function drawHouse(x, y, s, night, lit) {
      const w = 46 * u * s, h = 30 * u * s;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 1, w * 0.62, 4 * u, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = mix('#d9b48a', '#4a4a78', 0.25 + night * 0.5); ctx.fillRect(x - w / 2, y - h, w, h);
      ctx.beginPath(); ctx.moveTo(x - w * 0.62, y - h); ctx.lineTo(x, y - h - 24 * u * s); ctx.lineTo(x + w * 0.62, y - h); ctx.closePath();
      ctx.fillStyle = mix('#b5483c', '#47325f', 0.2 + night * 0.5); ctx.fill();
      ctx.fillStyle = mix('#8f352d', '#2e2347', 0.2 + night * 0.5); ctx.fillRect(x + w * 0.22, y - h - 22 * u * s, 6 * u * s, 14 * u * s);
      const win = (wx, wy) => {
        ctx.fillStyle = lit ? '#ffd36e' : '#3a3f6b'; rr(ctx, wx, wy, 8 * u * s, 8 * u * s, 1.5 * u); ctx.fill();
        if (lit && night > 0.2) { const g = ctx.createRadialGradient(wx + 4 * u * s, wy + 4 * u * s, 1, wx + 4 * u * s, wy + 4 * u * s, 26 * u * s); g.addColorStop(0, 'rgba(255,200,100,' + 0.5 * night + ')'); g.addColorStop(1, 'rgba(255,200,100,0)'); ctx.fillStyle = g; ctx.fillRect(wx - 26 * u * s, wy - 26 * u * s, 60 * u * s, 60 * u * s); }
      };
      win(x - w * 0.38, y - h * 0.72); win(x + w * 0.12, y - h * 0.72);
      ctx.fillStyle = '#4a2f24'; rr(ctx, x - 5 * u * s, y - 15 * u * s, 10 * u * s, 15 * u * s, 2 * u); ctx.fill();
    }
    function drawChest(x, y, night) {
      const s = 1 + baseGlow * 0.12;
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.fillStyle = '#6d4426'; rr(ctx, -9 * u, -10 * u, 18 * u, 10 * u, 2 * u); ctx.fill();
      ctx.fillStyle = '#8a5a30'; rr(ctx, -9 * u, -15 * u, 18 * u, 7 * u, 3 * u); ctx.fill();
      ctx.fillStyle = '#ffd35a'; ctx.fillRect(-1.5 * u, -11 * u, 3 * u, 4 * u);
      if (baseGlow > 0) { const g = ctx.createRadialGradient(0, -12 * u, 1, 0, -12 * u, 24 * u); g.addColorStop(0, 'rgba(255,220,120,' + 0.7 * baseGlow + ')'); g.addColorStop(1, 'rgba(255,220,120,0)'); ctx.fillStyle = g; ctx.fillRect(-30 * u, -40 * u, 60 * u, 50 * u); }
      ctx.restore(); void night;
    }
    function drawMine(x, y, night) {
      const sh = Math.sin(T * 60) * shake * 1.6 * u;
      ctx.save(); ctx.translate(x + sh, y);
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(0, 2, 48 * u, 6 * u, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-46 * u, 0); ctx.lineTo(-34 * u, -34 * u); ctx.lineTo(-12 * u, -52 * u); ctx.lineTo(14 * u, -46 * u); ctx.lineTo(36 * u, -26 * u); ctx.lineTo(48 * u, 0); ctx.closePath();
      ctx.fillStyle = mix('#6f6a86', '#2b2c4d', 0.25 + night * 0.5); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-12 * u, -52 * u); ctx.lineTo(14 * u, -46 * u); ctx.lineTo(36 * u, -26 * u); ctx.lineTo(8 * u, -30 * u); ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fill();
      ctx.fillStyle = '#17142a'; ctx.beginPath(); ctx.moveTo(-12 * u, 0); ctx.lineTo(-12 * u, -20 * u); ctx.quadraticCurveTo(0, -30 * u, 12 * u, -20 * u); ctx.lineTo(12 * u, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(-13 * u, 0); ctx.lineTo(-13 * u, -21 * u); ctx.quadraticCurveTo(0, -32 * u, 13 * u, -21 * u); ctx.lineTo(13 * u, 0); ctx.stroke();
      // золотые кристаллы
      const gl = 0.55 + mineGlow * 0.45 + Math.sin(T * 2.2) * 0.08;
      const cr = [[-30, -6, 7, 16], [-24, -12, 5, 12], [26, -8, 8, 18], [32, -4, 5, 11], [20, -30, 5, 11], [-22, -34, 4, 9]];
      for (const [cx, cy, w, h] of cr) {
        ctx.beginPath(); ctx.moveTo(cx * u - w * u / 2, cy * u); ctx.lineTo(cx * u, cy * u - h * u); ctx.lineTo(cx * u + w * u / 2, cy * u); ctx.closePath();
        ctx.fillStyle = mix('#ffd35a', '#ffb02e', 0.5); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.moveTo(cx * u - w * u / 2, cy * u); ctx.lineTo(cx * u, cy * u - h * u); ctx.lineTo(cx * u - w * u / 6, cy * u); ctx.closePath(); ctx.fill();
        const g = ctx.createRadialGradient(cx * u, cy * u - h * u * 0.4, 1, cx * u, cy * u - h * u * 0.4, 22 * u);
        g.addColorStop(0, 'rgba(255,208,90,' + 0.45 * gl + ')'); g.addColorStop(1, 'rgba(255,208,90,0)');
        ctx.fillStyle = g; ctx.fillRect(cx * u - 24 * u, cy * u - 28 * u, 48 * u, 48 * u);
      }
      // фонарь
      ctx.fillStyle = '#ffd36e'; ctx.fillRect(-19 * u, -26 * u, 3 * u, 5 * u);
      ctx.restore();
    }
    function limb(x1, y1, x2, y2, bend, w, col) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2 + bend, (y1 + y2) / 2, x2, y2); ctx.stroke();
    }
    const dot = (x, y, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
    function drawPerson(a) {
      const x = agentX(a), y = laneY(a.lane), s = u * (1.05 + a.lane * 0.5);
      const dir = a.ph === 'toBase' || a.ph === 'drop' ? -1 : 1, moving = a.ph === 'toMine' || a.ph === 'toBase';
      const sw = moving ? Math.sin(a.step) : 0, bob = moving ? Math.abs(Math.cos(a.step)) * 1.2 * s : 0;
      const hip = y - 9 * s - bob, sh = y - 17 * s - bob, head = y - 22.5 * s - bob;
      ctx.lineCap = 'round';
      dot(x, y, 0, '#000'); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y, 7 * s, 2 * s, 0, 0, TAU); ctx.fill();
      for (const k of [-1, 1]) {   // ноги с коленями и ботинки
        const fx = x + k * sw * 4 * s, fy = y - Math.max(0, k * Math.cos(a.step)) * (moving ? 2.5 * s : 0);
        limb(x + k * 1.5 * s, hip, fx, fy - s, dir * 2 * s, 2.8 * s, k < 0 ? '#1d2247' : '#303a70');
        ctx.fillStyle = '#4a2c1a'; rr(ctx, fx - 2 * s + dir * s, fy - 2 * s, 4.2 * s, 2.4 * s, s); ctx.fill();
      }
      limb(x - 2 * s, sh + s, x - dir * sw * 4 * s - 3 * s, hip + s, -2 * s, 2.2 * s, a.hat);
      if (a.ph === 'toBase' || a.ph === 'drop') { dot(x - dir * 5.5 * s, sh + 2 * s, 4.8 * s, '#8b5d33'); dot(x - dir * 5.5 * s, sh - 2 * s, 2 * s, '#ffd35a'); }
      ctx.fillStyle = a.shirt; rr(ctx, x - 4.5 * s, sh - s, 9 * s, 10.5 * s, 3.5 * s); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x - (dir > 0 ? 4.5 : -1.5) * s, sh + s, 3 * s, 8 * s);
      ctx.fillStyle = '#3b2618'; ctx.fillRect(x - 4.5 * s, hip - s, 9 * s, 1.6 * s);
      const hit = Math.sin(a.hold * 14 + a.wob);
      const hx = a.ph === 'dig' ? x + dir * (5 + hit * 4) * s : x + dir * (3 - sw * 4) * s;
      const hy = a.ph === 'dig' ? sh - Math.max(0, -hit) * 7 * s + 2 * s : hip;
      limb(x + 2 * s, sh + s, hx, hy, 2 * s, 2.4 * s, a.shirt); dot(hx, hy, 1.5 * s, '#f3c9a0');
      if (a.ph === 'dig') { limb(hx, hy, hx + dir * 6 * s, hy - 6 * s, 0, 1.5 * s, '#7a5230'); limb(hx + dir * 3 * s, hy - 9 * s, hx + dir * 9 * s, hy - 3 * s, dir * 3 * s, 2 * s, '#d5d9e6'); }
      dot(x, head, 4.6 * s, '#f3c9a0'); dot(x + dir * 1.6 * s, head, 0.7 * s, '#22182a'); dot(x + dir * 3.6 * s, head, 0.6 * s, '#22182a');
      dot(x + dir * 2.4 * s, head + 2 * s, 0.9 * s, '#e98a7a');
      ctx.fillStyle = a.hat; ctx.beginPath(); ctx.arc(x, head - s, 4.9 * s, Math.PI, TAU); ctx.fill();
      rr(ctx, x - 5 * s + dir * 1.5 * s, head - 2 * s, 10 * s, 1.8 * s, s); ctx.fill();
    }

    const drawTown = night => DT.drawTown && DT.drawTown(ctx, { u, VW, W, H, gy: groundY, night, T, cam, lv: game.S.b || [] });

    function draw(dt) {
      dt = Math.min(dt, 0.1); T += dt;
      shake = Math.max(0, shake - dt * 4); mineGlow = Math.max(0, mineGlow - dt * 2.5); baseGlow = Math.max(0, baseGlow - dt * 3);
      popGold += game.d.income * (game.S.mult ? game.S.mult() : 1) * dt; popT += dt;
      updateAgents(dt);
      for (const p of parts) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 140 * u * dt; }
      parts = parts.filter(p => p.age < p.life);
      for (const p of popups) p.age += dt;
      popups = popups.filter(p => p.age < p.life);

      const ph = (0 + T / 240) % 1, night = nightness(ph);
      cam = Math.max(0, Math.min(W - VW, cam));
      ctx.setTransform(dpr, 0, 0, dpr, -cam * dpr, 0);
      drawSky(ph, night); drawHills(ph, night); drawGround(ph, night);
      for (const p of pines) if (p.z === 0) drawPine(p.x, groundY + 6 * u, p.s * 0.8, night);
      // дома: чем больше человечков, тем больше деревня
      const wk = game.d.workers, houses = wk >= 100 ? 5 : wk >= 40 ? 4 : wk >= 15 ? 3 : wk >= 5 ? 2 : 1;
      const hx = [baseX - 6 * u, baseX - 46 * u, baseX + 6 * u, baseX - 78 * u, baseX - 22 * u], hy = [groundY + H * 0.13, groundY + H * 0.08, groundY + H * 0.045, groundY + H * 0.13, groundY + H * 0.035];
      const order = [2, 4, 1, 3, 0].filter(k => k < houses);
      for (const k of order) drawHouse(hx[k], hy[k], k === 0 ? 1.15 : 0.85, night, k % 2 === 0 || night > 0.4);
      drawChest(baseX + 36 * u, groundY + H * 0.145, night);
      for (const p of pines) if (p.z === 1) drawPine(p.x, groundY + H * 0.3, p.s * 0.8, night);
      drawTown(night);
      drawMine(mineX, groundY + H * 0.12, night);
      const list = agents.slice().sort((a, b) => a.lane - b.lane);
      for (const a of list) drawPerson(a, T);
      // искры
      for (const p of parts) { ctx.globalAlpha = 1 - p.age / p.life; ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, p.s * 1.6, p.s * 1.6); }
      ctx.globalAlpha = 1;
      for (const p of popups) {
        const k = p.age / p.life;
        ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
        ctx.font = '800 ' + p.size + 'px Unbounded, Nunito, system-ui, sans-serif'; ctx.textAlign = 'center';
        const text = DT.tr ? DT.tr(p.text) : p.text;
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,12,40,0.7)'; ctx.strokeText(text, p.x, p.y - k * 30 * u);
        ctx.fillStyle = p.color; ctx.fillText(text, p.x, p.y - k * 30 * u);
      }
      ctx.globalAlpha = 1;
      // мягкая виньетка
      const vg = ctx.createRadialGradient(cam + VW / 2, H * 0.55, Math.min(VW, H) * 0.35, cam + VW / 2, H * 0.55, Math.max(VW, H) * 0.8);
      vg.addColorStop(0, 'rgba(5,8,24,0)'); vg.addColorStop(1, 'rgba(5,8,24,0.45)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    }

    resize(W, H, 1);
    return { resize, draw, tap, pan(dx) { cam += dx; }, get agents() { return agents.length; }, reset() { agents = []; popups = []; parts = []; } };
  }

  DT.createScene = createScene;
})(typeof window !== 'undefined' ? window : globalThis);
