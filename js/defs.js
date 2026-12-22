/* defs.js: константы, таблицы эффектов, форматирование чисел. Без DOM, работает и в Node (для тестов). */
(function (global) {
  'use strict';
  const DT = global.DT = global.DT || {};

  const N = 1000001;       // узел 0 — деревня (бесплатный центр) и ровно миллион узлов, которые можно купить
  const SECTORS = 5;       // пять больших деревьев

  // Пять деревьев: название, цвет, чем полезны
  const TREES = [
    { name: 'Артель',   color: '#6fdc8c', tip: 'Человечки, ноша и быстрый шаг' },
    { name: 'Торговля', color: '#ffd23f', tip: 'Золото и скидки на узлы' },
    { name: 'Кузница',  color: '#ff5d73', tip: 'Сила удара, удача и ноша' },
    { name: 'Наука',    color: '#4cc9f0', tip: 'Скидки, автопокупка и привалы' },
    { name: 'Магия',    color: '#b388ff', tip: 'Золото, удача, помощники и автопокупка' },
  ];

  // Характеристики, которые дают узлы
  const ST = { WORK: 0, CARRY: 1, SPEED: 2, GOLD: 3, TAP: 4, DISC: 5, AUTO: 6, OFFL: 7, CRIT: 8 };
  const STAT_COUNT = 9;

  // Вес характеристик в каждом дереве: [WORK, CARRY, SPEED, GOLD, TAP, DISC, AUTO, OFFL, CRIT]
  const THEME = [
    [0.34, 0.30, 0.24, 0.00, 0.00, 0.00, 0.00, 0.12, 0.00],
    [0.00, 0.00, 0.00, 0.62, 0.12, 0.26, 0.00, 0.00, 0.00],
    [0.00, 0.20, 0.00, 0.00, 0.46, 0.00, 0.00, 0.00, 0.34],
    [0.00, 0.00, 0.24, 0.00, 0.00, 0.34, 0.22, 0.20, 0.00],
    [0.18, 0.00, 0.00, 0.40, 0.00, 0.00, 0.16, 0.00, 0.26],
  ];

  // Размер эффекта обычного узла (до множителей класса и глубины)
  const BASE = [0.12, 0.06, 0.05, 0.06, 0.15, 0.04, 0.004, 0.02, 0.004];

  // Насколько полезна единица эффекта для приоритета автопокупки (WORK, CARRY, SPEED, GOLD, TAP, DISC, AUTO, OFFL, CRIT)
  const STAT_WORTH = [1.0, 1.0, 0.5, 1.0, 0.35, 0.7, 0.4, 0.15, 0.15];

  const ECON = {
    START_GOLD: 10,
    W0: 1,            // человечков в начале
    WALK: 3.0,        // секунд в одну сторону при скорости ×1
    GATHER: 2.0,      // секунд на добычу
    COST0: 15,        // цена самого дешёвого узла
    COST_KNOTS: [[0, 0], [1e9, 0]], // ln(множитель цены) по числу купленных узлов; подбирается tools/calibrate.js
    AUTO0: 0.25,      // базовая автопокупка (узлов в секунду) после первых AUTO_UNLOCK узлов
    AUTO_UNLOCK: 10,
    DEPTH_COST: 0.05, // надбавка к цене за ступень глубины
    DEPTH_POWER: 1 / 150, // прибавка к силе за ступень глубины
    CLS_COST: [1, 3, 10],   // цена: обычный, особый, ключевой
    CLS_POWER: [1, 4, 16],  // сила: обычный, особый, ключевой
    EARLY_A: 4, EARLY_K: 6, // первые узлы сильнее: 1 + A·exp(−глубина/K)
    TREE_QUOTA: [0.30, 0.25, 0.10, 0.15, 0.20], // доли покупок автопокупки по деревьям
    CRIT_MULT: 5,
    CRIT_CAP: 0.5,
    OFFLINE_BASE_H: 2,
    OFFLINE_MAX_H: 48,
    MAX_COST: 1e300,
  };

  // Названия: каждое подходит под любой род, потому что без прилагательных-согласований
  const NAMES = [
    ['Новичок', 'Подмастерье', 'Земляк', 'Помощник', 'Бригада', 'Артельщик', 'Доброволец', 'Работяга'],
    ['Крепкая спина', 'Большой мешок', 'Двойная вязанка', 'Тачка', 'Широкий ремень', 'Прочная лямка', 'Тяжёлая ноша', 'Рюкзак'],
    ['Лёгкая поступь', 'Быстрые ноги', 'Хорошие сапоги', 'Короткий путь', 'Тропа', 'Попутный ветер', 'Резвый шаг', 'Бодрая походка'],
    ['Звонкая монета', 'Золотая жила', 'Удачная сделка', 'Выгодный обмен', 'Тугой кошель', 'Блеск золота', 'Щедрый заказ', 'Купеческая жилка'],
    ['Крепкий удар', 'Меткий топор', 'Тяжёлый молот', 'Сильный замах', 'Крепкая хватка', 'Железный кулак', 'Точный удар', 'Размах'],
    ['Торг', 'Скидка', 'Оптовая цена', 'Знакомый мастер', 'Хитрая смета', 'Дружеская цена', 'Чертёж', 'Экономия'],
    ['Счётная палочка', 'Писарь', 'Механизм', 'Заводной ключ', 'Шестерёнка', 'Расчёт', 'Автомат', 'Пружина'],
    ['Тёплый ночлег', 'Сытный ужин', 'Запас дров', 'Крепкий сон', 'Уютный привал', 'Склад', 'Тёплая печь', 'Спокойная ночь'],
    ['Счастливый случай', 'Удачный день', 'Подкова', 'Четырёхлистник', 'Везение', 'Заветная монетка', 'Искра удачи', 'Попутная звезда'],
  ];
  const CLS_LABEL = ['Узел', 'Особый узел', 'Ключевой узел'];

  // ---------- форматирование ----------
  function trimZeros(s) { return s.indexOf('.') >= 0 ? s.replace(/\.?0+$/, '') : s; }

  const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  const dec = s => s.replace('.', ',');   // по-русски десятичная запятая
  // Крупные числа: целые до 1000, дальше 1,23K, 4,5M, ... и 1,2e40
  function fmtCore(n) {
    if (n !== n) return '0';
    if (n === Infinity) return '∞';
    if (n < 0) return '-' + fmtCore(-n);
    if (n < 1000) return String(Math.floor(n));
    let e = Math.floor(Math.log10(n) / 3);
    let m = n / Math.pow(10, e * 3);
    let s = m < 10 ? m.toFixed(2) : m < 100 ? m.toFixed(1) : m.toFixed(0);
    if (parseFloat(s) >= 1000) { e++; m = n / Math.pow(10, e * 3); s = m.toFixed(2); }
    if (e >= SUF.length) return n.toExponential(2).replace('e+', 'e');
    return trimZeros(s) + SUF[e];
  }
  const fmt = n => dec(fmtCore(n));
  // Скорости и малые величины: 0,13, 4,2, 85, 1,2K
  function fmtRateCore(n) {
    if (n !== n) return '0';
    if (n === Infinity) return '∞';
    if (n < 0) return '-' + fmtRateCore(-n);
    if (n === 0) return '0';
    if (n < 0.01) return trimZeros(n.toPrecision(2));
    if (n < 10) return trimZeros(n.toFixed(2));
    if (n < 100) return trimZeros(n.toFixed(1));
    return fmtCore(n);
  }
  const fmtRate = n => dec(fmtRateCore(n));
  // «1 человечек, 2 человечка, 5 человечков»
  function plural(n, a, b, c) { const m = Math.abs(n) % 100, k = m % 10; return m > 10 && m < 20 ? c : k > 1 && k < 5 ? b : k === 1 ? a : c; }
  // Во сколько раз цены дороже при n купленных узлах (линейная интерполяция ln между опорными точками)
  function costScale(n) {
    const K = ECON.COST_KNOTS;
    if (n <= K[0][0]) return Math.exp(K[0][1]);
    for (let k = 1; k < K.length; k++) {
      if (n <= K[k][0]) {
        const a = K[k - 1], b = K[k];
        return Math.exp(a[1] + (b[1] - a[1]) * (n - a[0]) / (b[0] - a[0]));
      }
    }
    const a = K[K.length - 2], b = K[K.length - 1];
    return Math.exp(b[1] + (b[1] - a[1]) * (n - b[0]) / (b[0] - a[0]));
  }
  function pct(v) { return fmtRate(v * 100) + '%'; }
  function fmtInt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    if (sec < 60) return sec + ' с';
    const m = Math.floor(sec / 60);
    if (m < 60) return m + ' мин';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' ч' + (m % 60 ? ' ' + (m % 60) + ' мин' : '');
    const d = Math.floor(h / 24);
    return d + ' д' + (h % 24 ? ' ' + (h % 24) + ' ч' : '');
  }

  function roman(n) {
    const t = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let r = '';
    for (const [v, s] of t) while (n >= v) { r += s; n -= v; }
    return r;
  }

  // Текст эффекта по номеру характеристики и величине
  function effectText(stat, v) {
    switch (stat) {
      case ST.WORK: return '+' + fmtRate(v) + ' ' + (Math.abs(v - Math.round(v)) < 0.005 ? plural(Math.round(v), 'человечек', 'человечка', 'человечков') : 'человечка');
      case ST.CARRY: return '+' + pct(v) + ' к ноше';
      case ST.SPEED: return '+' + pct(v) + ' к скорости';
      case ST.GOLD: return '+' + pct(v) + ' к золоту';
      case ST.TAP: return '+' + fmtRate(v) + ' золота за удар';
      case ST.DISC: return '+' + pct(v) + ' к скидке на узлы';
      case ST.AUTO: return '+' + fmtRate(v * 60) + ' узла в минуту';
      case ST.OFFL: return '+' + fmtRate(v * 60) + ' мин офлайн-запаса';
      case ST.CRIT: return '+' + pct(v) + ' к шансу сильного удара';
    }
    return '';
  }

  Object.assign(DT, {
    N, SECTORS, TREES, ST, STAT_COUNT, THEME, BASE, STAT_WORTH, ECON, NAMES, CLS_LABEL,
    fmt, fmtRate, fmtInt, fmtTime, pct, roman, effectText, trimZeros, costScale, plural,
  });
})(typeof window !== 'undefined' ? window : globalThis);
