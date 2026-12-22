/* i18n.js: RU/EN и профиль игрока */
(function () {
  'use strict';
  const DT = window.DT;
  let lang = (localStorage.getItem('dt_lang') || navigator.language || 'ru').slice(0, 2) === 'ru' ? 'ru' : 'en';
  const D = `Выращиваем древо на миллион узлов…|Growing a tree of a million nodes…
Древо миллиона|Tree of a Million
в секунду|per second
Меню и сохранение|Menu and save
Деревня|Village
Древо талантов|Talent tree
Древо|Tree
Древе|Tree
Деревья|Trees
Разделы|Sections
Характеристики|Stats
Автопокупка узлов|Auto-buy nodes
Автопокупка открывается после|Auto-buy unlocks after
Открылась автопокупка|Auto-buy unlocked
Автопокупка|Auto-buy
Откроется после|Unlocks after
К лучшей покупке|Best purchase
К деревне|To village
К началу пути|To path start
Приблизить|Zoom in
Отдалить|Zoom out
Закрыть|Close
Купить можно узел, который соседствует с уже купленным.|You can buy a node next to one you own.
Покупать можно узел, который соседствует с уже купленным.|You can buy a node next to one you own.
Название узла|Node name
Нажимай на рудник, чтобы добыть золото|Tap the mine to dig gold
Артель|Crew
Торговля|Trade
Кузница|Forge
Наука|Science
Магия|Magic
Артели|Crew
Науке|Science
Особый узел|Special node
Ключевой узел|Key node
Узел|Node
человечка|workers
человечков|workers
человечек|worker
к ноше|carry
к скорости|speed
к золоту|gold
золота за удар|gold per hit
к скидке на узлы|node discount
узла в минуту|nodes per minute
мин офлайн-запаса|min offline
к шансу сильного удара|crit chance
Ноша|Carry
Скорость|Speed
Золото пока мало|Not enough gold yet
Золото копится и без тебя: до|Gold keeps coming while you are away, up to
Золото|Gold
Сила удара|Hit power
Скидка на узлы|Node discount
Запас без вас|Offline time
Человечки носят золото из рудника в деревню. Нажимай на рудник: удар приносит золото сразу.|Workers carry gold from the mine. Tap the mine for instant gold.
Человечки добыли за это время|Meanwhile your workers dug
Человечки|Workers
ходят за золотом|fetching gold
золота за ходку|gold per trip
ходка|trip
к добыче|to mining
за одно нажатие|per tap
сильный удар|critical hit
цены узлов|node prices
узлов покупается сама|nodes bought automatically
работа без вас|work without you
Сама покупает лучшие узлы:|Buys the best nodes:
Выключена: узлы покупаешь ты|Off: you buy the nodes
в минуту|per minute
ещё|more
мин|min
узлов.|nodes.
узлов|nodes
узла|nodes
узел|node
из|of
и|and
Купить|Buy
Куплено узлов|Nodes bought
Куплено|Bought
Глубина|Depth
Дальше: к лучшей покупке|Next: best purchase
Начало всех путей|Start of all paths
Начало пути|Path start
Центр деревни|Village center
Отсюда растут пять деревьев по|Five trees grow from here, each with
Пока закрыто|Locked
Сначала купи|First buy
на пути к нему.|on the way to it.
Не хватает золота|Not enough gold
Нужно ещё|Need
примерно|about
Золота пока мало. Нажимай на рудник в деревне: так добывать быстрее.|Not enough gold. Tap the mine to dig faster.
Нажми на узел с золотым кольцом рядом с деревней или на кнопку-цель справа.|Tap a gold-ringed node near the village or the target button.
Хватает на первый узел! Открой вкладку «Древо».|Enough for your first node! Open the Tree tab.
Первый узел! Дальше будет быстрее.|First node! It gets faster.
Как играть|How to play
Меню|Menu
В игре|Play time
Всего добыто|Total mined
Нажатий|Taps
Скопировать сохранение|Copy save
Загрузить сохранение|Load save
Начать заново?|Start over?
Начать заново|Start over
Нажми ещё раз|Tap again
Пока открыт этот режим, одиночная игра на паузе.|Your solo game is paused while this mode is open.
На золото покупай узлы в|Spend gold on nodes in the
Узлы добавляют человечков, ношу, скорость, золото, силу удара и скидки.|Nodes add workers, carry, speed, gold, hit power and discounts.
Пять деревьев по|Five trees of
вместе миллион. Кнопка-цель сама находит лучшую покупку.|a million in total. The target button finds the best purchase.
(запас растёт от узлов).|(grows with nodes).
Понятно|Got it
Сохранение загружено|Save loaded
Сохранение повреждено|Save is damaged
Сохранение|Save
Скопируй этот текст и сохрани у себя. Его можно загрузить на другом устройстве.|Copy and keep this text to load it on another device.
Текст сохранения|Save text
Вставь сюда текст сохранения. Текущий прогресс будет заменён.|Paste a save here. Current progress will be replaced.
Вставьте сохранение|Paste save
Вставь сохранение сюда|Paste your save here
Назад|Back
Скопировать|Copy
Скопировано|Copied
Загрузить|Load
Отмена|Cancel
Стереть всё|Erase all
Весь прогресс будет стёрт: золото, узлы и накопленное. Вернуть его нельзя.|All progress will be erased for good.
С возвращением!|Welcome back!
Отлично|Great
Тебя не было долго. Засчитано|You were away long. Counted
Тебя не было|You were away
столько человечки работают без тебя. Они добыли|that is how long workers go without you. They dug
золота|gold
Чтобы запас был больше, ищи в|For more, look in
Миллион!|A million!
Ты открыл|You opened
все 1 000 000 узлов|all 1,000,000 nodes
Древо полностью твоё.|The tree is yours.
Ура|Hooray
Новая игра. Удачи!|New game. Good luck!
Браузер не даёт сохранять игру. Копируй сохранение через меню.|The browser blocks saving. Copy your save from the menu.
Зажигаем огни…|Lighting up…
Читаем сохранение…|Reading save…
Это не похоже на сохранение|This is not a save
Неизвестный формат сохранения|Unknown save format
Поле пустое: вставь текст сохранения|Empty: paste a save
Не получилось загрузить|Loading failed
Изба|Hut
Ферма|Farm
Пекарня|Bakery
Лесопилка|Sawmill
Рынок|Market
Кузня|Smithy
Школа|School
Банк|Bank
Порт|Port
Обсерватория|Observatory
Замок|Castle
Башня магов|Mage tower
ур.|lvl
дохода|income
Покоритель древа|Tree Conqueror
Премиум|Premium
Купить премиум за 50 ₽|Buy premium for 50 ₽
автостройка|auto-building
Скорость ×|Speed ×
Деревню можно листать пальцем.|Swipe to scroll the village.
Пройти заново|Play again
Очистить очередь узлов|Clear node queue
В очереди|Queued
Прокачать до этого узла|Auto-upgrade to this node
Покупки доступны только внутри Яндекс Игр|Purchases work only inside Yandex Games
Покупка не завершена|Purchase not completed
Узел добавлен в очередь|Node added to queue
Мультиплеер|Multiplayer
Общее древо|Shared tree
Участники|Players
Зал славы|Hall of fame
Соавтор древа|Tree Co-author
скорость|speed
золото|gold
Нет связи с сервером|No server connection
После сна он просыпается около минуты.|It takes about a minute to wake up.
Игрок|Player`.split('\n').map(l => l.split('|'));
  const N = [
    'Rookie,Apprentice,Countryman,Helper,Team,Craftsman,Volunteer,Hard worker', 'Strong back,Big sack,Double bundle,Barrow,Wide belt,Sturdy strap,Heavy load,Backpack',
    'Light step,Fast legs,Good boots,Shortcut,Trail,Tailwind,Brisk step,Lively gait', 'Ringing coin,Gold vein,Good deal,Fair trade,Tight purse,Gold shine,Big order,Merchant knack',
    'Strong blow,True axe,Heavy hammer,Big swing,Firm grip,Iron fist,Precise hit,Full swing', 'Haggling,Discount,Wholesale,Known master,Clever budget,Friendly price,Blueprint,Savings',
    'Abacus,Scribe,Mechanism,Winding key,Cogwheel,Reckoning,Automaton,Spring', 'Warm bed,Hearty supper,Firewood,Sound sleep,Cosy camp,Storehouse,Warm stove,Quiet night',
    'Lucky chance,Lucky day,Horseshoe,Clover,Luck,Charmed coin,Spark of luck,Guiding star'];
  N.forEach((s, i) => s.split(',').forEach((en, j) => D.push([DT.NAMES[i][j], en])));
  D.sort((a, b) => b[0].length - a[0].length);
  const C = '[А-Яа-яЁё]', esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s');
  const R = D.map(([ru, en]) => [new RegExp('(?<!' + C + ')' + esc(ru) + '(?!' + C + ')', 'g'), en]);
  DT.tr = s => {
    if (lang === 'ru' || !s) return s;
    s = s.replace(/(\d),(\d)/g, '$1.$2');
    if (!/[А-Яа-яЁё]/.test(s)) return s;
    for (const [r, en] of R) s = s.replace(r, en);
    return s.replace(/(\d)\s?с(?![а-я])/g, '$1 s').replace(/(\d)\s?ч(?![а-я])/g, '$1 h').replace(/(\d)\s?д(?![а-я])/g, '$1 d');
  };
  const ATTR = ['title', 'aria-label', 'placeholder'];
  function walk(n) {
    if (n.nodeType === 3) { const t = DT.tr(n.data); if (t !== n.data) n.data = t; return; }
    if (n.nodeType !== 1 || n.dataset.raw) return;   // ники не переводим
    for (const a of ATTR) { const v = n.getAttribute(a); if (v) { const t = DT.tr(v); if (t !== v) n.setAttribute(a, t); } }
    n.childNodes.forEach(walk);
  }
  if (lang === 'en') {
    document.documentElement.lang = 'en'; document.title = 'Tree of a Million';
    new MutationObserver(list => list.forEach(m => m.type === 'childList' ? m.addedNodes.forEach(walk) : walk(m.target)))
      .observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
    walk(document.body);
  }
  // настройки: язык и ник
  const wait = setInterval(() => {
    if (!DT.pro) return;
    clearInterval(wait);
    const box = document.getElementById('statsPanel');
    const sel = document.createElement('select'), nick = document.createElement('input');
    sel.className = nick.className = 'xb';
    sel.innerHTML = '<option value="ru" data-raw="1">Русский</option><option value="en">English</option>'; sel.value = lang;
    sel.onchange = () => { localStorage.setItem('dt_lang', sel.value); location.reload(); };
    nick.maxLength = 20; nick.placeholder = 'Твой ник'; nick.value = DT.pro.nick || '';
    nick.onfocus = () => { if (!nick.value) nick.value = DT.pro.nick || ''; };
    nick.onchange = () => { DT.pro.nick = nick.value.trim(); DT.savePro(); };
    box.prepend(sel, nick); walk(box);
  }, 300);
  D.push(['Твой ник', 'Your nickname']); R.push([/Твой ник/g, 'Your nickname']);
})();
