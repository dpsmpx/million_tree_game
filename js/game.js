/* game.js: состояние, экономика, покупка узлов, автопокупка, сохранение. Без DOM. */
(function (global) {
  'use strict';
  const DT = global.DT;
  const { N, ECON, ST, BASE, STAT_WORTH, STAT_COUNT, NAMES, CLS_LABEL } = DT;
  const SAVE_VERSION = 1;

  function createGame(W) {
    const owned = new Uint8Array(N);
    const pool = new Float64Array(STAT_COUNT);
    const bySector = [0, 0, 0, 0, 0];
    const S = {
      gold: ECON.START_GOLD, total: ECON.START_GOLD, n: 0, taps: 0, play: 0,
      autoOn: true, autoAcc: 0, sound: true, savedAt: Date.now(), owned, pool, bySector,
    };
    const d = {};            // производные величины
    let factor = 1;          // общий множитель цены: рост за покупки / скидка

    // цены по глубине
    const dcost = new Float64Array(W.maxDepth + 2);
    for (let k = 0; k < dcost.length; k++) dcost[k] = ECON.COST0 * (1 + ECON.DEPTH_COST * k);

    const boost = new Float64Array(W.maxDepth + 2);
    for (let k = 0; k < boost.length; k++) boost[k] = 1 + ECON.EARLY_A * Math.exp(-k / ECON.EARLY_K);

    const staticCost = i => dcost[W.depth[i]] * ECON.CLS_COST[W.cls[i]];
    const power = i => ECON.CLS_POWER[W.cls[i]] * (1 + W.depth[i] * ECON.DEPTH_POWER) * boost[W.depth[i]];
    const value = i => BASE[W.stat[i]] * power(i);

    function derive() {
      const p = pool;
      d.workers = ECON.W0 + p[ST.WORK];
      d.carry = 1 + p[ST.CARRY];
      d.speed = 1 + p[ST.SPEED];
      d.goldMult = 1 + p[ST.GOLD];
      d.trip = 2 * ECON.WALK / d.speed + ECON.GATHER;
      d.income = d.workers * d.carry * d.goldMult / d.trip;
      d.tapShare = Math.min(1, 0.25 + 0.0075 * p[ST.TAP]);          // доля секунды дохода за один удар
      d.tap = (1 + p[ST.TAP]) + d.income * d.tapShare;
      d.crit = Math.min(ECON.CRIT_CAP, p[ST.CRIT]);
      d.disc = 1 + p[ST.DISC];
      d.auto = p[ST.AUTO] + (S.n >= ECON.AUTO_UNLOCK ? ECON.AUTO0 : 0);
      d.offlineH = Math.min(ECON.OFFLINE_MAX_H, ECON.OFFLINE_BASE_H + p[ST.OFFL]);
      if (S.mod) S.mod(d);
      factor = DT.costScale(S.n) / d.disc;
      d.factor = factor;
    }

    const costOf = i => Math.min(ECON.MAX_COST, staticCost(i) * factor);

    // ---------- граница древа: по очереди на каждое дерево, приоритет по выгоде ----------
    // порядок: чем дешевле цена относительно пользы узла, тем он «лучше»
    const key = i => staticCost(i) / (STAT_WORTH[W.stat[i]] * power(i));
    const less = (a, b) => { const ka = key(a), kb = key(b); return ka < kb || (ka === kb && a < b); };
    function makeHeap(cap) {
      const h = new Int32Array(cap + 2); let hs = 0;
      function push(i) {
        let k = ++hs; h[k] = i;
        while (k > 1 && less(h[k], h[k >> 1])) { const t = h[k]; h[k] = h[k >> 1]; h[k >> 1] = t; k >>= 1; }
      }
      function pop() {
        const top = h[1]; h[1] = h[hs--];
        let k = 1;
        for (;;) {
          let m = k; const l = k << 1, r = l + 1;
          if (l <= hs && less(h[l], h[m])) m = l;
          if (r <= hs && less(h[r], h[m])) m = r;
          if (m === k) break;
          const t = h[k]; h[k] = h[m]; h[m] = t; k = m;
        }
        return top;
      }
      return { push, top() { while (hs > 0 && owned[h[1]]) pop(); return hs > 0 ? h[1] : -1; }, clear() { hs = 0; } };
    }
    const secCount = [0, 0, 0, 0, 0];
    for (let i = 1; i < N; i++) secCount[W.sector[i]]++;
    const heaps = secCount.map(c => makeHeap(c));
    // Какой узел «лучший» сейчас: берём дерево, которое сильнее всего отстало от своей доли покупок
    function best() {
      let bs = -1, bd = -Infinity;
      for (let s = 0; s < 5; s++) {
        if (heaps[s].top() < 0) continue;
        const deficit = ECON.TREE_QUOTA[s] * (S.n + 1) - bySector[s];
        if (deficit > bd) { bd = deficit; bs = s; }
      }
      return bs < 0 ? -1 : heaps[bs].top();
    }
    function rebuildFrontier() {
      for (const h of heaps) h.clear();
      for (let i = 1; i < N; i++) if (!owned[i] && owned[W.parent[i]]) heaps[W.sector[i]].push(i);
    }

    // ---------- покупка ----------
    function status(i) {
      if (!(i >= 0 && i < N) || i !== Math.floor(i)) return 'bad';
      if (owned[i]) return 'owned';
      if (!owned[W.parent[i]]) return 'locked';
      return S.gold >= costOf(i) ? 'ok' : 'poor';
    }
    function buy(i) {
      if (status(i) !== 'ok') return false;
      S.gold -= costOf(i);
      if (S.gold < 0) S.gold = 0;
      owned[i] = 1; S.n++; bySector[W.sector[i]]++;
      pool[W.stat[i]] += value(i);
      for (let k = W.childStart[i]; k < W.childStart[i + 1]; k++) { const c = W.childList[k]; heaps[W.sector[c]].push(c); }
      derive();
      if (api.onBuy) api.onBuy(i);
      return true;
    }
    function pathLength(i) {   // сколько узлов нужно купить, считая этот
      let k = 0, v = i;
      while (!owned[v]) { k++; v = W.parent[v]; }
      return k;
    }

    // ---------- время и клики ----------
    function update(dt) {
      if (!(dt > 0)) return 0;
      const g = d.income * dt;
      S.gold += g; S.total += g; S.play += dt;
      let bought = 0;
      if (S.autoOn && d.auto > 0) {
        S.autoAcc = Math.min(S.autoAcc + d.auto * dt, Math.max(1, d.auto * Math.max(dt, 0.25)));
        let budget = 200;
        while (S.autoAcc >= 1 && budget-- > 0) {
          const i = S.pick ? S.pick(best) : best();
          if (i < 0) break;
          if (S.gold < costOf(i)) { S.autoAcc = Math.min(S.autoAcc, 1); break; }
          buy(i); S.autoAcc -= 1; bought++;
        }
      }
      return bought;
    }
    function tap(rand) {
      rand = rand || Math.random;
      let v = d.tap, crit = false;
      if (rand() < d.crit) { v *= ECON.CRIT_MULT; crit = true; }
      S.gold += v; S.total += v; S.taps++;
      return { v, crit };
    }
    function applyOffline(sec) {
      sec = Math.max(0, sec || 0);
      const cap = d.offlineH * 3600, e = Math.min(sec, cap), g = d.income * e;
      S.gold += g; S.total += g;
      return { gold: g, seconds: e, capped: sec > cap };
    }

    // ---------- описание узла ----------
    function info(i) {
      const stat = W.stat[i], cls = W.cls[i];
      if (i === 0) return { i, hub: true, name: 'Деревня', label: 'Начало пути', sector: -1, cls: 3, stat: -1, status: 'owned' };
      const nm = NAMES[stat][DT.gen.hash(i, 23) % 8] + ' ' + DT.roman(1 + DT.gen.hash(i, 29) % 12);
      const v = value(i);
      return { i, name: nm, label: CLS_LABEL[cls], sector: W.sector[i], cls, stat, value: v,
        effect: DT.effectText(stat, v), depth: W.depth[i], cost: costOf(i), status: status(i) };
    }

    // ---------- сохранение ----------
    function packOwned() {
      // кодируем серии нулей и единиц (LEB128); если не выгодно, кладём сырые биты
      const runs = []; let cur = 0, len = 0;
      for (let i = 0; i < N; i++) {
        if (owned[i] === cur) len++;
        else { runs.push(len); cur = owned[i]; len = 1; }
      }
      runs.push(len);
      const bytes = [];
      for (let v of runs) { while (v >= 128) { bytes.push((v & 127) | 128); v >>>= 7; } bytes.push(v); }
      if (bytes.length < N / 8) return { f: 'r', d: toB64(Uint8Array.from(bytes)) };
      const raw = new Uint8Array(Math.ceil(N / 8));
      for (let i = 0; i < N; i++) if (owned[i]) raw[i >> 3] |= 1 << (i & 7);
      return { f: 'b', d: toB64(raw) };
    }
    function unpackOwned(o, out) {
      const u8 = fromB64(o.d);
      if (o.f === 'b') {
        if (u8.length !== Math.ceil(N / 8)) throw new Error('bad bits');
        for (let i = 0; i < N; i++) out[i] = (u8[i >> 3] >> (i & 7)) & 1;
      } else if (o.f === 'r') {
        let pos = 0, cur = 0, k = 0;
        while (k < u8.length) {
          let v = 0, sh = 0, b;
          do { if (k >= u8.length || sh > 28) throw new Error('bad run'); b = u8[k++]; v += (b & 127) * Math.pow(2, sh); sh += 7; } while (b & 128);
          if (pos + v > N) throw new Error('run overflow');
          if (cur) out.fill(1, pos, pos + v);
          pos += v; cur ^= 1;
        }
        if (pos !== N) throw new Error('bad length');
      } else throw new Error('bad format');
    }
    function serialize() {
      return JSON.stringify({ v: SAVE_VERSION, g: S.gold, te: S.total, o: packOwned(), t: Date.now(),
        tap: S.taps, pl: S.play, au: S.autoOn ? 1 : 0, sn: S.sound ? 1 : 0 });
    }
    function num(v, def, max) { return (typeof v === 'number' && isFinite(v) && v >= 0) ? Math.min(v, max || 1e300) : def; }
    // Возвращает { ok, seconds } — сколько секунд прошло с последнего сохранения
    function load(str) {
      let o;
      try { o = JSON.parse(str); } catch (e) { return { ok: false, error: 'Это не похоже на сохранение' }; }
      if (!o || o.v !== SAVE_VERSION || !o.o) return { ok: false, error: 'Неизвестный формат сохранения' };
      const tmp = new Uint8Array(N);
      try { unpackOwned(o.o, tmp); } catch (e) { return { ok: false, error: 'Сохранение повреждено' }; }
      tmp[0] = 1;
      for (let i = 1; i < N; i++) if (tmp[i] && !tmp[W.parent[i]]) tmp[i] = 0;   // чиним узлы без родителя
      owned.set(tmp);
      S.gold = num(o.g, 0); S.total = Math.max(S.gold, num(o.te, S.gold));
      S.taps = num(o.tap, 0); S.play = num(o.pl, 0);
      S.autoOn = o.au !== 0; S.sound = o.sn !== 0; S.autoAcc = 0;
      recount();
      const saved = num(o.t, Date.now(), 8.64e15);
      S.savedAt = saved;
      return { ok: true, seconds: Math.max(0, (Date.now() - saved) / 1000) };
    }
    function recount() {
      pool.fill(0); bySector.fill(0); S.n = 0;
      for (let i = 1; i < N; i++) if (owned[i]) { S.n++; bySector[W.sector[i]]++; pool[W.stat[i]] += value(i); }
      derive(); rebuildFrontier();
    }
    function reset() {
      owned.fill(0); owned[0] = 1;
      S.gold = ECON.START_GOLD; S.total = ECON.START_GOLD; S.taps = 0; S.play = 0; S.autoAcc = 0; S.autoOn = true;
      recount();
    }

    owned[0] = 1;
    derive(); rebuildFrontier();

    const api = { S, d, W, owned, status, buy, costOf, staticCost, value, info, best, bestIn: s => heaps[s].top(), update, tap, applyOffline,
      pathLength, serialize, load, reset, derive, recount, onBuy: null };
    return api;
  }

  function toB64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
    return btoa(s);
  }
  function fromB64(str) {
    const s = atob(str), u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  }

  DT.createGame = createGame;
})(typeof window !== 'undefined' ? window : globalThis);
