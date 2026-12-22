/* main.js: запуск: мир, сохранение, цикл кадров, доход без игрока, связка модулей. */
(function (global) {
  'use strict';
  const DT = global.DT;
  const KEY = 'dt_save_v1';
  const $ = id => document.getElementById(id);
  const hot = global.claude && global.claude.hot;

  // localStorage может быть недоступен или бросать ошибки: игра должна работать и без него
  const store = {
    get() { try { return global.localStorage.getItem(KEY); } catch (e) { return null; } },
    set(v) { try { global.localStorage.setItem(KEY, v); return true; } catch (e) { return false; } },
    del() { try { global.localStorage.removeItem(KEY); } catch (e) { /* ничего */ } },
  };

  let W, game, scene, tree, ui;
  let last = 0, frameNo = 0, sceneAcc = 0, treeAcc = 0, saveAcc = 0, needTree = true, warnedStore = false;
  // авто-качество древа: если при движении кадры редкие, прячем мелочь (закрытые узлы, бледные рёбра, свечение)
  const QUALITY = [{ skipLocked: 22000, edgesBelow: 40000, faint: true, glowOwned: 2500 }, { skipLocked: 7000, edgesBelow: 15000, faint: false, glowOwned: 700 }];
  let slowDt = 0.016, quality = 0, qualityAt = 0, dprCap = 2;
  const fitters = [];
  function adaptQuality(dt, now) {
    slowDt = slowDt * 0.93 + dt * 0.07;
    if (now - qualityAt < 4000) return;
    if (quality === 0 && slowDt > 0.036) quality = 1; else if (quality === 1 && slowDt < 0.02) quality = 0; else return;
    qualityAt = now; Object.assign(DT.treeDraw.tune, QUALITY[quality]);
    dprCap = quality ? 1.25 : 2; fitters.forEach(f => f());   // при тормозах заодно снижаем чёткость холстов
  }

  const nextFrame = () => new Promise(r => global.requestAnimationFrame(() => setTimeout(r, 0)));
  function setLoad(f, text) { $('loadBar').style.width = Math.round(f * 100) + '%'; if (text) $('loadText').textContent = text; }
  function hideLoad() { const l = $('loading'); l.classList.add('done'); setTimeout(() => l.remove(), 700); }

  // ---------- сохранение ----------
  function saveNow() {
    if (!game) return false;
    let ok = false;
    try { ok = store.set(game.serialize()); } catch (e) { ok = false; }
    if (!ok && !warnedStore && ui) { warnedStore = true; ui.toast('Браузер не даёт сохранять игру. Копируй сохранение через меню.', 5000); }
    return ok;
  }
  function importSave(str) {
    if (!str) return { ok: false, error: 'Поле пустое: вставь текст сохранения' };
    const r = game.load(str);
    if (!r.ok) return r;
    tree.rebuildTexture(); initCamera(); ui.afterLoad(); saveNow();
    return { ok: true };
  }
  function resetAll() {
    game.reset(); store.del();
    tree.rebuildTexture(); initCamera(); ui.afterLoad({ view: 'village' }); saveNow();
  }

  // ---------- камера и размеры ----------
  function initCamera() {
    let maxR = 0; const o = game.owned;
    for (let i = 1; i < W.N; i++) if (o[i]) { const r = Math.hypot(W.x[i], W.y[i]); if (r > maxR) maxR = r; }
    const wrap = $('treeWrap'), c = tree.cam;
    const fit = Math.min(wrap.clientWidth || 300, wrap.clientHeight || 400) / 2 / (maxR + 90);
    c.x = 0; c.y = 0; c.z = Math.max(0.35, Math.min(2.2, fit));
    needTree = true;
  }
  function dprFor(w, h) {
    let r = Math.min(global.devicePixelRatio || 1, dprCap);
    while (w * h * r * r > 2.4e6 && r > 1) r = Math.max(1, r - 0.25);
    return r;
  }
  function observe(wrap, fn) {
    const apply = () => {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (w < 40 || h < 40) return;
      fn(w, h, dprFor(w, h)); needTree = true;
    };
    if (typeof global.ResizeObserver === 'function') new global.ResizeObserver(apply).observe(wrap);
    global.addEventListener('resize', apply);
    fitters.push(apply);
    apply();
  }

  // ---------- кадр ----------
  function frame(now) {
    global.requestAnimationFrame(frame);
    if (!last) { last = now; return; }
    let dt = (now - last) / 1000; last = now;
    if (!(dt > 0)) return;
    if (dt > 20) {   // вкладка долго спала: считаем это временем «без игрока»
      const rep = game.applyOffline(dt);
      dt = 0.016; saveNow(); ui.showOffline(rep); ui.refreshAll();
    }
    game.update(dt);
    ui.update(dt);
    frameNo++;
    const villageOnly = ui.view === 'village' && !ui.treeVisible();
    sceneAcc += dt;
    if (villageOnly || sceneAcc >= 0.033) { scene.draw(sceneAcc); sceneAcc = 0; }
    if (ui.treeVisible()) {
      const moving = tree.moving;
      if (moving) adaptQuality(dt, now);
      treeAcc += dt;
      // движение камеры рисуем на каждом кадре, вспышки покупок на 30 к/с, спокойное древо на 10 к/с (оно только мерцает)
      if (needTree || treeAcc >= (moving ? 0 : tree.busy ? 0.033 : 0.05)) { tree.draw(now, treeAcc); treeAcc = 0; needTree = false; }
    }
    saveAcc += dt;
    if (saveAcc >= 10) { saveAcc = 0; saveNow(); }
  }

  // ---------- запуск ----------
  async function start(data) {
    try {
      setLoad(0.02, 'Выращиваем древо на миллион узлов…');
      W = await DT.gen.build(f => setLoad(0.02 + f * 0.7));
      game = DT.createGame(W);
      if (DT.prepare) DT.prepare(game);
      setLoad(0.76, 'Читаем сохранение…');
      await nextFrame();
      let rep = null;
      for (const s of [data && data.save, store.get()]) {
        if (typeof s !== 'string' || !s) continue;
        const r = game.load(s);
        if (r.ok) { rep = game.applyOffline(r.seconds); break; }
      }
      scene = DT.createScene($('scene'), game);
      tree = DT.createTreeView($('tree'), game);
      setLoad(0.86, 'Зажигаем огни…');
      await nextFrame();
      tree.rebuildTexture();
      game.onBuy = i => tree.onBought(i);

      ui = DT.createUI({ game, tree, exportSave: () => game.serialize(), importSave, resetAll, onProgress: () => { needTree = true; } });
      const sel = tree.onSelect; tree.onSelect = i => { sel(i); needTree = true; };
      ui.afterLoad();
      observe($('villageWrap'), (w, h, r) => scene.resize(w, h, r));
      observe($('treeWrap'), (w, h, r) => tree.resize(w, h, r));
      initCamera();

      $('scene').addEventListener('pointerdown', e => {
        const b = e.currentTarget.getBoundingClientRect();
        scene.tap(e.clientX - b.left, e.clientY - b.top); ui.hud();
        let px = e.clientX; const mv = v => { scene.pan(px - v.clientX); px = v.clientX; };
        global.addEventListener('pointermove', mv); global.addEventListener('pointerup', () => global.removeEventListener('pointermove', mv), { once: true }); e.preventDefault();
      });
      global.document.addEventListener('visibilitychange', () => { if (global.document.hidden) saveNow(); });
      global.addEventListener('pagehide', saveNow);
      if (hot && typeof hot.snapshot === 'function') hot.snapshot(() => ({ save: game.serialize() }));

      DT.app = { game, tree, scene, ui, W };
      saveNow();
      global.requestAnimationFrame(frame);
      hideLoad();
      if (rep) ui.showOffline(rep);
      yandexReady();
    } catch (err) {
      $('loadText').textContent = 'Не получилось запустить игру: ' + (err && err.message ? err.message : err);
      if (global.console) global.console.error(err);
    }
  }

  // Яндекс Игры: если страница запущена там, сообщаем платформе, что игра готова. Без SDK ничего не делает.
  function yandexReady() {
    try {
      if (global.YaGames && typeof global.YaGames.init === 'function') {
        global.YaGames.init().then(ysdk => {
          global.ysdk = ysdk;
          if (ysdk.features && ysdk.features.LoadingAPI && ysdk.features.LoadingAPI.ready) ysdk.features.LoadingAPI.ready();
        }).catch(() => { /* платформа недоступна */ });
      }
    } catch (e) { /* ничего */ }
  }

  if (hot && typeof hot.ready === 'function') hot.ready(start); else start((hot && hot.data) || {});
})(window);
