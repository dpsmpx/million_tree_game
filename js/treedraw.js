/* treedraw.js: рисование древа. Берёт из сетки только узлы в кадре, пачками по цвету.
   Далёкий план рисует текстура плотности (её строит treeview.js), узлы и рёбра включаются при приближении. */
(function (global) {
  'use strict';
  const DT = global.DT;
  const TAU = Math.PI * 2;
  const hexRGB = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const RGB = DT.TREES.map(t => hexRGB(t.color));
  const css = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  const lighten = (c, f) => [Math.round(c[0] + (255 - c[0]) * f), Math.round(c[1] + (255 - c[1]) * f), Math.round(c[2] + (255 - c[2]) * f)];
  const STY = RGB.map(c => ({
    locked: css(c, 0.30), frontier: css(c, 0.55), owned: css(lighten(c, 0.35), 1), ring: css(c, 0.9),
    edgeOwned: css(lighten(c, 0.1), 0.85), mid: css(c, 0.8),
  }));
  const RAD = [4.6, 6.6, 9];                 // радиус узла в мировых единицах: обычный, особый, ключевой

  // мягкое свечение для купленных узлов
  const glowSprites = [];
  function glow(s) {
    if (glowSprites[s]) return glowSprites[s];
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32), c = RGB[s];
    gr.addColorStop(0, css(c, 0.75)); gr.addColorStop(0.35, css(c, 0.22)); gr.addColorStop(1, css(c, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (glowSprites[s] = cv);
  }

  // значки характеристик: (WORK, CARRY, SPEED, GOLD, TAP, DISC, AUTO, OFFL, CRIT)
  function icon(ctx, stat, x, y, r, col) {
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = Math.max(1, r * 0.2); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    switch (stat) {
      case 0: ctx.arc(x, y - r * 0.4, r * 0.28, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(x, y + r * 0.75, r * 0.55, Math.PI, TAU); ctx.stroke(); break;
      case 1: ctx.moveTo(x - r * 0.45, y + r * 0.5); ctx.lineTo(x + r * 0.45, y + r * 0.5); ctx.lineTo(x + r * 0.35, y - r * 0.15); ctx.lineTo(x - r * 0.35, y - r * 0.15); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - r * 0.2, y - r * 0.15); ctx.lineTo(x, y - r * 0.55); ctx.lineTo(x + r * 0.2, y - r * 0.15); ctx.stroke(); break;
      case 2: ctx.moveTo(x - r * 0.5, y - r * 0.45); ctx.lineTo(x - r * 0.05, y); ctx.lineTo(x - r * 0.5, y + r * 0.45);
        ctx.moveTo(x + r * 0.05, y - r * 0.45); ctx.lineTo(x + r * 0.5, y); ctx.lineTo(x + r * 0.05, y + r * 0.45); ctx.stroke(); break;
      case 3: ctx.arc(x, y, r * 0.5, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y - r * 0.25); ctx.lineTo(x, y + r * 0.25); ctx.stroke(); break;
      case 4: ctx.moveTo(x - r * 0.5, y + r * 0.5); ctx.lineTo(x + r * 0.15, y - r * 0.15); ctx.stroke(); ctx.beginPath(); ctx.rect(x - r * 0.05, y - r * 0.6, r * 0.6, r * 0.38); ctx.fill(); break;
      case 5: ctx.moveTo(x - r * 0.4, y + r * 0.45); ctx.lineTo(x + r * 0.4, y - r * 0.45); ctx.stroke(); ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.14, 0, TAU); ctx.arc(x + r * 0.3, y + r * 0.3, r * 0.14, 0, TAU); ctx.fill(); break;
      case 6: ctx.arc(x, y, r * 0.38, 0, TAU); ctx.stroke(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; ctx.moveTo(x + Math.cos(a) * r * 0.38, y + Math.sin(a) * r * 0.38); ctx.lineTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); } ctx.stroke(); break;
      case 7: ctx.arc(x, y, r * 0.5, 0.6, TAU - 0.6); ctx.arc(x + r * 0.2, y, r * 0.4, TAU - 1.0, 1.0, true); ctx.fill(); break;
      case 8: ctx.moveTo(x, y - r * 0.6); ctx.lineTo(x + r * 0.15, y - r * 0.15); ctx.lineTo(x + r * 0.6, y); ctx.lineTo(x + r * 0.15, y + r * 0.15); ctx.lineTo(x, y + r * 0.6);
        ctx.lineTo(x - r * 0.15, y + r * 0.15); ctx.lineTo(x - r * 0.6, y); ctx.lineTo(x - r * 0.15, y - r * 0.15); ctx.closePath(); ctx.fill(); break;
    }
  }

  // объёмный узел: круг, шестигранник (особый) или звезда (ключевой)
  const gems = {};
  function gem(st, s, cl) {
    const k = st * 15 + s * 3 + cl; if (gems[k]) return gems[k];
    const cv = document.createElement('canvas'); cv.width = cv.height = 96;
    const g = cv.getContext('2d'), c = RGB[s], dark = f => css(c.map(x => Math.round(x * f)), 1);
    const shape = r => {
      g.beginPath();
      if (cl === 0) g.arc(48, 48, r, 0, TAU);
      else for (let i = 0, n = cl === 1 ? 6 : 16; i < n; i++) { const a = i * TAU / n - TAU / 4, q = cl === 2 && i % 2 ? r * 0.8 : r * (cl === 2 ? 1.08 : 1.04); g.lineTo(48 + Math.cos(a) * q, 48 + Math.sin(a) * q); }
      g.closePath();
    };
    shape(43); g.fillStyle = cl === 2 ? '#ffe39a' : st === 2 ? css(lighten(c, 0.6), 1) : dark(st ? 0.8 : 0.4); g.fill();
    const gr = g.createRadialGradient(36, 34, 3, 48, 48, 40);
    gr.addColorStop(0, st === 2 ? '#fff' : st ? dark(0.55) : dark(0.28));
    gr.addColorStop(st === 2 ? 0.45 : 0.9, st === 2 ? css(lighten(c, 0.3), 1) : st ? '#151b45' : '#10142f');
    gr.addColorStop(1, st === 2 ? dark(0.75) : '#0d1130');
    shape(35); g.fillStyle = gr; g.fill();
    return (gems[k] = cv);
  }
  function branches(ctx, a, bend) {
    if (!a.length) return;
    ctx.beginPath();
    for (let q = 0; q < a.length; q += 4) {
      const x = a[q], y = a[q + 1], X = a[q + 2], Y = a[q + 3];
      ctx.moveTo(x, y);
      if (bend) ctx.quadraticCurveTo((x + X) / 2 - (Y - y) * 0.18, (y + Y) / 2 + (X - x) * 0.18, X, Y); else ctx.lineTo(X, Y);
    }
    ctx.stroke();
  }
  // метки очереди: пунктирный путь до купленных узлов и номер цели
  function marks(v, list) {
    const { ctx, cam, cw, ch, W, game, time } = v;
    const sx = i => (W.x[i] - cam.x) * cam.z + cw / 2, sy = i => (W.y[i] - cam.y) * cam.z + ch / 2;
    let n = 0;
    for (const t of list) {
      if (game.owned[t]) continue;
      ctx.setLineDash([7, 5]); ctx.lineDashOffset = -time * 18; ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx(t), sy(t));
      for (let i = t; i > 0 && !game.owned[i];) { i = W.parent[i]; ctx.lineTo(sx(i), sy(i)); }
      ctx.stroke(); ctx.setLineDash([]);
      const x = sx(t), y = sy(t) - 16 - Math.sin(time * 3 + n) * 2;
      ctx.fillStyle = '#ffd466'; ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill();
      ctx.fillStyle = '#231a05'; ctx.font = '800 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(++n, x, y + 1);
    }
    ctx.textBaseline = 'alphabetic';
  }

  const nodeB = Array.from({ length: 45 }, () => []);          // [состояние][дерево][класс] → x,y,x,y...
  const edgeOwned = Array.from({ length: 5 }, () => []);
  let edgeFront = [], edgeBuy = [], edgeFaint = [];
  const frontList = [];                                        // видимые узлы границы: x, y, r, affordable, i
  const iconList = [];                                         // x, y, r, характеристика, состояние, дерево

  // настройки качества (их подкручивает treeview по скорости кадров)
  const tune = { skipLocked: 22000, edgesBelow: 40000, faint: true, round: true, glowOwned: 2500 };

  function drawNodes(v) {
    const { ctx, cam, cw, ch, W, game, time } = v;
    const z = cam.z, owned = game.owned, par = W.parent, X = W.x, Y = W.y, cls = W.cls, sec = W.sector, gold = game.S.gold;
    const est = cw * ch / (Math.PI * W.C * W.C * z * z);
    const skipLocked = est > tune.skipLocked, withEdges = z >= 0.3 && est < tune.edgesBelow;
    const hw = cw / 2 / z, hh = ch / 2 / z, m = 24 / z + 12;
    const x0 = cam.x - hw - m, x1 = cam.x + hw + m, y0 = cam.y - hh - m, y1 = cam.y + hh + m;
    const cx0 = Math.max(0, Math.floor((x0 - W.ox) / W.CELL)), cx1 = Math.min(W.GW - 1, Math.floor((x1 - W.ox) / W.CELL));
    const cy0 = Math.max(0, Math.floor((y0 - W.oy) / W.CELL)), cy1 = Math.min(W.GW - 1, Math.floor((y1 - W.oy) / W.CELL));
    for (const b of nodeB) b.length = 0;
    for (const b of edgeOwned) b.length = 0;
    edgeFront.length = 0; edgeBuy.length = 0; edgeFaint.length = 0; frontList.length = 0; iconList.length = 0;
    const factor = game.d.factor, halfW = cw / 2, halfH = ch / 2;
    let budget = 70000, ownedDrawn = 0;
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const c = cy * W.GW + cx;
        for (let k = W.cellStart[c], e = W.cellStart[c + 1]; k < e; k++) {
          const i = W.cellItems[k];
          if (i === 0) continue;
          const px = X[i], py = Y[i];
          if (px < x0 || px > x1 || py < y0 || py > y1) continue;
          const o = owned[i], p = par[i], po = owned[p];
          const st = o ? 2 : po ? 1 : 0, cl = cls[i];
          if (st === 0 && skipLocked && cl === 0) continue;
          if (--budget < 0) break;
          const sx = (px - cam.x) * z + halfW, sy = (py - cam.y) * z + halfH, s = sec[i];
          nodeB[(st * 5 + s) * 3 + cl].push(sx, sy);
          if (o) ownedDrawn++;
          let aff = false;
          if (st === 1) { aff = gold >= game.staticCost(i) * factor; frontList.push(sx, sy, RAD[cl] * z, aff ? 1 : 0, i); }
          if (z >= 1.5 && st > 0) iconList.push(sx, sy, RAD[cl] * z, W.stat[i], st, s);
          if (withEdges) {
            const ax = (X[p] - cam.x) * z + halfW, ay = (Y[p] - cam.y) * z + halfH;
            const arr = st === 2 ? edgeOwned[s] : st === 1 ? (aff ? edgeBuy : edgeFront) : edgeFaint;
            if (st > 0 || (tune.faint && !skipLocked)) arr.push(ax, ay, sx, sy);
          }
        }
      }
    }
    ctx.lineCap = tune.round && z >= 0.7 ? 'round' : 'butt';
    // рёбра
    if (withEdges) {
      const lw = Math.max(0.7, 1.1 * z);
      const bend = z >= 0.9 && est < 5000;
      ctx.lineWidth = Math.max(0.5, 0.9 * z); ctx.strokeStyle = 'rgba(160,170,230,0.14)'; branches(ctx, edgeFaint, bend);
      ctx.lineWidth = lw * 1.3; ctx.strokeStyle = 'rgba(210,220,255,0.34)'; branches(ctx, edgeFront, bend);
      ctx.strokeStyle = 'rgba(255,210,100,0.85)'; branches(ctx, edgeBuy, bend);
      for (let s = 0; s < 5; s++) {   // купленная ветвь: кора, свет и бегущий «сок»
        ctx.strokeStyle = css(RGB[s], 0.45); ctx.lineWidth = Math.max(1.5, 4.2 * z); branches(ctx, edgeOwned[s], bend);
        ctx.strokeStyle = STY[s].edgeOwned; ctx.lineWidth = Math.max(1, 1.8 * z); branches(ctx, edgeOwned[s], bend);
        if (bend) { ctx.setLineDash([2 * z, 12 * z]); ctx.lineDashOffset = -time * 14 * z; ctx.strokeStyle = '#fff'; branches(ctx, edgeOwned[s], bend); ctx.setLineDash([]); }
      }
    }
    // свечение купленных
    if (v.glow > 0 && ownedDrawn < tune.glowOwned) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = v.glow;
      for (let s = 0; s < 5; s++) for (let cl = 0; cl < 3; cl++) {
        const b = nodeB[(2 * 5 + s) * 3 + cl]; if (!b.length) continue;
        const g = RAD[cl] * z * 4.2, spr = glow(s);
        for (let q = 0; q < b.length; q += 2) ctx.drawImage(spr, b[q] - g, b[q + 1] - g, g * 2, g * 2);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    // узлы
    for (let st = 0; st < 3; st++) for (let s = 0; s < 5; s++) for (let cl = 0; cl < 3; cl++) {
      const b = nodeB[(st * 5 + s) * 3 + cl]; if (!b.length) continue;
      const r = Math.max(st === 2 ? 1.2 : 0.9, RAD[cl] * z);
      if (r >= 4 && b.length < 5000) {
        const g = r * 1.12, img = gem(st, s, cl);
        for (let q = 0; q < b.length; q += 2) ctx.drawImage(img, b[q] - g, b[q + 1] - g, g * 2, g * 2);
      } else {
        ctx.fillStyle = st === 2 ? STY[s].owned : st === 1 ? STY[s].frontier : STY[s].locked;
        ctx.beginPath();
        for (let q = 0; q < b.length; q += 2) { ctx.moveTo(b[q] + r, b[q + 1]); ctx.arc(b[q], b[q + 1], r, 0, TAU); }
        ctx.fill();
      }
    }
    // кольца на узлах границы: золотое, если хватает денег
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    for (let q = 0; q < frontList.length; q += 5) {
      const sx = frontList[q], sy = frontList[q + 1], r = Math.max(2, frontList[q + 2]), aff = frontList[q + 3];
      ctx.beginPath(); ctx.arc(sx, sy, r + 2.5 + (aff ? pulse * 2.2 : 0), 0, TAU);
      ctx.strokeStyle = aff ? 'rgba(255,214,102,' + (0.65 + 0.35 * pulse) + ')' : 'rgba(210,220,255,0.35)';
      ctx.lineWidth = aff ? 2 : 1; ctx.stroke();
    }
    // значки характеристик при сильном приближении
    for (let q = 0; q < iconList.length; q += 6) {
      const r = iconList[q + 2]; if (r < 7) continue;
      icon(ctx, iconList[q + 3], iconList[q], iconList[q + 1], r * 0.95, iconList[q + 4] === 2 ? '#0d1230' : STY[iconList[q + 5]].mid);
    }
    return { frontList, est };
  }
  function strokeSegs(ctx, a) {
    if (!a.length) return;
    ctx.beginPath();
    for (let q = 0; q < a.length; q += 4) { ctx.moveTo(a[q], a[q + 1]); ctx.lineTo(a[q + 2], a[q + 3]); }
    ctx.stroke();
  }

  DT.treeDraw = { marks, drawNodes, icon, STY, RGB, RAD, glow, tune };
})(typeof window !== 'undefined' ? window : globalThis);
