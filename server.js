// Сервер общего режима «Древо миллиона». Без зависимостей, Node 18+.
const zlib = require('zlib'), http = require('http'), crypto = require('crypto'), fs = require('fs');
global.btoa = s => Buffer.from(s, 'binary').toString('base64');
global.atob = s => Buffer.from(s, 'base64').toString('binary');
for (const f of ['defs', 'calib', 'gen', 'game']) require('./js/' + f + '.js');
const { UPSTASH_REDIS_REST_URL: URL_, UPSTASH_REDIS_REST_TOKEN: TOKEN, YANDEX_SECRET: SECRET, ALLOW_TEST, PORT = 10000 } = process.env;
const COSTS = [100, 500, 2500, 12000, 60000, 3e5, 2e6, 1e7, 8e7, 7e8, 6e9, 6e10];

async function redis(cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || r.status);
  return j.result;
}
const read = async () => URL_ ? redis(['GET', 'mt']) : fs.existsSync('state.json') ? fs.readFileSync('state.json', 'utf8') : null;
const write = async s => URL_ ? redis(['SET', 'mt', s]) : fs.writeFileSync('state.json', s);

let game, dirty = false, top = [], topAt = 0, st = { players: {}, hall: [], b: COSTS.map(() => 0), tokens: {} };
const price = i => COSTS[i] * Math.pow(1.15, st.b[i]);
const mult = p => (100 * p.prem + 1000 * p.wins + 100 * p.coop) || 1;
const online = () => Object.values(st.players).filter(p => Date.now() - p.seen < 15000);
const save = () => write(JSON.stringify({ ...st, game: game.serialize() })).catch(e => console.error('save', e.message));

