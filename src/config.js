import { clamp } from './util.js';

// ---------- Каталоги ----------

/**
 * Площадки. w × d — полезная площадь (м), ceiling — высота потолка (null — под открытым небом).
 * maxW / maxD — максимальный размер сцены, который помещается на площадке.
 */
export const VENUES = {
  field: {
    name: 'Open Air', sub: 'Поле под открытым небом', w: 120, d: 100, ceiling: null, outdoor: true,
    maxW: 24, maxD: 16, audience: 'standing', house: 0.14,
  },
  square: {
    name: 'Площадь', sub: 'Городская площадь среди домов', w: 64, d: 86, ceiling: null, outdoor: true,
    maxW: 20, maxD: 14, audience: 'standing', house: 0.2,
  },
  arena: {
    name: 'Арена', sub: 'Крытая арена с трибунами', w: 50, d: 70, ceiling: 28, outdoor: false,
    maxW: 24, maxD: 16, audience: 'standing', house: 0.16,
  },
  club: {
    name: 'Клуб', sub: 'Тёмный зал, потолок 10 м', w: 26, d: 34, ceiling: 10, outdoor: false,
    maxW: 14, maxD: 10, audience: 'standing', house: 0.12,
  },
  hall: {
    name: 'Конференц-зал', sub: 'Корпоратив, потолок 7,5 м', w: 22, d: 30, ceiling: 7.5, outdoor: false,
    maxW: 12, maxD: 8, audience: 'seated', house: 0.5,
  },
};

export const AUDIENCE = [
  ['standing', 'Стоя'],
  ['seated', 'Ряды'],
  ['banquet', 'Банкет'],
  ['none', 'Нет'],
];

export const TRUSS_TYPES = [
  ['none', 'Без фермы', 'Свет на стойках'],
  ['goal', 'Ворота', 'Передняя ферма'],
  ['roof', 'Крыша', '4 башни + рамка'],
  ['wings', 'Крыша + крылья', 'Подвес под звук'],
];

export const BACKLINES = [
  ['band', 'Рок-группа', 'Барабаны, гитары, бас, клавиши'],
  ['dj', 'DJ', 'Диджейский стол на подиуме'],
  ['acoustic', 'Акустика', 'Клавиши, гитары, вокал'],
  ['talk', 'Выступление', 'Трибуна и кресла'],
  ['none', 'Пусто', 'Только сцена'],
];

export const PA_SYSTEMS = [
  ['none', 'Без звука', ''],
  ['stack', 'Стек', 'Колонки на сабах'],
  ['line', 'Line array', 'Подвесные массивы'],
  ['ground', 'Граунд-стек', 'Компактный массив на сабах'],
  ['column', 'Колонны', 'Узкие колонны на сабах'],
  ['tripod', 'На стойках', 'Колонки на треногах'],
];

/** Системы, где «элементов в массиве» имеет смысл, и их предел. */
export const ARRAY_SYSTEMS = { line: 16, ground: 8 };

export const FIXTURE_TYPES = [
  ['wash', 'Wash', 'Заливка'],
  ['beam', 'Beam', 'Узкий луч'],
  ['spot', 'Spot', 'Профиль'],
  ['par', 'PAR', 'LED-прожектор'],
  ['bar', 'Bar', 'LED-линейка'],
  ['laser', 'Laser', 'Лазер'],
];

/** Крепление прибора: на пол/опору (сцена, подиум, колонка — что окажется под ним) или на ферму. */
export const MOUNTS = [
  ['floor', 'Пол'],
  ['speaker', 'На колонку'],
  ['truss', 'Ферма'],
];

const ID_RE = /^[a-z0-9-]{1,24}$/;
export const MAX_EXTRA = 24;

export const DEFAULT_CONFIG = {
  v: 1,
  venue: { type: 'field', audience: 'standing', density: 0.65 },
  stage: {
    width: 12,
    depth: 10,
    height: 1.4,
    riser: true,
    backline: 'band',
    led: { on: true, width: 10, height: 5.5 },
  },
  truss: { type: 'wings', height: 9 },
  lights: {
    on: true,
    front: { n: 6, type: 'wash' },
    mid: { n: 6, type: 'beam' },
    floor: { n: 6, type: 'beam' },
    blinders: 2,
    strobes: 4,
  },
  sound: { system: 'line', boxes: 12, subs: 3, frontSubs: 6, fills: true, foh: true, sidefills: false },
  layout: {},
  fx: {}, // id прибора → { t: тип, m: крепление } — правки отдельных приборов на плане
  extra: [], // приборы, добавленные на плане из каталога: { id: 'x-1', t: 'spot' }
  show: { title: 'LIVE', camera: 'auto', volume: 0.8 },
};

// ---------- Проверка и нормализация ----------
// Конфигурация приходит из localStorage или из ссылки — это внешние данные: всё проверяем и ограничиваем.

const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const bool = (v, def) => (typeof v === 'boolean' ? v : def);
const pick = (v, list, def) => (list.some((row) => row[0] === v) ? v : def);

function num(v, min, max, def, step = 0) {
  let n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) n = def;
  n = clamp(n, min, max);
  if (step) n = Math.round(n / step) * step;
  return Number(n.toFixed(3));
}

function lightGroup(raw, def) {
  const r = obj(raw);
  return { n: num(r.n, 0, 16, def.n, 1), type: pick(r.type, FIXTURE_TYPES, def.type) };
}

function fxMap(raw) {
  const out = {};
  let n = 0;
  for (const [id, v] of Object.entries(obj(raw))) {
    if (!ID_RE.test(id) || n >= 96) continue;
    const r = obj(v);
    const e = {};
    if (FIXTURE_TYPES.some((t) => t[0] === r.t)) e.t = r.t;
    if (r.m === 'floor' || r.m === 'truss') e.m = r.m;
    if (Object.keys(e).length) {
      out[id] = e;
      n++;
    }
  }
  return out;
}

