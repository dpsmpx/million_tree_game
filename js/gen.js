/* gen.js: процедурное древо на 1 000 000 узлов.
   Узлы лежат на спирали Ферма (золотой угол), поэтому ложатся ровно, без наложений.
   Родитель узла i выбирается среди ближайших «внутренних» соседей i − F (F — число Фибоначчи),
   получается настоящее дерево: у каждого узла один родитель с меньшим номером, корень — деревня (узел 0). */
(function (global) {
  'use strict';
  const DT = global.DT;
  const { N, SECTORS, THEME, ST } = DT;

  const C = 10;                               // масштаб спирали
  const R = C * Math.sqrt(N);                 // радиус диска, около 10 000
  const GA = 2.399963229728653;               // золотой угол
  const GU = 0.3819660112501051;              // GA / 2π
  const CELL = 160;                           // сетка для поиска узлов на экране

  const FIB = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584, 4181, 6765, 10946,
    17711, 28657, 46368, 75025, 121393, 196418, 317811, 514229, 832040];
  const NEAR_W = [0.55, 0.30, 0.15];          // вероятности выбора 1-го, 2-го, 3-го ближайшего соседа

  function hash(i, s) {
    let h = (i ^ Math.imul(s, 0x9E3779B1)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B);
    h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function rnd(i, s) { return hash(i, s) / 4294967296; }

  // Сектор (дерево) по углу: первое дерево смотрит вверх, дальше по часовой стрелке
  function sectorOf(i) {
    const u = (i * GU) % 1;
    return Math.floor(((((u - 0.65) % 1) + 1) % 1) * SECTORS);
  }

  // Накопленные веса характеристик по деревьям
  const CUM = THEME.map(w => { let a = 0; return w.map(v => (a += v)); });
  function pickStat(sec, r) {
    const c = CUM[sec];
    for (let k = 0; k < c.length; k++) if (r < c[k]) return k;
    for (let k = c.length - 1; k >= 0; k--) if (THEME[sec][k] > 0) return k;
    return 0;
  }

  const tick = () => new Promise(r => setTimeout(r, 0));

  async function build(onProgress) {
    const x = new Float32Array(N), y = new Float32Array(N);
    const sector = new Uint8Array(N), cls = new Uint8Array(N), stat = new Uint8Array(N);
    const parent = new Int32Array(N), depth = new Uint16Array(N);
    parent[0] = -1;

    // 1) положения и сектора
    for (let i = 0; i < N; i++) {
      const r = C * Math.sqrt(i), a = i * GA;
      x[i] = r * Math.cos(a); y[i] = r * Math.sin(a);
      sector[i] = sectorOf(i);
    }
    if (onProgress) onProgress(0.15);
    await tick();

    // 2) родители, глубина, класс и характеристика узла
    const cd = new Float64Array(3), ci = new Int32Array(3), pick = new Int32Array(3);
    let kLo = 0, kHi = 0;
    const CH = 100000;
    for (let i = 1; i < N; i++) {
      const s = Math.sqrt(i), fmin = 0.35 * s - 1, fmax = 3.4 * s + 2;
      while (kLo < FIB.length - 1 && FIB[kLo] < fmin) kLo++;
      while (kHi + 1 < FIB.length && FIB[kHi + 1] <= fmax) kHi++;
      const xi = x[i], yi = y[i];
      let n = 0;
      for (let k = kLo; k <= kHi; k++) {
        const f = FIB[k];
        if (f > i) break;
        const j = i - f, dx = xi - x[j], dy = yi - y[j], d = dx * dx + dy * dy;
        let p = n < 3 ? n : 3;
        if (p === 3 && d >= cd[2]) continue;
        if (p === 3) p = 2;
        while (p > 0 && cd[p - 1] > d) { cd[p] = cd[p - 1]; ci[p] = ci[p - 1]; p--; }
        cd[p] = d; ci[p] = j;
        if (n < 3) n++;
      }
      // кандидаты из своего дерева, иначе любые
      let m = 0;
      for (let t = 0; t < n; t++) if (sector[ci[t]] === sector[i]) pick[m++] = t;
      if (m === 0) for (let t = 0; t < n; t++) pick[m++] = t;
      let tot = 0;
      for (let q = 0; q < m; q++) tot += NEAR_W[pick[q]];
      let u = rnd(i, 3) * tot, ch = pick[m - 1];
      for (let q = 0; q < m; q++) { u -= NEAR_W[pick[q]]; if (u < 0) { ch = pick[q]; break; } }
      const par = ci[ch];
      parent[i] = par;
      depth[i] = depth[par] + 1;

      const uc = rnd(i, 11);
      cls[i] = i <= 40 ? 0 : uc < 0.003 ? 2 : uc < 0.05 ? 1 : 0;   // рядом с деревней только обычные узлы
      let st = pickStat(sector[i], rnd(i, 17));
      if (i <= 60) {            // в начале игры не даём «офлайн» и «автопокупку»
        let t = 1;
        while ((st === ST.OFFL || st === ST.AUTO) && t < 8) st = pickStat(sector[i], rnd(i, 17 + t++));
        if (st === ST.OFFL || st === ST.AUTO) st = THEME[sector[i]].findIndex(v => v > 0);
      }
      stat[i] = st;

      if (i % CH === 0) { if (onProgress) onProgress(0.15 + 0.6 * i / N); await tick(); }
    }
    cls[0] = 3;

    // 3) дети каждого узла (CSR)
    const childStart = new Int32Array(N + 1), childList = new Int32Array(N - 1);
    for (let i = 1; i < N; i++) childStart[parent[i] + 1]++;
    for (let i = 0; i < N; i++) childStart[i + 1] += childStart[i];
    const fill = childStart.slice(0, N);
    for (let i = 1; i < N; i++) childList[fill[parent[i]]++] = i;
    if (onProgress) onProgress(0.85);
    await tick();

    // 4) сетка для быстрого поиска узлов в видимой области (CSR)
    const ox = -R - CELL, oy = -R - CELL, GW = Math.ceil((2 * R + 2 * CELL) / CELL) + 1;
    const cellStart = new Int32Array(GW * GW + 1), cellItems = new Int32Array(N);
    const cellIdx = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      const c = Math.floor((y[i] - oy) / CELL) * GW + Math.floor((x[i] - ox) / CELL);
      cellIdx[i] = c; cellStart[c + 1]++;
    }
    for (let c = 0; c < GW * GW; c++) cellStart[c + 1] += cellStart[c];
    const cf = cellStart.slice(0, GW * GW);
    for (let i = 0; i < N; i++) cellItems[cf[cellIdx[i]]++] = i;
    if (onProgress) onProgress(1);

    let maxDepth = 0;
    for (let i = 0; i < N; i++) if (depth[i] > maxDepth) maxDepth = depth[i];

    return { N, R, C, CELL, GW, ox, oy, x, y, sector, cls, stat, parent, depth, maxDepth,
      childStart, childList, cellStart, cellItems };
  }

  DT.gen = { build, hash, rnd, sectorOf, C, R, CELL };
})(typeof window !== 'undefined' ? window : globalThis);
