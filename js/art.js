/* art.js: у каждого здания свой силуэт; облака, птицы, светлячки */
(function () {
  'use strict';
  const DT = window.DT, TAU = Math.PI * 2;
  DT.drawTown = (c, o) => {
    const { u, VW, W, H, gy, night, T, lv, cam } = o;
    const lit = night > 0.35 ? '#ffd975' : '#bfe3ff';
    const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const P = (col, ...p) => { c.fillStyle = col; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fill(); };
    const O = (x, y, r, col, a, b) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, a || 0, b || TAU); c.fill(); };
    // облака и птицы
    for (let i = 0; i < 6; i++) {
      const x = (i * 290 + T * (5 + i)) % (W + 120) - 60, y = H * (0.07 + (i % 3) * 0.09);
      c.globalAlpha = 0.5 - night * 0.3;
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x, y, 30 * u, 7 * u, 0, 0, TAU); c.ellipse(x + 8 * u, y - 6 * u, 16 * u, 9 * u, 0, 0, TAU); c.fill();
      c.globalAlpha = 1;
      if (night < 0.3) { const bx = (i * 170 + T * 25) % W, by = H * 0.22 + Math.sin(T + i) * 8, f = Math.sin(T * 8 + i) * 3 * u; c.strokeStyle = '#2a2450'; c.lineWidth = u; c.beginPath(); c.moveTo(bx - 5 * u, by - f); c.lineTo(bx, by); c.lineTo(bx + 5 * u, by - f); c.stroke(); }
    }
    // мощёная дорога
    for (let x = 0; x < W; x += 13 * u) { R(x, gy + H * 0.165 + (x % 3), 10 * u, 4 * u, 'rgba(230,205,165,.22)'); R(x + 6 * u, gy + H * 0.195, 9 * u, 4 * u, 'rgba(230,205,165,.16)'); }

    const house = (w, h, wall, roof) => {   // стены, тень, крыша, окна, дверь
      R(-w / 2, -h, w, h, wall); R(w * 0.22, -h, w * 0.28, h, 'rgba(0,0,0,.2)'); R(-w / 2, -4, w, 4, 'rgba(0,0,0,.35)');
      P(roof, -w * 0.62, -h, 0, -h - w * 0.36, w * 0.62, -h); P('rgba(0,0,0,.22)', 0, -h - w * 0.36, w * 0.62, -h, 0, -h);
      for (const x of [-w * 0.34, w * 0.16]) { R(x - 1, -h * 0.72 - 1, 11, 11, '#4a2f1d'); R(x, -h * 0.72, 9, 9, lit); R(x + 4, -h * 0.72, 1, 9, '#4a2f1d'); }
      R(-5, -15, 10, 15, '#4a2c1a'); O(2, -7, 1.2, '#ffd35a');
    };
    const smoke = (x, y) => { R(x - 3, y, 7, 14, '#6b4038'); for (let i = 0; i < 4; i++) { const k = (T * 0.4 + i / 4) % 1; c.globalAlpha = 0.45 * (1 - k); O(x + Math.sin(k * 5) * 5 + k * 10, y - k * 34, 3 + k * 7, '#e8e4f0'); } c.globalAlpha = 1; };
    const flag = (x, y, col) => { R(x, y - 16, 1.5, 16, '#ddd'); P(col, x + 1.5, y - 16, x + 15, y - 12 + Math.sin(T * 5 + x) * 2, x + 1.5, y - 8); };
    const ART = [
      () => { house(44, 30, '#b9845a', '#8c3b32'); smoke(14, -48); },
      () => { for (let i = 0; i < 7; i++) { R(24 + i * 6, -9, 2, 9, '#7d8c2f'); O(25 + i * 6, -10 - Math.sin(T * 2 + i), 2.5, '#f2cf5b'); } house(46, 30, '#b5473a', '#5c4636'); },
      () => { house(48, 32, '#d9b48f', '#a0522d'); smoke(-18, -52); O(0, -40, 6, '#e8a951'); },
      () => { house(46, 28, '#8a6a48', '#3f5a3a'); for (const [x, y] of [[32, -5], [42, -5], [37, -13]]) { O(x, y, 5, '#7a4f2c'); O(x, y, 2.5, '#d9a86c'); } },
      () => { R(-30, -28, 3, 28, '#6b4a30'); R(27, -28, 3, 28, '#6b4a30'); R(-27, -14, 54, 14, '#a8754a'); for (let i = 0; i < 6; i++) { P(i % 2 ? '#fff1d6' : '#e05548', -33 + i * 11, -28, -28 + i * 9, -42, -19 + i * 9, -42, -22 + i * 11, -28); O(-27.5 + i * 11, -28, 5.5, i % 2 ? '#fff1d6' : '#e05548', 0, Math.PI); } for (let i = 0; i < 5; i++) O(-20 + i * 10, -16, 4, ['#f2943c', '#8bd450', '#e8413c'][i % 3]); },
      () => { house(48, 30, '#6c6f86', '#38394d'); smoke(16, -52); c.globalAlpha = 0.6 + Math.sin(T * 9) * 0.3; O(-33, -10, 8, '#ff8a2a'); c.globalAlpha = 1; R(-42, -7, 17, 4, '#2b2c3a'); R(-37, -4, 7, 4, '#2b2c3a'); },
      () => { house(56, 34, '#d7c9a7', '#2f5d80'); O(0, -43, 7, '#fff8e0'); R(-0.5, -48, 1, 5, '#222'); R(0, -43.5, 4, 1, '#222'); flag(22, -44, '#4cc9f0'); },
      () => { R(-32, -5, 64, 5, '#b8b09a'); R(-28, -36, 56, 31, '#e6e0cf'); for (let x = -25; x < 26; x += 12) { R(x, -34, 5, 29, '#fffaf0'); R(x + 5, -34, 2, 29, '#a9a28c'); } R(-31, -40, 62, 5, '#b8b09a'); P('#557a62', -33, -40, 0, -57, 33, -40); O(0, -46, 4.5, '#ffd35a'); },
      () => { R(-42, -4, 84, 9, '#2f6f9e'); for (let i = 0; i < 6; i++) R(-38 + i * 14 + Math.sin(T * 2 + i) * 3, -1, 7, 1.5, '#9fd4f5'); const b = Math.sin(T * 1.6) * 2; P('#8a5634', -18, -12 + b, 28, -12 + b, 20, -2 + b, -10, -2 + b); R(4, -44 + b, 2, 32, '#5a3a24'); P('#fff3dd', 7, -43 + b, 27, -17 + b, 7, -17 + b); P('#e05548', 3, -40 + b, -14, -18 + b, 3, -18 + b); },
      () => { house(34, 34, '#8d86b8', '#3d2f70'); O(0, -38, 20, '#cfd3ea', Math.PI, TAU); c.save(); c.translate(0, -48); c.rotate(-0.6 + Math.sin(T * 0.3) * 0.3); R(0, -4, 26, 8, '#4a4d70'); R(23, -5, 5, 10, '#ffd35a'); c.restore(); },
      () => { for (const x of [-32, 32]) { R(x - 10, -54, 20, 54, '#8d93a3'); for (let i = -10; i < 10; i += 8) R(x + i, -60, 5, 6, '#8d93a3'); R(x - 2, -42, 4, 9, lit); flag(x, -60, '#c43d55'); } R(-24, -38, 48, 38, '#a9aebc'); for (let x = -24; x < 22; x += 11) R(x, -44, 7, 6, '#a9aebc'); R(-9, -20, 18, 20, '#4a2c1a'); O(0, -20, 9, '#4a2c1a', Math.PI, TAU); },
      () => { P('#7b54b0', -17, 0, -11, -68, 11, -68, 17, 0); P('#3b1f63', -20, -68, 0, -104, 20, -68); for (const y of [-54, -36]) O(0, y, 4, lit); R(-5, -13, 10, 13, '#2a1540'); for (let i = 0; i < 3; i++) { const a = T * 1.5 + i * TAU / 3, x = Math.cos(a) * 28, y = -70 + Math.sin(a) * 9; c.globalAlpha = 0.35; O(x, y, 7, '#c9a0ff'); c.globalAlpha = 1; O(x, y, 3, '#f0dcff'); } }];
    const next = lv.findIndex(n => !n);
    ART.forEach((art, i) => {
      const n = lv[i] || 0, k = Math.floor(i / 2), front = i % 2;
      const x = front ? VW * 0.12 + k * 130 * u : VW * 0.34 + k * 112 * u, y = gy + H * (front ? 0.31 : 0.055);
      if (!n) {   // стройплощадка следующего здания
        if (i === next) { c.save(); c.translate(x, y); c.scale(u, u); R(-22, -3, 44, 3, '#9c7b55'); R(-1, -20, 2, 20, '#6b4a30'); R(-11, -28, 22, 12, '#d9b77c'); c.fillStyle = '#4a2c1a'; c.font = 'bold 10px system-ui'; c.textAlign = 'center'; c.fillText('+', 0, -19); c.restore(); }
        return;
      }
      const s = u * (front ? 0.95 : 0.78) * (1 + Math.min(0.3, Math.log10(n) * 0.18));
      c.save(); c.translate(x, y); c.scale(s, s);
      c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, 1, 36, 6, 0, 0, TAU); c.fill();
      art();
      O(27, -3, 8, '#1f2247'); c.fillStyle = '#ffe08a'; c.font = 'bold 8px system-ui'; c.textAlign = 'center'; c.fillText(n > 99 ? '99+' : n, 27, 0);
      c.restore();
    });
    // фонари и ночные светлячки
    for (let x = VW * 0.56; x < W; x += 210 * u) { const y = gy + H * 0.16; R(x, y - 30 * u, 2 * u, 30 * u, '#2a2c48'); c.globalAlpha = night * 0.25; O(x + u, y - 31 * u, 17 * u, '#ffd975'); c.globalAlpha = 1; O(x + u, y - 31 * u, 3.5 * u, night > 0.35 ? '#ffe9a8' : '#8a8da8'); }
    if (night > 0.4) for (let i = 0; i < 24; i++) { c.globalAlpha = 0.5 + 0.5 * Math.sin(T * 3 + i); O((i * 67 + Math.sin(T * 0.5 + i) * 18) % W, gy + H * 0.08 + (i * 29 % 70) * u, 1.3 * u, '#e6ff8a'); }
    c.globalAlpha = 1;
    // стрелки «можно листать»
    for (const [show, x, d] of [[cam > 4, cam + 10, -1], [cam < W - VW - 4, cam + VW - 10, 1]]) if (show) { c.globalAlpha = 0.6; P('#fff', x - d * 4, H * 0.42 - 9, x + d * 4, H * 0.42, x - d * 4, H * 0.42 + 9); c.globalAlpha = 1; }
  };
})();
