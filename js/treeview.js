/* treeview.js: вид на древо. Камера, жесты, выбор узла, текстура плотности для далёкого плана, миникарта. */
(function (global) {
  'use strict';
  const DT = global.DT;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function createTreeView(canvas, game) {
    const ctx = canvas.getContext('2d');
    const W = game.W;
    const Rw = W.R + 60, TEX = 1024, TS = TEX / (2 * Rw);
    let cw = 300, ch = 400, dpr = 1;
    const cam = { x: 0, y: 0, z: 2.2 };
    const view = { ctx, cw, ch, cam, W, game, time: 0 };
    const api = { onSelect: null, onTap: null };
    let fly = null, sel = -1, time = 0, pulses = [], mm = null, bgGrad = null;
    const vel = { x: 0, y: 0 };
    const ZMAX = 7;
    const zMin = () => Math.min(cw, ch) / (2 * (W.R + 500));

    // ---------- текстура плотности: весь миллион узлов в виде светящегося облака ----------
    const tex = document.createElement('canvas'); tex.width = tex.height = TEX;
    const tctx = tex.getContext('2d');
    const img = tctx.createImageData(TEX, TEX);
    const acc = new Float32Array(TEX * TEX * 3);
    const W_LOCKED = 0.28, W_OWNED = 1.25, CLSW = [1, 1.6, 2.6];
    // узел раскладывается по четырём ближайшим текселям (билинейно): без «дыр» там, где в тексель не попало ни одного узла
    let lastX0 = 0, lastY0 = 0;
    function addNode(i, w) {
      const fx = (W.x[i] + Rw) * TS - 0.5, fy = (W.y[i] + Rw) * TS - 0.5;
      let x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      if (x0 < 0) x0 = 0; else if (x0 > TEX - 2) x0 = TEX - 2;
      if (y0 < 0) y0 = 0; else if (y0 > TEX - 2) y0 = TEX - 2;
      const c = DT.treeDraw.RGB[W.sector[i]], k = w * CLSW[W.cls[i]] / 255;
      const r = c[0] * k, g = c[1] * k, b = c[2] * k, t = (y0 * TEX + x0) * 3, ts = TEX * 3;
      const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      acc[t] += r * w00; acc[t + 1] += g * w00; acc[t + 2] += b * w00;
      acc[t + 3] += r * w10; acc[t + 4] += g * w10; acc[t + 5] += b * w10;
      acc[t + ts] += r * w01; acc[t + ts + 1] += g * w01; acc[t + ts + 2] += b * w01;
      acc[t + ts + 3] += r * w11; acc[t + ts + 4] += g * w11; acc[t + ts + 5] += b * w11;
      lastX0 = x0; lastY0 = y0;
    }
    function writeTexel(t) {
      const d = img.data, o = t * 4, a = t * 3;
      d[o] = 255 * (1 - Math.exp(-1.15 * acc[a])); d[o + 1] = 255 * (1 - Math.exp(-1.15 * acc[a + 1])); d[o + 2] = 255 * (1 - Math.exp(-1.15 * acc[a + 2])); d[o + 3] = 255;
    }
    function rebuildTexture() {
      acc.fill(0);
      const owned = game.owned;
      for (let i = 1; i < W.N; i++) addNode(i, owned[i] ? W_OWNED : W_LOCKED);
      for (let t = 0; t < TEX * TEX; t++) writeTexel(t);
      tctx.putImageData(img, 0, 0);
    }
    function onBought(i) {
      addNode(i, W_OWNED - W_LOCKED);
      const t = lastY0 * TEX + lastX0;
      writeTexel(t); writeTexel(t + 1); writeTexel(t + TEX); writeTexel(t + TEX + 1);
      tctx.putImageData(img, 0, 0, lastX0, lastY0, 2, 2);
      if (pulses.length < 30) pulses.push({ x: W.x[i], y: W.y[i], age: 0, s: W.sector[i] });
    }

    // ---------- камера ----------
    const toWX = sx => (sx - cw / 2) / cam.z + cam.x, toWY = sy => (sy - ch / 2) / cam.z + cam.y;
    function clampCam() {
      cam.z = clamp(cam.z, zMin(), ZMAX);
      const lim = W.R + 300, d = Math.hypot(cam.x, cam.y);
      if (d > lim) { cam.x *= lim / d; cam.y *= lim / d; }
    }
    function zoomAt(sx, sy, f) {
      const wx = toWX(sx), wy = toWY(sy);
      cam.z = clamp(cam.z * f, zMin(), ZMAX);
      cam.x = wx - (sx - cw / 2) / cam.z; cam.y = wy - (sy - ch / 2) / cam.z;
      clampCam();
    }
    function flyTo(x, y, z) { fly = { x, y, z: z == null ? cam.z : clamp(z, zMin(), ZMAX) }; vel.x = vel.y = 0; }
    function focusNode(i, z) { flyTo(W.x[i], W.y[i], z); }
    function select(i) { sel = i; if (api.onSelect) api.onSelect(i); }

    // ---------- жесты ----------
    const ptrs = new Map();
    let pinch = null, down = null, panning = false, lastT = 0;
    const local = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    canvas.addEventListener('pointerdown', e => {
      try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* ничего */ }
      const p = local(e); ptrs.set(e.pointerId, p);
      fly = null; vel.x = vel.y = 0;
      if (ptrs.size === 1) { down = { x: p.x, y: p.y, t: performance.now(), id: e.pointerId }; panning = false; lastT = performance.now(); }
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; down = null; panning = false; }
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return;
      const p = local(e), prev = ptrs.get(e.pointerId);
      if (ptrs.size === 1) {
        if (!panning && down && Math.hypot(p.x - down.x, p.y - down.y) > 7) panning = true;
        if (panning) {
          const dx = p.x - prev.x, dy = p.y - prev.y, now = performance.now(), dtm = Math.max(1, now - lastT);
          cam.x -= dx / cam.z; cam.y -= dy / cam.z; clampCam();
          vel.x = 0.6 * vel.x + 0.4 * dx / dtm * 1000; vel.y = 0.6 * vel.y + 0.4 * dy / dtm * 1000; lastT = now;
        }
      } else if (ptrs.size === 2 && pinch) {
        ptrs.set(e.pointerId, p);
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        const wx = toWX(pinch.cx), wy = toWY(pinch.cy);
        cam.z = clamp(cam.z * d / pinch.d, zMin(), ZMAX);
        cam.x = wx - (cx - cw / 2) / cam.z; cam.y = wy - (cy - ch / 2) / cam.z;
        pinch.d = d; pinch.cx = cx; pinch.cy = cy; clampCam();
      }
      ptrs.set(e.pointerId, p);
    });
    function up(e) {
      if (!ptrs.delete(e.pointerId)) return;
      if (ptrs.size < 2) pinch = null;
      if (down && down.id === e.pointerId) {
        if (!panning && performance.now() - down.t < 700) onTap(down.x, down.y);
        down = null;
      }
      if (ptrs.size === 1) { panning = true; vel.x = vel.y = 0; lastT = performance.now(); }
      if (ptrs.size === 0) { panning = false; if (performance.now() - lastT > 90) vel.x = vel.y = 0; }
    }
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => {
      e.preventDefault(); fly = null;
      const p = local(e), dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(p.x, p.y, Math.exp(-dy * 0.0016));
    }, { passive: false });

    function pick(wx, wy, rad) {
      if (Math.hypot(wx, wy) < Math.max(12, rad * 0.8)) return 0;
      const cx0 = Math.floor((wx - rad - W.ox) / W.CELL), cx1 = Math.floor((wx + rad - W.ox) / W.CELL);
      const cy0 = Math.floor((wy - rad - W.oy) / W.CELL), cy1 = Math.floor((wy + rad - W.oy) / W.CELL);
      let best = -1, bd = rad * rad;
      for (let cy = Math.max(0, cy0); cy <= Math.min(W.GW - 1, cy1); cy++) for (let cx = Math.max(0, cx0); cx <= Math.min(W.GW - 1, cx1); cx++) {
        const c = cy * W.GW + cx;
        for (let k = W.cellStart[c]; k < W.cellStart[c + 1]; k++) {
          const i = W.cellItems[k]; if (i === 0) continue;
          const dx = W.x[i] - wx, dy = W.y[i] - wy, d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = i; }
        }
      }
      return best;
    }
    function onTap(px, py) {
      if (mm && Math.hypot(px - mm.cx, py - mm.cy) <= mm.r) { flyTo((px - mm.cx) / mm.s, (py - mm.cy) / mm.s, cam.z); return; }
      const rad = Math.max(6, 16 / cam.z);
      const i = cam.z >= 0.17 ? pick(toWX(px), toWY(py), rad) : -1;
      if (api.onTap) api.onTap(i);
      select(i);
    }

    // ---------- рисование ----------
    function bg() {
      if (!bgGrad) { bgGrad = ctx.createRadialGradient(cw / 2, ch * 0.45, 0, cw / 2, ch * 0.45, Math.max(cw, ch) * 0.75); bgGrad.addColorStop(0, '#111845'); bgGrad.addColorStop(1, '#05071a'); }
      ctx.fillStyle = bgGrad; ctx.fillRect(0, 0, cw, ch);
      const ox = -cam.x * cam.z * 0.05, oy = -cam.y * cam.z * 0.05;
      ctx.fillStyle = 'rgba(190,205,255,0.5)';
      for (let k = 0; k < 90; k++) {
        const h = DT.gen.hash(k, 5), x = (((h & 1023) / 1024 * cw + ox) % cw + cw) % cw, y = ((((h >>> 10) & 1023) / 1024 * ch + oy) % ch + ch) % ch;
        const s = 0.6 + ((h >>> 20) & 3) * 0.4;
        ctx.globalAlpha = 0.25 + ((h >>> 22) & 7) / 14; ctx.fillRect(x, y, s, s);
      }
      ctx.globalAlpha = 1;
    }
    function wedges(z) {
      if (z > 0.3) return;
      const a = clamp((0.3 - z) / 0.12, 0, 1), cx = (0 - cam.x) * z + cw / 2, cy = (0 - cam.y) * z + ch / 2;
      ctx.save(); ctx.globalAlpha = 0.16 * a; ctx.strokeStyle = '#c8d2ff'; ctx.lineWidth = 1; ctx.setLineDash([4, 6]);
      for (let b = 0; b < 5; b++) {
        const an = TAU * (0.65 + 0.2 * b);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(an) * W.R * z, cy + Math.sin(an) * W.R * z); ctx.stroke();
      }
      ctx.restore();
      if (z < 0.14) {
        ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const la = clamp((0.14 - z) / 0.05, 0, 1);
        for (let s = 0; s < 5; s++) {
          const an = TAU * (0.75 + 0.2 * s), rr = W.R * 0.58 * z, x = cx + Math.cos(an) * rr, y = cy + Math.sin(an) * rr;
          ctx.globalAlpha = la * 0.95; ctx.fillStyle = DT.TREES[s].color; ctx.font = '800 15px Unbounded, Nunito, sans-serif';
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,7,26,0.8)'; const name = DT.tr ? DT.tr(DT.TREES[s].name) : DT.TREES[s].name; ctx.strokeText(name, x, y); ctx.fillText(name, x, y);
          ctx.font = '700 12px Nunito, sans-serif'; ctx.fillStyle = '#dfe5ff';
          const raw = DT.fmtInt(game.S.bySector[s]) + ' из ' + DT.fmtInt(DT.N / 5);
          const t = DT.tr ? DT.tr(raw) : raw;
          ctx.strokeText(t, x, y + 18); ctx.fillText(t, x, y + 18);
        }
        ctx.restore();
      }
    }
    function hub(z) {
      const x = (0 - cam.x) * z + cw / 2, y = (0 - cam.y) * z + ch / 2;
      if (x < -60 || y < -60 || x > cw + 60 || y > ch + 60) return;
      const r = Math.max(7, 8.5 * z), pulse = 0.5 + 0.5 * Math.sin(time * 2);
      const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 3.4);
      g.addColorStop(0, 'rgba(255,205,110,' + (0.55 + 0.15 * pulse) + ')'); g.addColorStop(1, 'rgba(255,205,110,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r * 3.4, y - r * 3.4, r * 6.8, r * 6.8);
      ctx.fillStyle = '#ffd466'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.stroke();
      ctx.fillStyle = '#3b2a12';   // домик
      ctx.beginPath(); ctx.moveTo(x - r * 0.55, y - r * 0.05); ctx.lineTo(x, y - r * 0.6); ctx.lineTo(x + r * 0.55, y - r * 0.05); ctx.closePath(); ctx.fill();
      ctx.fillRect(x - r * 0.38, y - r * 0.05, r * 0.76, r * 0.5);
      ctx.fillStyle = '#ffd466'; ctx.fillRect(x - r * 0.1, y + r * 0.12, r * 0.2, r * 0.33);
    }
    function selection(z) {
      if (sel < 0) return;
      const owned = game.owned, sx = (W.x[sel] - cam.x) * z + cw / 2, sy = (W.y[sel] - cam.y) * z + ch / 2;
      if (sel > 0 && !owned[sel]) {   // путь до ближайшего купленного узла
        ctx.beginPath(); ctx.moveTo(sx, sy);
        let v = sel;
        while (v > 0 && !owned[v]) { v = W.parent[v]; ctx.lineTo((W.x[v] - cam.x) * z + cw / 2, (W.y[v] - cam.y) * z + ch / 2); }
        ctx.strokeStyle = 'rgba(255,236,170,0.9)'; ctx.lineWidth = Math.max(2, 2.6 * z); ctx.setLineDash([6, 5]); ctx.lineDashOffset = -time * 24; ctx.stroke(); ctx.setLineDash([]);
      }
      const r = sel === 0 ? Math.max(7, 8.5 * z) : DT.treeDraw.RAD[W.cls[sel]] * z, pulse = 0.5 + 0.5 * Math.sin(time * 5);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(sx, sy, Math.max(5, r) + 6 + pulse * 2, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(sx, sy, Math.max(5, r) + 12 + pulse * 3, 0, TAU); ctx.stroke();
    }
    function pulseFx(dt) {
      for (const p of pulses) p.age += dt;
      pulses = pulses.filter(p => p.age < 0.8);
      for (const p of pulses) {
        const sx = (p.x - cam.x) * cam.z + cw / 2, sy = (p.y - cam.y) * cam.z + ch / 2, k = p.age / 0.8;
        ctx.strokeStyle = DT.TREES[p.s].color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 3 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(sx, sy, 6 + k * 46, 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function mini() {
      const r = Math.min(40, Math.min(cw, ch) * 0.13), cx = cw - r - 10, cy = r + 54;
      mm = { cx, cy, r, s: r / Rw };
      ctx.save();
      ctx.fillStyle = 'rgba(6,9,28,0.82)'; ctx.beginPath(); ctx.arc(cx, cy, r + 2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
      ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(tex, cx - r, cy - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over';
      const hw = cw / 2 / cam.z * mm.s, hh = ch / 2 / cam.z * mm.s, mx = cx + cam.x * mm.s, my = cy + cam.y * mm.s;
      ctx.strokeStyle = '#ffd466'; ctx.lineWidth = 1.5;
      ctx.strokeRect(mx - Math.max(hw, 2), my - Math.max(hh, 2), Math.max(hw, 2) * 2, Math.max(hh, 2) * 2);
      ctx.restore();
      ctx.strokeStyle = 'rgba(210,220,255,0.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, r + 2, 0, TAU); ctx.stroke();
    }

    function draw(now, dt) {
      dt = Math.min(dt, 0.1); time += dt; view.time = time; view.cw = cw; view.ch = ch;
      if (fly) {
        const k = 1 - Math.exp(-dt * 6.5);
        cam.x += (fly.x - cam.x) * k; cam.y += (fly.y - cam.y) * k; cam.z *= Math.pow(fly.z / cam.z, k);
        if (Math.abs(fly.x - cam.x) * cam.z < 0.6 && Math.abs(fly.y - cam.y) * cam.z < 0.6 && Math.abs(Math.log(fly.z / cam.z)) < 0.004) fly = null;
        clampCam();
      } else if (ptrs.size === 0 && (vel.x || vel.y)) {
        cam.x -= vel.x * dt / cam.z; cam.y -= vel.y * dt / cam.z;
        const f = Math.exp(-dt * 4.2); vel.x *= f; vel.y *= f;
        if (Math.hypot(vel.x, vel.y) < 8) vel.x = vel.y = 0;
        clampCam();
      }
      const z = cam.z;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bg();
      // свечение купленных: на среднем плане его даёт текстура, вблизи отдельные спрайты узлов (плавный переход между ними)
      const ta = z <= 0.5 ? 1 : z < 1.1 ? 1 - (z - 0.5) / 0.6 * 0.65 : z < 1.8 ? 0.35 * (1 - (z - 1.1) / 0.7) : 0;
      view.glow = z <= 1.3 ? 0 : z >= 1.9 ? 1 : (z - 1.3) / 0.6;
      if (ta > 0) {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ta; ctx.imageSmoothingEnabled = true;
        ctx.drawImage(tex, (-Rw - cam.x) * z + cw / 2, (-Rw - cam.y) * z + ch / 2, 2 * Rw * z, 2 * Rw * z);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      wedges(z);
      if (z >= 0.17) DT.treeDraw.drawNodes(view);
      if (api.queue) DT.treeDraw.marks(view, api.queue());
      hub(z); selection(z); pulseFx(dt); mini();
    }

    function resize(w, h, ratio) {
      cw = Math.max(50, w); ch = Math.max(50, h); dpr = ratio || 1;
      canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
      bgGrad = null; view.cw = cw; view.ch = ch; clampCam();
    }

    // дескрипторы копируем целиком, иначе геттеры (sel, zoom, busy, moving) превратились бы в застывшие значения
    Object.defineProperties(api, Object.getOwnPropertyDescriptors({
      resize, draw, select, flyTo, focusNode, rebuildTexture, onBought,
      get sel() { return sel; }, get zoom() { return cam.z; }, cam, pick,
      flyHome() { select(-1); flyTo(0, 0, 2.2); },
      zoomBy(f) { zoomAt(cw / 2, ch / 2, f); },
      flyBest() { const i = game.best(); if (i >= 0) { focusNode(i, Math.max(cam.z, 1.8)); select(i); } },
      flyTree(s) {
        const i = game.bestIn(s);
        if (i >= 0) { focusNode(i, 1.6); select(i); }
        else { const an = TAU * (0.75 + 0.2 * s); flyTo(Math.cos(an) * W.R * 0.5, Math.sin(an) * W.R * 0.5, 0.25); }
      },
      get moving() { return !!fly || ptrs.size > 0 || vel.x !== 0 || vel.y !== 0; },
      get busy() { return !!fly || ptrs.size > 0 || vel.x !== 0 || vel.y !== 0 || pulses.length > 0; },
    }));
    resize(cw, ch, 1);
    return api;
  }

  DT.createTreeView = createTreeView;
})(typeof window !== 'undefined' ? window : globalThis);
