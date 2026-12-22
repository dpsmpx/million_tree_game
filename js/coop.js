/* coop.js: окно общего режима */
(function () {
  'use strict';
  const SERVER = 'https://million-tree-game.onrender.com';   // замените на адрес своего сервиса Render
  const NAMES = ['Изба','Ферма','Пекарня','Лесопилка','Рынок','Кузня','Школа','Банк','Порт','Обсерватория','Замок','Башня магов'];
  const el = (tag, text, parent, css) => { const n = document.createElement(tag); n.textContent = text; n.style.cssText = css || ''; if (parent) parent.appendChild(n); return n; };
  const btnCss = 'padding:10px 12px;margin:4px 0;border:1px solid var(--line);border-radius:12px;background:var(--panel)';
  const open = el('button', '👥 Мультиплеер', null, btnCss + ';margin-left:8px');
  open.setAttribute('aria-label', 'Мультиплеер'); open.textContent = '👥';
  document.getElementById('btnMenu').before(open);
  const win = el('div', '', document.body, 'position:fixed;inset:0;z-index:30;overflow:auto;background:var(--bg);padding:16px'); win.hidden = true;
  el('button', 'Закрыть', win, btnCss).onclick = () => { win.hidden = true; window.DT.paused = false; clearInterval(timer); };
  let timer, signed;
  el('p', 'Пока открыт этот режим, одиночная игра на паузе.', win);
  const out = el('div', '', win);
  // карта общего древа: тот же мир, отдельное состояние с сервера
  const wrap = el('div', '', null, 'height:55vh;min-height:280px;border:1px solid var(--line);border-radius:12px;overflow:hidden;touch-action:none');
  const canvas = el('canvas', '', wrap);
  const add = el('button', '', null, btnCss); add.hidden = true;
  win.insertBefore(wrap, out); win.insertBefore(add, out);
  let ghost, map, picked = -1, have = -1, last = 0, loadedAt = 0;
  let coopQ = []; try { coopQ = JSON.parse(localStorage.getItem('dt_coopq')) || []; } catch (e) {}
  function initMap() {
    if (!ghost) {
      ghost = window.DT.createGame(window.DT.app.W);
      map = window.DT.createTreeView(canvas, ghost);
      map.onSelect = i => { picked = i; add.hidden = !(i > 0 && !ghost.owned[i]); add.textContent = coopQ.includes(i) ? '✓ В очереди' : '🎯 Прокачать до этого узла'; };
      map.cam.z = 1.5; map.queue = queue;
    }
    map.resize(wrap.clientWidth, wrap.clientHeight, Math.min(2, window.devicePixelRatio || 1));
    map.rebuildTexture(); last = 0; requestAnimationFrame(loop);
  }
  function loop(now) {
    if (win.hidden) return;
    map.draw(now, last ? (now - last) / 1000 : 0.016); last = now; requestAnimationFrame(loop);
  }
  add.onclick = () => {
    if (picked > 0 && !coopQ.includes(picked)) coopQ.push(picked);
    try { localStorage.setItem('dt_coopq', JSON.stringify(coopQ)); } catch (e) {}
    map.onSelect(picked); sync();
  };
  const testId = 'test-' + Math.random().toString(36).slice(2);
  const solo = () => { try { return JSON.parse(localStorage.getItem('dt_save_v1')).x.q.slice(0, 20); } catch (e) { return []; } };
  const queue = () => coopQ.filter(i => !(ghost && ghost.owned[i])).concat(solo()).slice(0, 20);
  async function sync(build) {
    try {
      if (!signed && window.ysdk) signed = await window.ysdk.getPlayer({ signed: true });
      let pro = {}; try { pro = JSON.parse(localStorage.getItem('dt_pro_v1')) || {}; } catch (e) {}
      const r = await fetch(SERVER + '/sync', { method: 'POST', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ sig: signed && signed.signature, id: signed ? signed.getUniqueID() : testId, prem: pro.n, wins: pro.wins, nick: pro.nick, q: queue(), n: have, map: Date.now() - loadedAt > 20000, build }) });
      if (!r.ok) throw new Error(r.status);
      const v = await r.json();
      if (v.g && ghost && ghost.load(v.g).ok) { have = v.nodes; loadedAt = Date.now(); map.rebuildTexture(); }
      draw(v);
    } catch (e) { out.textContent = 'Нет связи с сервером (' + e.message + '). После сна он просыпается около минуты.'; }
  }
  function draw(v) {
    const f = window.DT.fmt, t = window.DT.fmtTime;
    out.textContent = '';
    el('span', v.me.nick + ' ' + v.me.tag, out).dataset.raw = 1; el('p', 'Скорость ×' + v.me.mult + (v.me.coop ? ' · 🏅 Соавтор древа' : ''), out);
    el('p', 'В очереди: ' + queue().length, out);
    el('h3', 'Общее древо: ' + v.nodes + ' из 1 000 000, золото ' + f(v.gold), out);
    v.b.forEach((n, i) => { const b = el('button', NAMES[i] + ', ур. ' + n + ' · ' + f(v.prices[i]), out, btnCss + ';margin-right:4px'); b.disabled = v.gold < v.prices[i]; b.onclick = () => sync(i); });
    el('h3', 'Участники', out);
    for (const p of v.players) { const row = el('p', '', out); el('span', (p.online ? '🟢 ' : '⚪ ') + p.nick + ' ' + p.tag + ': ', row).dataset.raw = 1; el('span', p.nodes + ' узлов, ' + t(p.time), row); }
    el('h3', 'Зал славы', out);
    for (const h of v.hall) el('p', h.date.slice(0, 10) + ': ' + h.list.map(p => p.nick + ' (' + p.nodes + ' узлов, ' + t(p.time) + ')').join(', '), out);
  }
  open.onclick = () => { win.hidden = false; window.DT.paused = true; if (window.DT.app) initMap(); sync(); clearInterval(timer); timer = setInterval(sync, 5000); };
})();
