/* ui.js: всё, что вокруг холстов: шапка, вкладки, карточка узла, характеристики, окна, подсказки. */
(function (global) {
  'use strict';
  const DT = global.DT;
  const { TREES, ECON, fmt, fmtRate, fmtInt, fmtTime, pct, plural } = DT;
  const $ = id => document.getElementById(id);
  const IDS = ['app', 'goldVal', 'incomeVal', 'workersVal', 'nodesVal', 'roadFill', 'btnMenu', 'tapHint', 'statGrid', 'treeProg', 'autoToggle', 'autoNote',
    'treeWrap', 'chips', 'btnBest', 'btnHome', 'btnZoomIn', 'btnZoomOut', 'hint', 'sheet', 'shTag', 'shClose', 'shName', 'shEffect', 'shMeta',
    'shBuy', 'shBuyText', 'shCost', 'shGo', 'shNote', 'tabVillage', 'tabTree', 'tabDot', 'toasts', 'modal', 'modalCard'];
  const MILESTONES = [1, 10, 25, 100, 250, 1000, 5000, 10000, 50000, 100000, 500000, 1000000];
  const nodesWord = n => plural(n, 'узел', 'узла', 'узлов');

  // deps: { game, tree, importSave(str) -> {ok, error}, resetAll() }
  function createUI(deps) {
    const { game, tree } = deps, S = game.S, d = game.d, W = game.W;
    const el = {};
    IDS.forEach(id => { el[id] = $(id); });
    const wideMQ = global.matchMedia('(min-width: 640px) and (min-aspect-ratio: 1/1)');
    let welcomeToast = null, view = 'tree', sheetI = -1, sheetMode = 'none', lastSh = -1, acc = 0, accSlow = 0, lastMile = 0, welcomed = false;
    const setText = (node, t) => { if (node.textContent !== t) node.textContent = t; };

    // ---------- вид: деревня или древо ----------
    const treeVisible = () => view === 'tree' || wideMQ.matches;
    const statsVisible = () => view === 'village' || wideMQ.matches;
    function setView(v) {
      view = v;
      el.app.classList.toggle('v-tree', v === 'tree'); el.app.classList.toggle('v-village', v === 'village');
      el.tabTree.classList.toggle('on', v === 'tree'); el.tabVillage.classList.toggle('on', v === 'village');
      el.tabTree.setAttribute('aria-pressed', String(v === 'tree')); el.tabVillage.setAttribute('aria-pressed', String(v === 'village'));
      if (v === 'tree' && welcomeToast) { welcomeToast.remove(); welcomeToast = null; }
      if (v === 'tree' && S.n === 0 && sheetI < 0) setTimeout(() => tree.flyBest(), 80);
      acc = 1; accSlow = 1;
    }
    el.tabTree.addEventListener('click', () => setView('tree'));
    el.tabVillage.addEventListener('click', () => setView('village'));

    // ---------- шапка ----------
    function workersText(w) {
      if (w >= 1000) return fmt(w) + ' человечков';
      if (w >= 100) { const n = Math.floor(w); return n + ' ' + plural(n, 'человечек', 'человечка', 'человечков'); }
      const whole = Math.abs(w - Math.round(w)) < 0.005;
      return fmtRate(w) + ' ' + (whole ? plural(Math.round(w), 'человечек', 'человечка', 'человечков') : 'человечка');
    }
    function hud() {
      setText(el.goldVal, fmt(S.gold));
      setText(el.incomeVal, '+' + fmtRate(d.income * (S.mult ? S.mult() : 1)));
      setText(el.workersVal, workersText(d.workers));
      setText(el.nodesVal, fmtInt(S.n) + ' из 1\u00a0000\u00a0000 ' + nodesWord(1000000));
      el.roadFill.style.width = (Math.min(1, Math.log10(S.n + 1) / 6) * 100).toFixed(1) + '%';
    }

    // ---------- характеристики ----------
    const STATS = [['workers', 'Человечки'], ['carry', 'Ноша'], ['speed', 'Скорость'], ['gold', 'Золото'], ['tap', 'Сила удара'], ['disc', 'Скидка на узлы'], ['auto', 'Автопокупка'], ['off', 'Запас без вас']];
    const statEl = {};
    STATS.forEach(([k, label]) => {
      const box = document.createElement('div'); box.className = 'stat';
      box.innerHTML = '<span></span><b></b><small></small>';
      box.firstChild.textContent = label;
      statEl[k] = { b: box.children[1], s: box.children[2] };
      el.statGrid.appendChild(box);
    });
    const progEl = TREES.map((t, s) => {
      const row = document.createElement('div'); row.className = 'tp'; row.style.setProperty('--c', t.color);
      row.innerHTML = '<div><b></b><em></em></div><i><u></u></i>';
      row.querySelector('b').textContent = t.name; row.querySelector('b').style.color = t.color;
      el.treeProg.appendChild(row);
      return { n: row.querySelector('em'), bar: row.querySelector('u') };
    });
    function renderStats() {
      const put = (k, b, s) => { setText(statEl[k].b, b); setText(statEl[k].s, s); };
      put('workers', fmtRate(d.workers), 'ходят за золотом');
      put('carry', '×' + fmtRate(d.carry), 'золота за ходку');
      put('speed', '×' + fmtRate(d.speed), 'ходка ' + fmtRate(d.trip) + ' с');
      put('gold', '×' + fmtRate(d.goldMult), 'к добыче');
      put('tap', fmtRate(d.tap), d.crit > 0 ? 'сильный удар ×' + ECON.CRIT_MULT + ': ' + pct(d.crit) : 'за одно нажатие');
      put('disc', d.disc > 1.0001 ? '−' + fmtRate((1 - 1 / d.disc) * 100) + '%' : '0%', 'цены узлов ×' + fmt(d.factor));
      put('auto', d.auto > 0 ? fmtRate(d.auto * 60) + '/мин' : '—', 'узлов покупается сама');
      put('off', fmtTime(d.offlineH * 3600), 'работа без вас');
      const per = DT.N / 5;
      progEl.forEach((p, s) => {
        setText(p.n, fmtInt(S.bySector[s]) + ' из ' + fmtInt(per));
        p.bar.style.width = (S.bySector[s] > 0 ? Math.max(2, S.bySector[s] / per * 100) : 0).toFixed(2) + '%';
      });
      const unlocked = S.n >= ECON.AUTO_UNLOCK || d.auto > 0;
      el.autoToggle.disabled = !unlocked; el.autoToggle.checked = !!S.autoOn;
      setText(el.autoNote, unlocked ? (S.autoOn ? 'Сама покупает лучшие узлы: ' + fmtRate(d.auto * 60) + ' в минуту' : 'Выключена: узлы покупаешь ты') : 'Откроется после ' + ECON.AUTO_UNLOCK + ' узлов (ещё ' + (ECON.AUTO_UNLOCK - S.n) + ')');
    }
    el.autoToggle.addEventListener('change', () => { S.autoOn = el.autoToggle.checked; renderStats(); });

    // ---------- чипы деревьев ----------
    TREES.forEach((t, s) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.title = t.tip; b.style.setProperty('--c', t.color);
      b.innerHTML = '<i></i><span></span>'; b.lastChild.textContent = t.name;
      b.addEventListener('click', () => tree.flyTree(s));
      el.chips.appendChild(b);
    });
    el.btnBest.addEventListener('click', () => tree.flyBest());
    el.btnHome.addEventListener('click', () => tree.flyHome());
    el.btnZoomIn.addEventListener('click', () => tree.zoomBy(1.5));
    el.btnZoomOut.addEventListener('click', () => tree.zoomBy(1 / 1.5));

    // ---------- карточка узла ----------
    const affordable = () => { const b = game.best(); return b >= 0 && S.gold >= game.costOf(b); };
    function showSheet(i) {
      sheetI = i;
      el.sheet.hidden = i < 0;
      if (i < 0) { el.treeWrap.style.setProperty('--sh', '0px'); lastSh = 0; return; }
      renderSheet();
    }
    function frontierOf(i) { let v = i; while (v > 0 && !game.owned[W.parent[v]]) v = W.parent[v]; return v; }
    function renderSheet() {
      const i = sheetI;
      if (i < 0) return;
      let tag, color, name, effect, meta, mode, label, cost = '', note = '', warn = false, go = false;
      if (i === 0) {
        tag = 'Деревня'; color = '#ffd466'; name = 'Центр деревни'; effect = 'Начало всех путей';
        meta = 'Отсюда растут пять деревьев по 200\u00a0000 узлов. Купить можно узел, который соседствует с уже купленным.';
        mode = 'next'; label = 'К лучшей покупке';
      } else {
        const nf = game.info(i), tr = TREES[nf.sector];
        tag = tr.name + ' · ' + nf.label; color = tr.color; name = nf.name; effect = nf.effect;
        meta = 'Глубина ' + nf.depth + ' · ' + tr.tip;
        if (nf.status === 'owned') { mode = 'next'; label = 'Дальше: к лучшей покупке'; meta = 'Куплено · ' + meta; }
        else if (nf.status === 'locked') {
          const k = game.pathLength(i) - 1;
          mode = 'none'; label = 'Пока закрыто'; go = true; warn = true;
          note = 'Сначала купи ещё ' + k + ' ' + nodesWord(k) + ' на пути к нему.';
        } else if (nf.status === 'poor') {
          const need = nf.cost - S.gold, t = d.income > 0 ? need / d.income : Infinity;
          mode = 'none'; label = 'Не хватает золота'; cost = fmt(nf.cost);
          note = 'Нужно ещё ' + fmt(need) + (isFinite(t) ? ' · примерно ' + fmtTime(Math.ceil(t)) : '');
        } else { mode = 'buy'; label = 'Купить'; cost = fmt(nf.cost); }
      }
      sheetMode = mode;
      setText(el.shTag, tag); el.shTag.style.setProperty('--c', color);
      setText(el.shName, name); setText(el.shEffect, effect); setText(el.shMeta, meta);
      setText(el.shBuyText, label); setText(el.shCost, cost); el.shCost.hidden = !cost;
      el.shBuy.disabled = mode === 'none'; el.shGo.hidden = !go;
      setText(el.shNote, note); el.shNote.classList.toggle('warn', warn);
      const h = Math.round(el.sheet.offsetHeight) + 10;
      if (h !== lastSh) { lastSh = h; el.treeWrap.style.setProperty('--sh', h + 'px'); }
    }
    el.shBuy.addEventListener('click', () => {
      if (sheetMode === 'next') { tree.flyBest(); return; }
      if (sheetMode === 'buy' && game.buy(sheetI)) { renderSheet(); hud(); if (deps.onProgress) deps.onProgress(); }
    });
    el.shGo.addEventListener('click', () => { const v = frontierOf(sheetI); tree.focusNode(v, Math.max(tree.zoom, 1.6)); tree.select(v); });
    el.shClose.addEventListener('click', () => tree.select(-1));
    tree.onSelect = showSheet;

    // ---------- подсказки и уведомления ----------
    function toast(msg, ms) {
      while (el.toasts.children.length >= 3) el.toasts.firstChild.remove();
      const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; el.toasts.appendChild(t);
      setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 350); }, ms || 2600);
      return t;
    }
    function hints(canBuy) {
      el.tapHint.hidden = !(S.taps < 6 && S.n === 0);
      const show = S.n < 4 && sheetI < 0 && treeVisible();
      el.hint.hidden = !show;
      if (show) setText(el.hint, canBuy ? 'Нажми на узел с золотым кольцом рядом с деревней или на кнопку-цель справа.' : 'Золота пока мало. Нажимай на рудник в деревне: так добывать быстрее.');
      el.btnBest.classList.toggle('hot', canBuy && sheetI < 0);
      el.tabDot.hidden = !(view === 'village' && canBuy && !wideMQ.matches);
    }
    function milestones() {
      let top = 0;
      for (const m of MILESTONES) if (S.n >= m) top = m;
      if (top > lastMile) {
        const first = lastMile === 0 && top === 1;
        lastMile = top;
        if (top >= 1000000) openModal('<h2>Миллион!</h2><p>Ты открыл <b>все 1\u00a0000\u00a0000 узлов</b>. Древо полностью твоё.</p><div class="stack"><button class="btn primary" data-act="close" data-focus>Ура</button></div>', closeOnAct);
        else toast(first ? 'Первый узел! Дальше будет быстрее.' : 'Куплено ' + fmtInt(top) + ' ' + nodesWord(top) + (top === ECON.AUTO_UNLOCK ? '. Открылась автопокупка!' : '!'));
      }
    }

    // ---------- окна ----------
    function openModal(html, mount) {
      el.modalCard.innerHTML = html; el.modal.hidden = false;
      if (mount) mount(el.modalCard);
      const f = el.modalCard.querySelector('[data-focus]') || el.modalCard.querySelector('button');
      if (f) f.focus();
    }
    function closeModal() { el.modal.hidden = true; el.modalCard.innerHTML = ''; }
    function closeOnAct(root) { root.addEventListener('click', e => { if (e.target.closest('[data-act="close"]')) closeModal(); }); }
    el.modal.addEventListener('pointerdown', e => { if (e.target === el.modal) closeModal(); });
    global.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.modal.hidden) closeModal(); });

    function openMenu() {
      openModal('<h2>Меню</h2><dl>' +
        '<dt>Всего добыто</dt><dd>' + fmt(S.total) + '</dd>' +
        '<dt>Куплено узлов</dt><dd>' + fmtInt(S.n) + '</dd>' +
        '<dt>Нажатий</dt><dd>' + fmtInt(S.taps) + '</dd>' +
        '<dt>В игре</dt><dd>' + fmtTime(S.play) + '</dd></dl>' +
        '<div class="stack">' +
        '<button class="btn ghost" data-act="about">Как играть</button>' +
        '<button class="btn ghost" data-act="export">Скопировать сохранение</button>' +
        '<button class="btn ghost" data-act="import">Загрузить сохранение</button>' +
        '<button class="btn ghost danger" data-act="reset">Начать заново</button>' +
        '<button class="btn primary" data-act="close" data-focus>Закрыть</button></div>',
      root => root.addEventListener('click', e => {
        const a = e.target.closest('[data-act]'); if (!a) return;
        const act = a.dataset.act;
        if (act === 'close') closeModal();
        else if (act === 'about') openAbout();
        else if (act === 'export') openExport();
        else if (act === 'import') openImport();
        else if (act === 'reset') openReset();
      }));
    }
    function openAbout() {
      openModal('<h2>Как играть</h2>' +
        '<p>Человечки носят золото из рудника в деревню. Нажимай на рудник: удар приносит золото сразу.</p>' +
        '<p>На золото покупай узлы в <b>Древе</b>. Узлы добавляют человечков, ношу, скорость, золото, силу удара и скидки. Покупать можно узел, который соседствует с уже купленным.</p>' +
        '<p>Пять деревьев по 200\u00a0000 узлов: вместе миллион. Кнопка-цель сама находит лучшую покупку. Автопокупка открывается после ' + ECON.AUTO_UNLOCK + ' узлов.</p>' +
        '<p>Золото копится и без тебя: до ' + fmtTime(d.offlineH * 3600) + ' (запас растёт от узлов).</p>' +
        '<div class="stack"><button class="btn primary" data-act="back" data-focus>Понятно</button></div>',
      root => root.addEventListener('click', e => { if (e.target.closest('[data-act="back"]')) openMenu(); }));
    }
    function openExport() {
      const text = deps.exportSave();
      openModal('<h2>Сохранение</h2><p>Скопируй этот текст и сохрани у себя. Его можно загрузить на другом устройстве.</p>' +
        '<textarea readonly aria-label="Текст сохранения"></textarea><p class="msg" role="status"></p>' +
        '<div class="row"><button class="btn ghost" data-act="back">Назад</button><button class="btn primary" data-act="copy" data-focus>Скопировать</button></div>',
      root => {
        const ta = root.querySelector('textarea'), msg = root.querySelector('.msg');
        ta.value = text;
        root.addEventListener('click', async e => {
          const a = e.target.closest('[data-act]'); if (!a) return;
          if (a.dataset.act === 'back') { openMenu(); return; }
          let ok = false;
          try { await global.navigator.clipboard.writeText(text); ok = true; } catch (x) { ok = false; }
          if (ok) { msg.className = 'msg ok'; msg.textContent = 'Скопировано'; }
          else { msg.className = 'msg err'; msg.textContent = 'Не вышло скопировать само. Текст выделен, скопируй вручную.'; ta.focus(); ta.select(); }
        });
      });
    }
    function openImport() {
      openModal('<h2>Загрузить сохранение</h2><p>Вставь сюда текст сохранения. Текущий прогресс будет заменён.</p>' +
        '<textarea aria-label="Вставьте сохранение" placeholder="Вставь сохранение сюда"></textarea><p class="msg" role="status"></p>' +
        '<div class="row"><button class="btn ghost" data-act="back">Назад</button><button class="btn primary" data-act="load">Загрузить</button></div>',
      root => {
        const ta = root.querySelector('textarea'), msg = root.querySelector('.msg');
        root.addEventListener('click', e => {
          const a = e.target.closest('[data-act]'); if (!a) return;
          if (a.dataset.act === 'back') { openMenu(); return; }
          const r = deps.importSave(ta.value.trim());
          if (r.ok) { closeModal(); toast('Сохранение загружено'); } else { msg.className = 'msg err'; msg.textContent = r.error || 'Не получилось загрузить'; }
        });
        ta.focus();
      });
    }
    function openReset() {
      openModal('<h2>Начать заново?</h2><p>Весь прогресс будет стёрт: золото, узлы и накопленное. Вернуть его нельзя.</p>' +
        '<div class="row"><button class="btn ghost" data-act="back" data-focus>Отмена</button><button class="btn ghost danger" data-act="wipe">Стереть всё</button></div>',
      root => root.addEventListener('click', e => {
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'back') { openMenu(); return; }
        deps.resetAll(); closeModal(); toast('Новая игра. Удачи!');
      }));
    }
    el.btnMenu.addEventListener('click', openMenu);

    function showOffline(rep) {
      if (!rep || rep.gold <= 0 || rep.seconds < 30) return;
      openModal('<h2>С возвращением!</h2>' +
        (rep.capped
          ? '<p>Тебя не было долго. Засчитано <b>' + fmtTime(rep.seconds) + '</b>: столько человечки работают без тебя. Они добыли <b>' + fmt(rep.gold) + '</b> золота.</p><p>Чтобы запас был больше, ищи в Артели и Науке узлы «мин офлайн-запаса».</p>'
          : '<p>Тебя не было <b>' + fmtTime(rep.seconds) + '</b>. Человечки добыли за это время <b>' + fmt(rep.gold) + '</b> золота.</p>') +
        '<div class="stack"><button class="btn primary" data-act="close" data-focus>Отлично</button></div>', closeOnAct);
    }

    // ---------- главный такт интерфейса ----------
    function refreshAll() {
      hud(); renderStats(); if (sheetI >= 0) renderSheet(); hints(affordable());
    }
    function update(dt) {
      acc += dt; accSlow += dt;
      if (acc < 0.12) return;
      acc = 0;
      hud();
      const can = affordable();
      if (sheetI >= 0) renderSheet();
      hints(can);
      if (!welcomed && S.n === 0 && can && view === 'village' && !wideMQ.matches) { welcomed = true; welcomeToast = toast('Хватает на первый узел! Открой вкладку «Древо».', 6000); }
      if (accSlow >= 0.5) { accSlow = 0; if (statsVisible()) renderStats(); milestones(); }
    }
    // после загрузки и сброса: подтянуть всё к текущему состоянию
    function afterLoad(opts) {
      lastMile = 0;
      for (const m of MILESTONES) if (S.n >= m) lastMile = m;
      welcomed = S.n > 0;
      tree.select(-1);
      setView(opts && opts.view ? opts.view : (S.n > 0 ? 'tree' : 'village'));
      refreshAll();
    }
    return { setView, get view() { return view; }, treeVisible, statsVisible, update, hud, refreshAll, toast, showOffline, afterLoad, openMenu, closeModal,
      get modalOpen() { return !el.modal.hidden; } };
  }

  DT.createUI = createUI;
})(typeof window !== 'undefined' ? window : globalThis);
