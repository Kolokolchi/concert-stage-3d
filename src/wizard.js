import { VENUES, AUDIENCE, TRUSS_TYPES, BACKLINES, PA_SYSTEMS, FIXTURE_TYPES, MOUNTS, ARRAY_SYSTEMS, MAX_EXTRA } from './config.js';
import { SECTION_NAMES } from './audio.js';
import { el } from './util.js';

// ---------- Пиктограммы (48 × 32, рисуются цветом текста) ----------

const svg = (body) => `<svg viewBox="0 0 48 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const ICONS = {
  field: svg('<path d="M2 26h44"/><path d="M8 26l4-9 4 9M34 26l3-7 3 7"/><rect x="18" y="17" width="12" height="9"/><path d="M16 17h16"/><circle cx="40" cy="7" r="2.5"/><path d="M8 6h.1M14 9h.1M24 5h.1"/>'),
  square: svg('<path d="M2 28h44"/><path d="M4 28V10h8v18M36 28V6h8v22M13 28V14h6v14M29 28V12h6v14"/><rect x="20" y="21" width="8" height="7"/><path d="M7 14h2M7 18h2M39 10h2M39 14h2M39 18h2"/>'),
  arena: svg('<ellipse cx="24" cy="18" rx="21" ry="10"/><ellipse cx="24" cy="18" rx="12" ry="5"/><path d="M3 18v4c0 5.5 9.4 10 21 10s21-4.5 21-10v-4"/><rect x="21" y="12" width="6" height="3"/>'),
  club: svg('<path d="M3 6h42M3 6v22h42V6"/><path d="M24 6v4"/><circle cx="24" cy="12.5" r="2.5"/><path d="M14 22l10-7 10 7"/><path d="M8 28v-4h32v4"/>'),
  hall: svg('<path d="M3 5h42v23H3z"/><rect x="18" y="9" width="12" height="7"/><path d="M8 22h4M16 22h4M28 22h4M36 22h4M8 26h4M16 26h4M28 26h4M36 26h4"/>'),
  'truss-none': svg('<path d="M2 28h44"/><path d="M12 28V8M8 8h8M36 28V8M32 8h8"/><path d="M9 28l3-4 3 4M33 28l3-4 3 4"/><rect x="18" y="20" width="12" height="8"/>'),
  'truss-goal': svg('<path d="M2 28h44"/><path d="M8 28V6h32v22"/><path d="M8 9h32M11 6l3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3"/><rect x="16" y="20" width="16" height="8"/>'),
  'truss-roof': svg('<path d="M2 28h44"/><path d="M8 28V9h28v19M14 24V5h28v19"/><path d="M8 9l6-4M36 9l6-4"/><rect x="15" y="21" width="18" height="7"/>'),
  'truss-wings': svg('<path d="M2 28h44"/><path d="M12 28V9h24v19M17 24V5h24v19"/><path d="M12 9l5-4M36 9l5-4"/><path d="M3 28V12h9M45 28V12h-4"/><path d="M5 14v6M43 14v6"/>'),
  band: svg('<ellipse cx="24" cy="20" rx="7" ry="7"/><circle cx="24" cy="20" r="2"/><path d="M10 10l6 3M38 10l-6 3"/><ellipse cx="10" cy="10" rx="5" ry="1.6"/><ellipse cx="38" cy="10" rx="5" ry="1.6"/><path d="M17 27h14"/>'),
  dj: svg('<rect x="4" y="12" width="40" height="14" rx="2"/><circle cx="14" cy="19" r="4.5"/><circle cx="34" cy="19" r="4.5"/><path d="M22 16h4M22 19h4M22 22h4"/><path d="M14 19l3-2"/>'),
  acoustic: svg('<circle cx="18" cy="21" r="7"/><circle cx="18" cy="21" r="2"/><path d="M23 16l15-11M36 4l4 3"/><path d="M8 28h20"/>'),
  talk: svg('<path d="M16 28l3-14h10l3 14z"/><path d="M15 14h18"/><path d="M24 14V8"/><circle cx="24" cy="6" r="2.2"/><path d="M36 28v-6h8v6M36 22v-4"/>'),
  none: svg('<rect x="6" y="12" width="36" height="14" rx="1"/><path d="M6 12l6-6h36l-6 6M42 26l6-6V6"/>'),
  'pa-none': svg('<rect x="17" y="7" width="14" height="20" rx="1"/><circle cx="24" cy="20" r="4"/><circle cx="24" cy="11" r="1.5"/><path d="M8 6l32 22"/>'),
  'pa-stack': svg('<rect x="6" y="18" width="14" height="10"/><rect x="28" y="18" width="14" height="10"/><rect x="8" y="8" width="10" height="10"/><rect x="30" y="8" width="10" height="10"/><circle cx="13" cy="23" r="3"/><circle cx="35" cy="23" r="3"/>'),
  'pa-ground': svg('<rect x="13" y="20" width="22" height="9"/><circle cx="24" cy="24.5" r="2.6"/><path d="M15 20h18l-1-3H16zM16 16.5h16l-1.4-3H17.4zM17.4 13h13.2l-1.8-3H19.2z"/>'),
  'pa-column': svg('<rect x="12" y="21" width="24" height="8"/><circle cx="24" cy="25" r="2.4"/><path d="M24 21v-3"/><rect x="21.5" y="3" width="5" height="15" rx="1"/><path d="M24 6v.1M24 9v.1M24 12v.1M24 15v.1"/>'),
  'pa-tripod': svg('<rect x="17" y="3" width="14" height="11" rx="1"/><circle cx="24" cy="9" r="3"/><path d="M24 14v8M24 22l-7 7M24 22l7 7M24 22v7"/><rect x="35" y="22" width="9" height="7"/>'),
  'pa-line': svg('<path d="M10 3h12"/><path d="M11 5h10l-.5 3h-9zM11.2 9h9.6l-.2 3h-9.2zM11.8 13h9.4l.6 3h-9.4zM12.6 17h9.6l1.2 3h-9.4zM14.2 21h9.4l1.8 3h-9.2z"/><path d="M30 28h12v-8H30z"/><circle cx="36" cy="24" r="2.4"/>'),
};

const SEC_COLORS = { intro: '#3a6df0', groove: '#2bb673', build: '#ffd21a', drop: '#ff3d6e', break: '#8a5cff', outro: '#5f6b7a' };

const STEPS = [
  { key: 'venue', name: 'Площадка', title: 'Где играем?' },
  { key: 'stage', name: 'Сцена', title: 'Сцена и экран' },
  { key: 'truss', name: 'Ферма', title: 'Конструкция' },
  { key: 'lights', name: 'Свет', title: 'Световые приборы' },
  { key: 'sound', name: 'Звук', title: 'Звукоусиление' },
  { key: 'plan', name: 'План', title: 'Расстановка' },
  { key: 'show', name: 'Шоу', title: 'Запуск шоу' },
];

const HINTS = {
  venue: 'Выберите площадку — сцена перестроится под неё · ЛКМ — вращать · ПКМ — сдвиг · колесо — зум',
  stage: 'Размеры сцены ограничены площадкой · ЛКМ — вращать · колесо — зум',
  truss: 'Высота фермы ограничена потолком площадки',
  lights: 'Приборы сразу работают в авто-шоу · <b>Пробел</b> — авто-шоу вкл/выкл',
  sound: 'Line array висит на крыльях фермы или на PA-тауэрах · сайдфилы стоят по краям сцены',
  plan: 'Тащите объекты мышью · прибор на колонке встаёт сверху и ездит с ней · <b>Q</b>/<b>E</b> — поворот · <b>R</b> — на место · <b>F</b> — вписать · <b>Alt</b> — без сетки',
  show: '<b>Пробел</b> — авто-шоу · <b>B</b>/<b>S</b> — блайндер/строб · <b>1–8</b> — сцены · <b>X</b> — блэкаут · <b>C</b> — ракурс',
};

const f1 = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',');
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * Мастер-конструктор: семь шагов от площадки до запуска. Пишет в конфигурацию через app.update(),
 * читает фактические (ограниченные площадкой) значения из app.d после пересборки.
 */
export function createWizard(app) {
  const panel = document.getElementById('panel');
  const updaters = [];
  let step = 0;

  const cfg = () => app.cfg;
  const d = () => app.d;
  const upd = (fn) => app.update(fn);
  const reg = (fn) => {
    updaters.push(fn);
    return fn;
  };

  // ---------- Контролы ----------

  function note(get, cls = '') {
    const n = el('div', { class: `note ${cls}` });
    reg(() => {
      const t = get();
      n.hidden = !t;
      n.textContent = t || '';
    });
    return n;
  }

  function slider({ label, min, max, step: st, get, set, fmt, disabled }) {
    const input = el('input', { type: 'range', step: st, 'aria-label': label });
    const val = el('span', { class: 'val' });
    const row = el('div', { class: 'row' }, el('label', {}, label), input, val);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      val.textContent = fmt(v);
      set(v);
    });
    reg(() => {
      const lo = typeof min === 'function' ? min() : min;
      const hi = typeof max === 'function' ? max() : max;
      input.min = lo;
      input.max = Math.max(lo, hi);
      const off = disabled ? disabled() : false;
      input.disabled = !!off;
      row.classList.toggle('off', !!off);
      if (document.activeElement !== input) input.value = get();
      val.textContent = fmt(Number(get()));
    });
    return row;
  }

  function counter({ label, sub, min, max, get, set, disabled }) {
    const out = el('output', {});
    const hint = el('small', {});
    const minus = el('button', { class: 'b cnt', type: 'button', 'aria-label': `${label}: меньше`, onclick: () => set(Math.max(lo(), get() - 1)) }, '−');
    const plus = el('button', { class: 'b cnt', type: 'button', 'aria-label': `${label}: больше`, onclick: () => set(Math.min(hi(), get() + 1)) }, '+');
    const lo = () => (typeof min === 'function' ? min() : min);
    const hi = () => (typeof max === 'function' ? max() : max);
    const row = el('div', { class: 'counter' }, el('div', { class: 'cl' }, el('span', {}, label), hint), el('div', { class: 'cc' }, minus, out, plus));
    reg(() => {
      const off = disabled ? disabled() : false;
      const v = get();
      out.textContent = v;
      minus.disabled = !!off || v <= lo();
      plus.disabled = !!off || v >= hi();
      row.classList.toggle('off', !!off);
      hint.textContent = off || (typeof sub === 'function' ? sub() : sub || `макс. ${hi()}`);
    });
    return row;
  }

  function seg(options, get, set, { cols = options.length, disabled } = {}) {
    const buttons = options.map(([value, label]) => {
      const b = el('button', { class: 'b', type: 'button', onclick: () => set(value) }, label);
      b.dataset.value = String(value);
      return b;
    });
    const wrap = el('div', { class: `seg grid g${cols}` }, buttons);
    reg(() => {
      const cur = String(get());
      const off = disabled ? disabled() : false;
      buttons.forEach((b) => {
        b.classList.toggle('active', b.dataset.value === cur);
        b.disabled = !!off;
      });
    });
    return wrap;
  }

  function toggle(label, get, set, { disabled } = {}) {
    const b = el('button', { class: 'b tog', type: 'button', role: 'switch', onclick: () => set(!get()) }, el('i', {}), el('span', {}, label));
    reg(() => {
      const on = !!get();
      const off = disabled ? disabled() : false;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on);
      b.disabled = !!off;
    });
    return b;
  }

  function cards(list, get, set, { icon, meta, cls = '', disabled } = {}) {
    const items = list.map(([value, name, sub]) => {
      const c = el('button', { class: 'card', type: 'button', onclick: () => set(value) },
        el('span', { class: 'ico', html: icon ? icon(value) : '' }),
        el('span', { class: 'cn' }, name),
        sub ? el('span', { class: 'cs' }, sub) : null,
        meta ? el('span', { class: 'cm' }) : null,
      );
      c.dataset.value = value;
      return c;
    });
    reg(() => {
      const cur = get();
      for (const c of items) {
        c.classList.toggle('active', c.dataset.value === cur);
        if (meta) c.querySelector('.cm').textContent = meta(c.dataset.value);
        const off = disabled ? disabled(c.dataset.value) : false;
        c.disabled = !!off;
        c.title = off || '';
      }
    });
    return el('div', { class: `cards ${cls}` }, items);
  }

  function readout(get) {
    const r = el('div', { class: 'readout' });
    reg(() => {
      r.replaceChildren(...get().map(([k, v]) => el('div', {}, el('span', {}, k), el('b', {}, v))));
    });
    return r;
  }

  const sub = (t) => el('div', { class: 'sub' }, t);

  // ---------- Шаги ----------

  const body = {};

  body.venue = () => [
    cards(
      Object.entries(VENUES).map(([k, v]) => [k, v.name, v.sub]),
      () => cfg().venue.type,
      (v) => {
        if (v === cfg().venue.type) return;
        upd((c) => {
          c.venue.type = v;
          c.venue.audience = VENUES[v].audience;
        });
        app.venueChanged(v);
      },
      {
        icon: (k) => ICONS[k],
        meta: (k) => `${VENUES[k].w} × ${VENUES[k].d} м${VENUES[k].ceiling ? ` · ↑${f1(VENUES[k].ceiling)}` : ''}`,
        cls: 'venues',
      },
    ),
    sub('Зрители'),
    seg(AUDIENCE, () => cfg().venue.audience, (v) => upd((c) => { c.venue.audience = v; }), { cols: 4 }),
    slider({
      label: 'Заполненность', min: 0, max: 1, step: 0.05,
      get: () => cfg().venue.density,
      set: (v) => upd((c) => { c.venue.density = v; }),
      fmt: (v) => `${Math.round(v * 100)}%`,
      disabled: () => (cfg().venue.audience === 'none' && cfg().venue.type !== 'arena' ? 'нет зрителей' : false),
    }),
    readout(() => {
      const V = VENUES[cfg().venue.type];
      const a = app.world.audience;
      return [
        ['Площадь', `${V.w} × ${V.d} м · ${(V.w * V.d).toLocaleString('ru-RU')} м²`],
        ['Потолок', V.ceiling ? `${f1(V.ceiling)} м` : 'открытое небо'],
        ['Зрителей', a ? `≈ ${a.count.toLocaleString('ru-RU')}` : '—'],
      ];
    }),
  ];

  body.stage = () => [
    slider({
      label: 'Ширина', min: 4, max: () => VENUES[cfg().venue.type].maxW, step: 0.5,
      get: () => cfg().stage.width, set: (v) => upd((c) => { c.stage.width = v; }), fmt: (v) => `${f1(v)} м`,
    }),
    slider({
      label: 'Глубина', min: 3, max: () => VENUES[cfg().venue.type].maxD, step: 0.5,
      get: () => cfg().stage.depth, set: (v) => upd((c) => { c.stage.depth = v; }), fmt: (v) => `${f1(v)} м`,
    }),
    slider({
      label: 'Высота', min: 0.4, max: 2, step: 0.1,
      get: () => cfg().stage.height, set: (v) => upd((c) => { c.stage.height = v; }), fmt: (v) => `${f1(v)} м`,
    }),
    sub('Бэклайн'),
    cards(BACKLINES, () => cfg().stage.backline, (v) => upd((c) => { c.stage.backline = v; }), { icon: (k) => ICONS[k], cls: 'compact' }),
    toggle('Подиум под барабаны / DJ', () => cfg().stage.riser, (v) => upd((c) => { c.stage.riser = v; }), {
      disabled: () => !['band', 'dj'].includes(cfg().stage.backline),
    }),
    sub('LED-экран'),
    toggle('Экран на сцене', () => cfg().stage.led.on, (v) => upd((c) => { c.stage.led.on = v; })),
    slider({
      label: 'Ширина', min: 3, max: () => d().led?.maxW ?? 24, step: 0.5,
      get: () => d().led?.width ?? cfg().stage.led.width,
      set: (v) => upd((c) => { c.stage.led.width = v; }), fmt: (v) => `${f1(v)} м`,
      disabled: () => !cfg().stage.led.on,
    }),
    slider({
      label: 'Высота', min: 2, max: () => d().led?.maxH ?? 10, step: 0.5,
      get: () => d().led?.height ?? cfg().stage.led.height,
      set: (v) => upd((c) => { c.stage.led.height = v; }), fmt: (v) => `${f1(v)} м`,
      disabled: () => !cfg().stage.led.on,
    }),
    note(() => {
      const L = d().led;
      if (!L) return '';
      return L.hung ? 'Экран висит на цепях под задней фермой крыши.' : 'Экран стоит на собственной наземной раме за сценой.';
    }),
    readout(() => {
      const S = d().stage;
      const L = d().led;
      const rows = [['Площадь сцены', `${f1(S.W * S.D)} м²`]];
      if (L) {
        rows.push(['Экран', `${f1(L.width)} × ${f1(L.height)} м · ${Math.round((L.width / 0.5) * (L.height / 0.5))} каб.`]);
        rows.push(['Пиксели (P3.9)', `${Math.round(L.width * 256)} × ${Math.round(L.height * 256)}`]);
      }
      return rows;
    }),
  ];

  body.truss = () => [
    cards(TRUSS_TYPES, () => cfg().truss.type, (v) => upd((c) => { c.truss.type = v; }), { icon: (k) => ICONS[`truss-${k}`], cls: 'two' }),
    slider({
      label: 'Высота', step: 0.5,
      min: () => Math.ceil(Math.max(4, cfg().stage.height + 3.5) * 2) / 2,
      max: () => (VENUES[cfg().venue.type].ceiling ? VENUES[cfg().venue.type].ceiling - 1.2 : 14),
      get: () => d().truss?.height ?? cfg().truss.height,
      set: (v) => upd((c) => { c.truss.height = v; }),
      fmt: (v) => `${f1(v)} м`,
      disabled: () => (cfg().truss.type === 'none' ? 'нет фермы' : false),
    }),
    note(() => (cfg().truss.type === 'wings' && d().truss && !d().truss.wings ? 'Крылья не помещаются по ширине площадки — собрана крыша без крыльев.' : ''), 'warn'),
    note(() => (cfg().truss.type === 'none' ? 'Без фермы фронтальный свет встанет на две Т-стойки, экран — на наземную раму.' : '')),
    readout(() => {
      const t = d().truss;
      const rig = app.world.parts.rig;
      if (!t) return [['Ферма', 'нет']];
      return [
        ['Пролёт', `${f1(t.halfX * 2)} × ${f1(t.halfZ * 2)} м`],
        ['Ферма 400 мм', `≈ ${rig?.meters ?? '—'} пог. м`],
        ['Башен', `${rig?.towers ?? '—'}`],
      ];
    }),
  ];

  const groupBlock = (key, title, where, extraDisabled) => {
    const dis = () => (!cfg().lights.on ? 'свет выключен' : extraDisabled ? extraDisabled() : false);
    return el('div', { class: 'group' },
      counter({
        label: title,
        sub: () => `${where()} · макс. ${d().lights[key].max}`,
        min: 0,
        max: () => d().lights[key].max,
        get: () => (dis() ? cfg().lights[key].n : d().lights[key].n),
        set: (v) => upd((c) => { c.lights[key].n = v; }),
        disabled: dis,
      }),
      seg(FIXTURE_TYPES, () => cfg().lights[key].type, (v) => upd((c) => { c.lights[key].type = v; }), { cols: 3, disabled: dis }),
    );
  };

  body.lights = () => [
    toggle('Световое оборудование', () => cfg().lights.on, (v) => upd((c) => { c.lights.on = v; })),
    groupBlock('front', 'Фронт', () => (d().truss ? 'на передней ферме' : 'на двух стойках')),
    groupBlock('mid', 'Середина', () => 'на средней ферме', () => (d().truss?.roof ? false : 'нужна ферма «Крыша»')),
    groupBlock('floor', 'Пол сцены', () => 'у экрана, на полу'),
    sub('Эффекты'),
    el('div', { class: 'row' }, el('label', {}, 'Блайндеры'), seg([[0, 'нет'], [2, '2'], [4, '4']], () => cfg().lights.blinders, (v) => upd((c) => { c.lights.blinders = Number(v); }), { disabled: () => !cfg().lights.on })),
    counter({
      label: 'Стробы', min: 0, max: 8,
      sub: () => (d().truss?.roof ? 'на задней ферме' : d().led ? 'на раме экрана' : 'у задника сцены'),
      get: () => cfg().lights.strobes, set: (v) => upd((c) => { c.lights.strobes = v; }),
      disabled: () => (!cfg().lights.on ? 'свет выключен' : false),
    }),
    note(() => {
      const L = d().lights;
      const n = L.front.n + L.mid.n + L.floor.n;
      return n > 20 ? `Голов: ${n}. Тени и заливку в реальном времени дают 20 из них, лучи и линзы — все.` : '';
    }),
    note(() => 'Отдельный прибор можно сменить, перевесить на ферму, поставить на колонку или добавить из каталога — на шаге «План».'),
    readout(() => {
      const s = app.world.parts.lights?.stats;
      if (!s) return [];
      const types = FIXTURE_TYPES.filter(([k]) => s[k]).map(([k, n]) => `${s[k]} ${n}`).join(' · ');
      const m = app.world.mountStats();
      return [
        ['Приборов', types || 'нет'],
        ['Ферма / пол / колонки', `${m.truss} / ${m.floor} / ${m.speaker}`],
        ['Блайндеры / стробы', `${s.blinders} / ${s.strobes}`],
      ];
    }),
  ];

  const SYS_MAIN = { line: 'Элементов line array', ground: 'Элементов массива', column: 'Колонн' };
  body.sound = () => [
    cards(PA_SYSTEMS, () => cfg().sound.system, (v) => upd((c) => { c.sound.system = v; }), { icon: (k) => ICONS[`pa-${k}`], cls: 'three' }),
    counter({
      label: 'Элементов в массиве', min: 4,
      max: () => Math.max(4, d().sound?.maxBoxes || ARRAY_SYSTEMS.line),
      sub: () => {
        const so = d().sound;
        if (so?.system === 'ground') return `компактный массив на сабах · макс. ${so.maxBoxes}`;
        return (so?.hungOnWings ? 'подвес на крыльях фермы' : 'на PA-тауэрах') + ` · макс. ${so?.maxBoxes ?? 16}`;
      },
      get: () => d().sound?.boxes || cfg().sound.boxes,
      set: (v) => upd((c) => { c.sound.boxes = v; }),
      disabled: () => (!ARRAY_SYSTEMS[cfg().sound.system] ? 'только для line array и граунд-стека' : false),
    }),
    counter({
      label: 'Сабы в стеке', min: 0, max: 6,
      sub: () => (cfg().sound.system === 'tripod' ? 'рядом со стойкой, с каждой стороны' : 'с каждой стороны'),
      get: () => cfg().sound.subs, set: (v) => upd((c) => { c.sound.subs = v; }),
      disabled: () => (cfg().sound.system === 'none' ? 'нет звука' : false),
    }),
    counter({
      label: 'Сабы перед сценой', sub: 'линия у сцены', min: 0, max: 10,
      get: () => cfg().sound.frontSubs, set: (v) => upd((c) => { c.sound.frontSubs = v; }),
      disabled: () => (cfg().sound.system === 'none' ? 'нет звука' : false),
    }),
    el('div', { class: 'grid g3' },
      toggle('Фронт-филы', () => cfg().sound.fills, (v) => upd((c) => { c.sound.fills = v; }), { disabled: () => cfg().sound.system === 'none' }),
      toggle('Сайдфилы', () => cfg().sound.sidefills, (v) => upd((c) => { c.sound.sidefills = v; }), { disabled: () => cfg().sound.system === 'none' }),
      toggle('Пульт FOH', () => cfg().sound.foh, (v) => upd((c) => { c.sound.foh = v; }), { disabled: () => cfg().sound.system === 'none' }),
    ),
    readout(() => {
      const s = app.world.parts.pa?.stats;
      const so = d().sound;
      if (!s || !so) return [['Звук', 'нет']];
      const main = { line: s.elements, ground: s.compact, column: s.columns }[so.system] ?? s.tops - s.sidefills * 2;
      return [
        [SYS_MAIN[so.system] || 'Топов', `${main}`],
        ['Сабвуферов', `${s.subs}`],
        ['Фронт-филов / сайдфилов', `${s.fills} / ${s.sidefills}`],
        ['FOH до сцены', s.foh ? `${f1(app.world.items.get('foh')?.z - d().stage.front)} м` : '—'],
      ];
    }),
  ];

  // ---- План ----
  const itemList = el('div', { class: 'items' });
  const selBox = el('div', { class: 'selbox' });
  let listKey = '';

  function renderItems() {
    const items = app.world.itemList();
    const key = items.map((i) => `${i.id}:${i.label}`).join(',');
    if (key !== listKey) {
      listKey = key;
      const cats = {};
      for (const it of items) (cats[it.cat] ||= []).push(it);
      itemList.replaceChildren(...Object.entries(cats).map(([cat, list]) => el('div', { class: 'icat' },
        el('div', { class: 'sub' }, cat),
        el('div', { class: 'chips' }, list.map((it) => {
          const b = el('button', { class: 'chip', type: 'button', onclick: () => app.planner.select(it.id) }, it.label);
          b.dataset.id = it.id;
          return b;
        })),
      )));
      if (!items.length) itemList.append(el('div', { class: 'note' }, 'На сцене пока нечего двигать.'));
    }
    const sel = app.planner.selected;
    for (const b of itemList.querySelectorAll('.chip')) {
      b.classList.toggle('active', b.dataset.id === sel?.id);
      b.classList.toggle('moved', !!cfg().layout[b.dataset.id]);
    }
    if (sel) {
      const f = (v) => f1(v).replace('-', '−');
      const where = sel.light ? { truss: 'на ферме', speaker: `на колонке «${app.world.items.get(sel.hostId)?.label ?? ''}»`, floor: 'на полу' }[sel.mount] : '';
      selBox.replaceChildren(
        el('div', { class: 'selname' }, sel.label),
        el('div', { class: 'selpos' }, `x ${f(sel.x)} м · z ${f(sel.z)} м · ${Math.round(sel.rot)}°${where ? ` · ${where}` : ''}`),
        ...(sel.light ? lightControls(sel) : []),
        el('div', { class: 'grid g3' },
          el('button', { class: 'b', type: 'button', onclick: () => app.planner.rotateSelected(-15) }, '⟲ 15°'),
          el('button', { class: 'b', type: 'button', onclick: () => app.planner.rotateSelected(15) }, '⟳ 15°'),
          el('button', { class: 'b', type: 'button', onclick: () => app.planner.resetSelected() }, 'На место'),
        ),
        sel.id.startsWith('x-')
          ? el('button', { class: 'b wide danger', type: 'button', onclick: () => removeExtra(sel.id) }, 'Убрать прибор')
          : null,
      );
    } else selBox.replaceChildren(el('div', { class: 'note' }, 'Выберите объект на плане или в списке.'));
  }
  reg(renderItems);

  /** Тип и крепление выбранного прибора. */
  function lightControls(it) {
    const typeBtns = FIXTURE_TYPES.map(([k, name]) => el('button', {
      class: `b${it.light.type === k ? ' active' : ''}`, type: 'button',
      onclick: () => setFixtureType(it.id, k),
    }, name));
    const hasTruss = !!d().truss;
    const hasSpeakers = app.world.itemList().some((r) => r.speaker && r.supports?.length);
    const mountBtns = MOUNTS.map(([k, name]) => {
      const off = k === 'truss' && !hasTruss ? 'нет фермы' : k === 'speaker' && !hasSpeakers ? 'нет колонок' : '';
      const b = el('button', {
        class: `b${it.mount === k ? ' active' : ''}`, type: 'button', title: off,
        onclick: () => {
          const err = app.planner.setMountSelected(k);
          if (err) app.toast(err);
        },
      }, name);
      b.disabled = !!off;
      return b;
    });
    return [
      el('div', { class: 'sub' }, 'Прибор'),
      el('div', { class: 'seg grid g3' }, typeBtns),
      el('div', { class: 'sub' }, 'Крепление'),
      el('div', { class: 'seg grid g3' }, mountBtns),
    ];
  }

  function setFixtureType(id, t) {
    upd((c) => {
      const ex = c.extra.find((e) => e.id === id);
      if (ex) {
        ex.t = t;
        return;
      }
      const group = id.split('-')[0];
      const def = c.lights[group]?.type;
      const e = { ...(c.fx[id] || {}) };
      if (t === def) delete e.t;
      else e.t = t;
      if (Object.keys(e).length) c.fx[id] = e;
      else delete c.fx[id];
    });
  }

  function addExtra(t) {
    const c0 = cfg();
    if (c0.extra.length >= MAX_EXTRA) {
      app.toast(`Не больше ${MAX_EXTRA} добавленных приборов`);
      return;
    }
    if (!c0.lights.on) {
      app.toast('Свет выключен — включите его на шаге «Свет»');
      return;
    }
    const n = c0.extra.reduce((m, e) => Math.max(m, Number(e.id.slice(2)) || 0), 0) + 1;
    const id = `x-${n}`;
    upd((c) => { c.extra.push({ id, t }); });
    app.selectSoon(id);
  }

  function removeExtra(id) {
    app.planner.select(null);
    upd((c) => {
      c.extra = c.extra.filter((e) => e.id !== id);
      delete c.layout[id];
      delete c.fx[id];
    });
  }

  const addBox = el('div', { class: 'addfx' },
    el('div', { class: 'sub' }, 'Добавить прибор'),
    el('div', { class: 'seg grid g3' }, FIXTURE_TYPES.map(([k, name, sub]) => el('button', { class: 'b', type: 'button', title: sub, onclick: () => addExtra(k) }, `+ ${name}`))),
  );

  body.plan = () => [
    seg([['2d', 'План сверху'], ['3d', '3D']], () => app.planner.view, (v) => app.setPlanView(v), { cols: 2 }),
    selBox,
    addBox,
    itemList,
    el('button', {
      class: 'b wide', type: 'button',
      onclick: () => app.planner.resetAll(),
    }, 'Вернуть всё на места по умолчанию'),
    note(() => 'Сетка — 1 м, жёлтый пунктир — границы площадки, оранжевый — пояса фермы. Прибор встаёт на то, что под ним: сцену, подиум или верх колонки; на ферме — скользит по поясу, утащите дальше 1,6 м — снимется на пол.'),
  ];

  // ---- Шоу ----
  const fileInput = el('input', { type: 'file', accept: 'audio/*', hidden: true });
  let fileTrack = null;
  let loading = false;
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    if (file.size > 80 * 1024 * 1024) {
      app.toast('Файл больше 80 МБ — возьмите трек покороче');
      return;
    }
    loading = true;
    refresh();
    try {
      fileTrack = await app.audio.loadFile(file);
      app.toast(`Трек разобран: ${Math.round(fileTrack.bpm)} BPM, секций: ${fileTrack.sections.length}`);
    } catch (err) {
      console.warn(err);
      app.toast('Не удалось прочитать аудиофайл');
      app.audio.useBuiltin();
    }
    loading = false;
    refresh();
  });

  const trackBox = el('div', { class: 'track' });
  reg(() => {
    const t = app.audio.track;
    const total = t.sections[t.sections.length - 1].endBeat;
    trackBox.replaceChildren(
      el('div', { class: 'tn' }, loading ? 'Анализ трека…' : t.name),
      el('div', { class: 'tm' }, `${Math.round(t.bpm)} BPM · ${mmss(t.duration)} · ${t.kind === 'file' ? 'ваш файл (только в браузере)' : 'синтез в реальном времени'}`),
      el('div', { class: 'tsec' }, t.sections.map((s) => el('i', {
        style: `flex:${s.endBeat - s.startBeat};background:${SEC_COLORS[s.kind]}`,
        title: `${SECTION_NAMES[s.kind]} · ${s.bars} т.`,
      }))),
      el('div', { class: 'tlegend' }, [...new Set(t.sections.map((s) => s.kind))].map((k) => el('span', {}, el('i', { style: `background:${SEC_COLORS[k]}` }), SECTION_NAMES[k]))),
    );
    void total;
  });

  const titleInput = el('input', { type: 'text', maxlength: 40, placeholder: 'Название шоу на экране', 'aria-label': 'Название шоу' });
  titleInput.addEventListener('input', () => upd((c) => { c.show.title = titleInput.value; }));
  reg(() => {
    if (document.activeElement !== titleInput) titleInput.value = cfg().show.title;
  });

  const consoleMount = el('div', { class: 'console' });
  const specBox = el('div', { class: 'spec' });
  reg(() => {
    specBox.replaceChildren(...app.world.spec().map(([k, v]) => el('div', {}, el('span', {}, k), el('b', {}, v))));
  });

  body.show = () => [
    el('div', { class: 'row' }, el('label', {}, 'На экране'), titleInput),
    sub('Музыка'),
    el('div', { class: 'grid g2' },
      el('button', {
        class: 'b', type: 'button',
        onclick: () => {
          app.audio.useBuiltin();
          refresh();
        },
      }, 'Встроенный трек'),
      el('button', { class: 'b', type: 'button', onclick: () => fileInput.click() }, 'Свой файл…'),
    ),
    fileInput,
    trackBox,
    sub('Камера'),
    seg([['auto', 'Авто-режиссёр'], ['free', 'Свободная']], () => cfg().show.camera, (v) => upd((c) => { c.show.camera = v; }), { cols: 2 }),
    slider({
      label: 'Громкость', min: 0, max: 1, step: 0.01,
      get: () => cfg().show.volume,
      set: (v) => {
        upd((c) => { c.show.volume = v; });
        app.audio.setVolume(v);
      },
      fmt: (v) => `${Math.round(v * 100)}%`,
    }),
    el('button', { class: 'go', type: 'button', onclick: () => app.startShow() }, el('span', {}, '▶'), 'Запустить шоу'),
    el('details', { class: 'fold' }, el('summary', {}, 'Ручной пульт света'), consoleMount),
    el('details', { class: 'fold' }, el('summary', {}, 'Спецификация (райдер)'), specBox, el('div', { class: 'note' }, 'Мощность — ориентировочная оценка для планирования, не замена расчёта.')),
    el('div', { class: 'grid g2 tail' },
      el('button', { class: 'b', type: 'button', onclick: () => app.share() }, 'Скопировать ссылку'),
      el('button', { class: 'b', type: 'button', onclick: () => app.reset() }, 'Новый проект'),
    ),
  ];

  // ---------- Каркас панели ----------

  const nav = el('nav', { class: 'steps', 'aria-label': 'Шаги конструктора' }, STEPS.map((s, i) => {
    const b = el('button', { type: 'button', onclick: () => go(i) }, el('b', {}, String(i + 1).padStart(2, '0')), el('span', {}, s.name));
    return b;
  }));
  const head = el('div', { class: 'step-head' });
  const pages = STEPS.map((s) => el('section', { class: 'page', 'data-step': s.key }, body[s.key]()));
  const content = el('div', { class: 'step-body' }, head, pages);
  const back = el('button', { class: 'b big', type: 'button', onclick: () => go(step - 1) }, '← Назад');
  const next = el('button', { class: 'b big primary', type: 'button', onclick: () => (step === STEPS.length - 1 ? app.startShow() : go(step + 1)) });

  panel.replaceChildren(
    el('header', { class: 'brand' },
      el('div', { class: 'badge kick' }, el('img', { src: 'assets/logo-512.webp', alt: 'Pink Noise' })),
      el('div', { class: 'brand-t' },
        el('div', { class: 'logo' }, el('b', { class: 'pk' }, 'PINK'), el('b', { class: 'nz' }, 'NOISE')),
        el('span', { class: 'brand-sub' }, 'конструктор сцены'),
      ),
      el('span', { class: 'ver' }, 'three.js r187'),
    ),
    nav,
    content,
    el('footer', { class: 'step-nav' }, back, next),
  );

  function go(i) {
    step = Math.max(0, Math.min(STEPS.length - 1, i));
    const s = STEPS[step];
    pages.forEach((p, k) => {
      p.hidden = k !== step;
    });
    [...nav.children].forEach((b, k) => {
      b.classList.toggle('active', k === step);
      b.classList.toggle('done', k < step);
      b.setAttribute('aria-current', k === step ? 'step' : 'false');
    });
    head.replaceChildren(el('div', { class: 'num' }, String(step + 1).padStart(2, '0')), el('h2', {}, s.title));
    back.disabled = step === 0;
    next.textContent = step === STEPS.length - 1 ? '▶ Запуск' : `${STEPS[step + 1].name} →`;
    content.scrollTop = 0;
    try {
      localStorage.setItem('dos-stage-step-v1', String(step));
    } catch {
      /* без сохранения шага */
    }
    app.setHint(HINTS[s.key]);
    app.enterStep(s.key);
    refresh();
  }

  function refresh() {
    for (const u of updaters) u();
  }

  return {
    go,
    refresh,
    consoleMount,
    get step() {
      return STEPS[step].key;
    },
    get stepIndex() {
      return step;
    },
    STEPS,
  };
}
