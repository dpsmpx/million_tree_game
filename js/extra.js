/* extra.js: здания, цели автопрокачки, премиум (покупки Яндекса), ачивка и новое прохождение */
(function () {
  'use strict';
  const DT = window.DT, $ = id => document.getElementById(id);
  // [название, цена, значок, стены, крыша]; каждый уровень даёт +доход, дорогие здания больше
  const B = DT.BUILDINGS = [['Изба',100,'🏠','#b9845a','#8c3b32'],['Ферма',500,'🌾','#c9a85c','#6d7d32'],['Пекарня',2500,'🍞','#d9b48f','#a0522d'],
    ['Лесопилка',12000,'🪵','#8a6a48','#3f5a3a'],['Рынок',60000,'🛒','#d96c5f','#f2c14e'],['Кузня',3e5,'⚒️','#6c6f86','#38394d'],
    ['Школа',2e6,'📚','#d7c9a7','#2f5d80'],['Банк',1e7,'🏦','#e6e0cf','#557a62'],['Порт',8e7,'⚓','#5f8fb0','#28476b'],
    ['Обсерватория',7e8,'🔭','#8d86b8','#3d2f70'],['Замок',6e9,'🏰','#9aa0ad','#7a2e3b'],['Башня магов',6e10,'🔮','#8156b8','#3b1f63']];
  const KEY = 'dt_pro_v1';
  let saved = {};   // читаем сразу, пока стартовое автосохранение не перезаписало файл
  try { saved = JSON.parse(localStorage.getItem('dt_save_v1')).x || {}; } catch (e) {}
  let pro = { n: 0, wins: 0, tokens: [] }, player = null, payments = null;
  try { pro = Object.assign(pro, JSON.parse(localStorage.getItem(KEY))); } catch (e) {}
  const mult = () => (100 * pro.n + 1000 * pro.wins) || 1;
  const savePro = async () => {
    try { localStorage.setItem(KEY, JSON.stringify(pro)); } catch (e) {}
    if (player) await player.setData({ pro }, true);
  };

  // до загрузки сохранения: чтобы офлайн-доход учитывал здания и бустеры
  DT.prepare = game => {
    game.S.b = B.map((_, i) => (saved.b || [])[i] || 0);
    game.S.mod = d => { const k = 1 + game.S.b.reduce((a, n, i) => a + n * 0.05 * (i + 1), 0); d.income *= k; d.tap *= k; };
    const off = game.applyOffline;
    game.applyOffline = sec => { if (DT.paused) return { gold: 0, seconds: 0, capped: false };
      const r = off(sec), more = r.gold * (mult() - 1); game.S.gold += more; game.S.total += more; r.gold += more; return r; };
  };
  const timer = setInterval(() => {
    const app = DT.app; if (!app) return;
    clearInterval(timer);
    const { game, tree, ui } = app, S = game.S, W = game.W;
    DT.pro = pro; DT.savePro = savePro;
    tree.queue = () => targets;
    S.mult = mult;   // шапка и всплывающие суммы показывают реальный доход
    const tap = game.tap;
    game.tap = r => { const o = tap(r), m = mult(), more = o.v * (m - 1); S.gold += more; S.total += more; o.v *= m; return o; };
    let targets = [], sel = -1;
    S.b = B.map(() => 0);
    const price = i => B[i][1] * Math.pow(1.15, S.b[i]);

    // цели: идём по пути к первой выбранной, потом к следующей, потом снова «лучшие»
    S.pick = best => {
      while (targets.length && game.owned[targets[0]]) targets.shift();
      if (!targets.length) return best();
      let v = targets[0];
      while (!game.owned[W.parent[v]]) v = W.parent[v];
      return v;
    };

    const ser = game.serialize, load = game.load, reset = game.reset, upd = game.update;
    const readExtra = o => {
      S.b = B.map((_, i) => Math.max(0, Math.floor((o.b || [])[i]) || 0));
      targets = (o.q || []).filter(i => Number.isInteger(i) && i > 0 && i < W.N);
      game.derive();
    };
    game.serialize = () => JSON.stringify(Object.assign(JSON.parse(ser()), { x: { b: S.b, q: targets } }));
    game.load = str => { const r = load(str); if (r.ok) readExtra(JSON.parse(str).x || {}); return r; };
    game.reset = () => { reset(); readExtra({}); };
    readExtra(saved);
    game.update = dt => { if (DT.paused) return 0; const p = S.play, n = upd(dt * mult()); S.play = p + dt; return n; };

    const css = document.createElement('style');
    css.textContent = '.xb{display:block;width:100%;text-align:left;padding:10px 12px;margin-top:6px;border:1px solid var(--line);border-radius:12px;background:var(--panel)}.xb:disabled{opacity:.5}.xp{border-color:var(--gold);color:var(--gold)}';
    document.head.appendChild(css);
    const box = document.createElement('div'); $('statsPanel').appendChild(box);
    const btn = (parent, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'xb ' + cls; b.onclick = fn; parent.appendChild(b); return b; };
    const info = document.createElement('p'); box.appendChild(info);
    const buyPro = btn(box, 'xp', async () => {
      if (!payments) return ui.toast('Покупки доступны только внутри Яндекс Игр', 4000);
      try { await grant(await payments.purchase({ id: 'premium' })); } catch (e) { ui.toast('Покупка не завершена'); }
    });
    const again = btn(box, 'xp', () => {
      if (!again.sure) { again.sure = true; setTimeout(() => { again.sure = false; }, 4000); return; }   // confirm() во фрейме может не работать
      again.sure = false;
      game.reset(); tree.rebuildTexture(); ui.afterLoad({ view: 'village' }); pro.done = false; savePro();
    });
    const clear = btn(box, '', () => { targets = []; });
    const rows = B.map((_, i) => btn(box, '', () => buyB(i)));
    function buyB(i) {
      if (S.gold < price(i)) return false;
      S.gold -= price(i); S.b[i]++; game.derive(); return true;
    }
    const queue = btn($('sheet'), '', () => {
      if (sel > 0 && !game.owned[sel] && !targets.includes(sel)) { targets.push(sel); S.autoOn = true; ui.toast(S.n < DT.ECON.AUTO_UNLOCK ? 'В очереди. Автопокупка начнётся после 10 узлов' : 'Узел добавлен в очередь'); }
    });
    const onSel = tree.onSelect; tree.onSelect = i => { sel = i; onSel(i); render(); };

    async function grant(p) {
      if (p.productID !== 'premium') return;
      if (!pro.tokens.includes(p.purchaseToken)) { pro.n++; pro.tokens.push(p.purchaseToken); }
      await savePro();   // сначала сохраняем, потом списываем покупку
      await payments.consumePurchase(p.purchaseToken);
    }
    const sdk = setInterval(async () => {
      if (!window.ysdk) return;
      clearInterval(sdk);
      try {
        player = await window.ysdk.getPlayer();
        const c = (await player.getData(['pro'])).pro;
        if (c) { pro.n = Math.max(pro.n, c.n || 0); pro.wins = Math.max(pro.wins, c.wins || 0); pro.tokens = [...new Set(pro.tokens.concat(c.tokens || []))]; pro.done = pro.done || c.done; pro.nick = c.nick || pro.nick; }
        payments = await window.ysdk.getPayments();
        for (const p of await payments.getPurchases()) await grant(p);
      } catch (e) { console.warn(e); }
    }, 500);
    function tag() {
      const id = player ? player.getUniqueID() : '';
      let h = 0; for (const c of id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
      return id ? '#' + h.toString(36).toUpperCase() : '';
    }
    const set = (n, t) => { if (n.textContent !== t) n.textContent = t; };
    function render() {
      set(info, (pro.wins ? '🏆 Покоритель древа. ' : '') + (pro.n ? '⭐ Премиум ' + tag() + '. ' : '') + 'Скорость ×' + mult() + '. Деревню можно листать пальцем.');
      set(buyPro, '⭐ Купить премиум за 50 ₽: +×100 и автостройка');
      again.hidden = !pro.wins; set(again, again.sure ? 'Начать заново? Нажми ещё раз' : '🔁 Пройти заново');
      clear.hidden = !targets.length; set(clear, 'Очистить очередь узлов: ' + targets.length);
      queue.hidden = !(sel > 0 && !game.owned[sel]); set(queue, targets.includes(sel) ? '✓ В очереди' : '🎯 Прокачать до этого узла');
      rows.forEach((r, i) => { set(r, B[i][2] + ' ' + B[i][0] + ', ур. ' + S.b[i] + ' · ' + DT.fmt(price(i)) + ' золота · +' + 5 * (i + 1) + '% дохода'); r.disabled = S.gold < price(i); });
    }
    setInterval(() => {
      if (pro.n && !DT.paused) for (let k = 0; k < 50; k++) {   // автостройка: самое дешёвое из доступных
        let c = 0; for (let i = 1; i < B.length; i++) if (price(i) < price(c)) c = i;
        if (!buyB(c)) break;
      }
      if (S.n >= W.N - 1 && !pro.done) { pro.done = true; pro.wins++; savePro(); ui.toast('🏆 Древо пройдено! Бустер ×1000 твой', 8000); }
      render();
    }, 400);
  }, 200);
})();