function finish() {
  const list = Object.entries(st.players).filter(([, p]) => p.nodes > 0 || p.time > 0);
  st.hall = [{ date: new Date().toISOString(), list: list.map(([, p]) => ({ nick: p.nick, nodes: p.nodes, time: p.time })) }, ...st.hall].slice(0, 20);
  for (const [, p] of list) { p.coop++; p.nodes = 0; p.time = 0; }   // бонус ×100 и ачивка
  game.reset(); st.b = COSTS.map(() => 0);
}
function tick() {
  for (const p of online()) {
    const before = game.S.n;
    game.S.pick = best => {   // личная очередь узлов игрока
      const t = (p.q || []).find(i => !game.owned[i]);
      if (!t) return best();
      let v = t; while (!game.owned[game.W.parent[v]]) v = game.W.parent[v];
      return v;
    };
    dirty = true;
    game.update(mult(p));
    while (game.S.n < 10) if (!game.buy(game.best())) break;   // первые узлы до открытия автопокупки
    p.nodes += game.S.n - before;
    if (p.prem) for (let k = 0; k < 20; k++) {
      let c = 0; for (let i = 1; i < COSTS.length; i++) if (price(i) < price(c)) c = i;
      if (game.S.gold < price(c)) break;
      game.S.gold -= price(c); st.b[c]++; game.derive();
    }
    if (game.S.n >= game.W.N - 1) { finish(); save(); break; }
  }
}
// подпись Яндекса: <HMAC>.<JSON>, обе части в base64
function verify(sig) {   // <HMAC>.<JSON>, обе части в base64
  const [mac, data] = String(sig || '').split('.');
  if (!SECRET || !data) return null;
  const json = Buffer.from(data, 'base64');
  const a = Buffer.from(String(mac)), b = Buffer.from(crypto.createHmac('sha256', SECRET).update(json).digest('base64'));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { return JSON.parse(json).data || null; } catch (e) { return null; }
}
function playerId(body) {
  if (!SECRET) return ALLOW_TEST ? String(body.id || '').slice(0, 80) : '';   // без секрета только тестовый режим
  const d = verify(body.sig) || {};
  return String(d.uniqueID || d.id || '');
}
// премиум начисляется только по подписанным Яндексом покупкам; один токен — одному игроку
function claim(key, p, sigs) {
  if (!Array.isArray(sigs)) return;
  for (const s of sigs.slice(0, 20)) {
    const d = verify(s);
    for (const x of d ? [].concat(d) : []) {
      const token = x.token || x.purchaseToken, product = x.productID || (x.product && x.product.id);
      if (product === 'premium' && token && !st.tokens[token]) { st.tokens[token] = key; p.prem++; dirty = true; }
    }
  }
}
// тег считается так же, как в игре (js/extra.js), чтобы у игрока он был один
const tagOf = (id, p) => {
  let h = 0; for (const c of id.slice(2)) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;   // id без префикса 'u:'
  return p.tag = p.prem ? '#' + h.toString(36).toUpperCase() : '';
};
function view(id) {
  const S = game.S, p = st.players[id];
  if (Date.now() - topAt > 2000 || !top.some(e => e[0] === id)) { top = Object.entries(st.players).sort((a, b) => b[1].nodes - a[1].nodes); topAt = Date.now(); }
  const row = x => ({ tag: x.tag || '', nick: x.nick, nodes: x.nodes, time: x.time, online: Date.now() - x.seen < 15000 });
  return { nodes: S.n, gold: S.gold, b: st.b, prices: COSTS.map((_, i) => price(i)), me: { nick: p.nick, tag: tagOf(id, p), mult: mult(p), coop: p.coop, prem: p.prem },
    players: top.slice(0, 20).map(e => row(e[1])), total: top.length, place: top.findIndex(e => e[0] === id) + 1,
    hall: st.hall.slice(0, 5).map(h => ({ date: h.date, total: h.list.length, list: h.list.slice().sort((a, b) => b.nodes - a.nodes).slice(0, 10) })) };
}
let cacheN = -1, cache = '';   // снимок древа для карты
function snapshot() { if (cacheN !== game.S.n) { cacheN = game.S.n; cache = game.serialize(); } return cache; }
function handle(body) {
  const id = playerId(body);
  if (!id) return null;
  const key = 'u:' + id, now = Date.now();
  const p = st.players[key] || (st.players[key] = { nick: 'Player ' + crypto.randomInt(1000, 9999), nodes: 0, time: 0, seen: now, prem: 0, wins: 0, coop: 0 });
  if (now - p.seen < 15000) p.time += (now - p.seen) / 1000;
  p.seen = now;
  claim(key, p, body.sigs); dirty = true;
  if (Array.isArray(body.q)) p.q = body.q.filter(i => Number.isInteger(i) && i > 0 && i < game.W.N).slice(0, 20);
  const nick = String(body.nick || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 20);
  if (nick) p.nick = nick;
  const i = body.build;
  if (Number.isInteger(i) && i >= 0 && i < COSTS.length && game.S.gold >= price(i)) { game.S.gold -= price(i); st.b[i]++; game.derive(); }
  const out = view(key);
  if (body.map && body.n !== out.nodes) out.g = snapshot();
  return out;
}
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const send = (code, o) => {   // сжимаем: бесплатный трафик Render ограничен
    let data = JSON.stringify(o); const head = { 'Content-Type': 'application/json' };
    if (data.length > 1000 && /gzip/.test(req.headers['accept-encoding'] || '')) { data = zlib.gzipSync(data, { level: 1 }); head['Content-Encoding'] = 'gzip'; }
    res.writeHead(code, head); res.end(data);
  };
  if (req.url === '/health') return send(200, { ready: !!game });
  if (req.method !== 'POST' || req.url !== '/sync') return send(404, {});
  if (!game) return send(503, {});
  let raw = '';
  req.on('data', c => { raw += c; if (raw.length > 64000) req.destroy(); });
  req.on('end', () => {
    try { const out = handle(JSON.parse(raw)); out ? send(200, out) : send(401, {}); }
    catch (e) { console.error(e.message); send(400, {}); }
  });
}).listen(PORT, () => console.log('port', PORT));

(async () => {
  const g = DT.createGame(await DT.gen.build());
  g.S.mod = d => { d.income *= 1 + st.b.reduce((a, n, i) => a + n * 0.05 * (i + 1), 0); };
  const raw = await read();   // если база недоступна, падаем и не затираем прогресс
  if (raw) {
    const { game: saved, ...rest } = JSON.parse(raw);
    Object.assign(st, rest);
    if (!g.load(saved).ok) throw new Error('bad save');
  }
  st.tokens = st.tokens || {};
  const owners = Object.values(st.tokens);   // prem и wins из старых сохранений присланы клиентом: не доверяем
  for (const [k, p] of Object.entries(st.players)) { p.prem = owners.filter(o => o === k).length; p.wins = 0; }
  g.derive(); game = g;
  setInterval(tick, 1000); setInterval(() => { if (dirty) { dirty = false; save(); } }, 20000);
  setInterval(() => { for (const [k, p] of Object.entries(st.players)) if (!p.nodes && !p.prem && !p.coop && Date.now() - p.seen > 864e5) delete st.players[k]; }, 36e5);
  process.on('SIGTERM', () => save().then(() => process.exit(0)));
  console.log('ready, nodes', g.S.n);
})().catch(e => { console.error(e); process.exit(1); });