function extraList(raw) {
  const out = [];
  const seen = new Set();
  for (const v of Array.isArray(raw) ? raw : []) {
    const r = obj(v);
    if (out.length >= MAX_EXTRA || typeof r.id !== 'string' || !/^x-\d{1,3}$/.test(r.id) || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push({ id: r.id, t: pick(r.t, FIXTURE_TYPES, 'wash') });
  }
  return out;
}

function layoutMap(raw) {
  const out = {};
  for (const [id, v] of Object.entries(obj(raw))) {
    if (!ID_RE.test(id) || !Array.isArray(v) || v.length !== 3) continue;
    const [x, z, r] = v.map(Number);
    if (![x, z, r].every(Number.isFinite)) continue;
    out[id] = [num(x, -150, 150, 0), num(z, -150, 150, 0), num(r, -360, 360, 0, 1)];
  }
  return out;
}

export function normalizeConfig(raw) {
  const r = obj(raw);
  const D = DEFAULT_CONFIG;
  const rv = obj(r.venue);
  const rs = obj(r.stage);
  const rl = obj(rs.led);
  const rt = obj(r.truss);
  const rli = obj(r.lights);
  const rso = obj(r.sound);
  const rsh = obj(r.show);

  const type = Object.hasOwn(VENUES, rv.type) ? rv.type : D.venue.type;
  const V = VENUES[type];
  const maxTruss = V.ceiling ? V.ceiling - 1.2 : 14;

  return {
    v: 1,
    venue: {
      type,
      audience: pick(rv.audience, AUDIENCE, V.audience),
      density: num(rv.density, 0, 1, D.venue.density, 0.05),
    },
    stage: {
      width: num(rs.width, 4, V.maxW, Math.min(D.stage.width, V.maxW), 0.5),
      depth: num(rs.depth, 3, V.maxD, Math.min(D.stage.depth, V.maxD), 0.5),
      height: num(rs.height, 0.4, 2, D.stage.height, 0.1),
      riser: bool(rs.riser, D.stage.riser),
      backline: pick(rs.backline, BACKLINES, D.stage.backline),
      led: {
        on: bool(rl.on, D.stage.led.on),
        width: num(rl.width, 3, 24, D.stage.led.width, 0.5),
        height: num(rl.height, 2, 10, D.stage.led.height, 0.5),
      },
    },
    truss: {
      type: pick(rt.type, TRUSS_TYPES, D.truss.type),
      height: num(rt.height, 4, maxTruss, Math.min(D.truss.height, maxTruss), 0.5),
    },
    lights: {
      on: bool(rli.on, D.lights.on),
      front: lightGroup(rli.front, D.lights.front),
      mid: lightGroup(rli.mid, D.lights.mid),
      floor: lightGroup(rli.floor, D.lights.floor),
      blinders: [0, 2, 4].includes(rli.blinders) ? rli.blinders : D.lights.blinders,
      strobes: num(rli.strobes, 0, 8, D.lights.strobes, 1),
    },
    sound: {
      system: pick(rso.system, PA_SYSTEMS, D.sound.system),
      boxes: num(rso.boxes, 4, 16, D.sound.boxes, 1),
      subs: num(rso.subs, 0, 6, D.sound.subs, 1),
      frontSubs: num(rso.frontSubs, 0, 10, D.sound.frontSubs, 1),
      fills: bool(rso.fills, D.sound.fills),
      foh: bool(rso.foh, D.sound.foh),
      sidefills: bool(rso.sidefills, D.sound.sidefills),
    },
    layout: layoutMap(r.layout),
    fx: fxMap(r.fx),
    extra: extraList(r.extra),
    show: {
      title: String(rsh.title ?? D.show.title).replace(/[\u0000-\u001f]/g, '').slice(0, 40),
      camera: pick(rsh.camera, [['auto'], ['free']], D.show.camera),
      volume: num(rsh.volume, 0, 1, D.show.volume, 0.01),
    },
  };
}

// ---------- Сохранение: localStorage + ссылка ----------

const LS_KEY = 'dos-stage-config-v1';
const HASH_KEY = 'cfg=';

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeConfig(cfg) {
  return toBase64Url(JSON.stringify(cfg));
}

export function decodeConfig(str) {
  try {
    if (str.length > 20000) return null;
    return normalizeConfig(JSON.parse(fromBase64Url(str)));
  } catch {
    return null;
  }
}

/** Порядок: ссылка (#cfg=…) → последний проект в браузере → по умолчанию. */
export function loadConfig() {
  const hash = location.hash.slice(1);
  if (hash.startsWith(HASH_KEY)) {
    const cfg = decodeConfig(hash.slice(HASH_KEY.length));
    if (cfg) return { cfg, source: 'link' };
  }
  try {
    const saved = localStorage.getItem(LS_KEY);
    if (saved) return { cfg: normalizeConfig(JSON.parse(saved)), source: 'saved' };
  } catch {
    /* повреждённое сохранение — начинаем заново */
  }
  return { cfg: normalizeConfig(DEFAULT_CONFIG), source: 'default' };
}

export function saveConfig(cfg) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(cfg));
  } catch {
    /* приватный режим — не страшно */
  }
  history.replaceState(null, '', `${location.pathname}${location.search}#${HASH_KEY}${encodeConfig(cfg)}`);
}

export function shareUrl(cfg) {
  return `${location.origin}${location.pathname}${location.search}#${HASH_KEY}${encodeConfig(cfg)}`;
}

export function cloneConfig(cfg) {
  return JSON.parse(JSON.stringify(cfg));
}
