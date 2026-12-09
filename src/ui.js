import { GROUPS, GROUP_NAMES, COLOR_MODES, DIM_MODES, MOVE_MODES, FOCUS_POINTS, PALETTE, PRESETS } from './show.js';
import { LED_MODES } from './led.js';

// ---------- DOM-помощники ----------

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null) node.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null) node.append(c);
  return node;
}

function section(title, ...children) {
  return el('div', { class: 'sec' }, el('div', { class: 'sec-title' }, title), ...children);
}

/**
 * Пульт управления. Всё состояние — в show.state; UI только читает и пишет его.
 */
export function buildUI({ show, led, camera, env }) {
  const panel = document.getElementById('panel');
  const updaters = [];
  let tab = 'all';
  const G = () => show.state.groups[tab === 'all' ? 'front' : tab];

  const toastEl = el('div', { id: 'toast' });
  document.body.append(toastEl);
  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1600);
  }

  // Ручное вмешательство забирает управление у авто-шоу
  function takeControl() {
    if (show.state.auto) {
      show.state.auto = false;
      toast('Авто-шоу выключено — управление у вас');
      refresh();
    }
  }

  function setGroup(key, value) {
    takeControl();
    show.set(tab, key, value);
    refresh();
  }

  // ---- Контролы ----

  function seg(options, get, set, cols = 3) {
    const buttons = options.map(([value, label]) => {
      const b = el('button', { class: 'b', type: 'button', onclick: () => set(value) }, label);
      b.dataset.value = value;
      return b;
    });
    updaters.push(() => {
      const cur = String(get());
      buttons.forEach((b) => b.classList.toggle('active', b.dataset.value === cur));
    });
    return el('div', { class: `grid g${cols}` }, buttons);
  }

  function slider(label, min, max, step, get, set, fmt = (v) => v) {
    const input = el('input', { type: 'range', min, max, step });
    const val = el('span', { class: 'val' });
    input.addEventListener('input', () => {
      const v = Number(input.value);
      set(v);
      val.textContent = fmt(v);
    });
    updaters.push(() => {
      const v = get();
      if (document.activeElement !== input) input.value = v;
      val.textContent = fmt(v);
    });
    return el('div', { class: 'row' }, el('label', {}, label), input, val);
  }

  function toggle(label, get, set, extraClass = '') {
    const b = el('button', { class: `b big ${extraClass}`, type: 'button', onclick: () => set(!get()) }, label);
    updaters.push(() => b.classList.toggle('active', !!get()));
    return b;
  }

  function hold(label, key, onDown, onUp) {
    const b = el('button', { class: 'b big hold', type: 'button', title: `Удерживать (${key})` }, label);
    const down = (e) => {
      e.preventDefault();
      b.classList.add('pressed');
      onDown();
    };
    const up = () => {
      b.classList.remove('pressed');
      onUp();
    };
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointerleave', up);
    b.addEventListener('pointercancel', up);
    return b;
  }

  // ---- Шапка ----
  panel.append(
    el('div', { class: 'brand' }, el('h1', {}, 'Пульт'), el('span', {}, 'three.js · r187')),
  );

  // ---- Шоу ----
  const bpmInput = el('input', { type: 'number', min: 40, max: 220, step: 1 });
  bpmInput.addEventListener('change', () => {
    show.state.bpm = Math.min(220, Math.max(40, Number(bpmInput.value) || 120));
    refresh();
  });
  updaters.push(() => {
    if (document.activeElement !== bpmInput) bpmInput.value = show.state.bpm;
  });
  panel.append(
    section(
      'Шоу',
      el('div', { class: 'grid g2' },
        toggle('▶ Авто-шоу', () => show.state.auto, (v) => {
          show.state.auto = v;
          if (v && show.presetIndex < 0) show.applyPreset(0);
          toast(v ? 'Авто-шоу: смена сцены каждые 8 тактов' : 'Авто-шоу выключено');
          refresh();
        }),
        toggle('■ Блэкаут', () => show.state.blackout, (v) => {
          show.state.blackout = v;
          refresh();
        }, 'warn'),
      ),
      el('div', { class: 'row' },
        el('label', {}, 'Темп, BPM'),
        bpmInput,
        el('button', { class: 'b', type: 'button', style: 'flex:1', onclick: () => { show.tap(); refresh(); } }, 'TAP — стучать в такт'),
      ),
      slider('Мастер', 0, 1, 0.01, () => show.state.master, (v) => { show.state.master = v; }, (v) => `${Math.round(v * 100)}%`),
    ),
  );

  // ---- Пресеты ----
  const presetButtons = PRESETS.map((p, i) => {
    const b = el('button', {
      class: 'b preset', type: 'button', 'data-key': i + 1,
      onclick: () => { show.state.auto = false; show.applyPreset(i); refresh(); },
    }, p.name);
    return b;
  });
  updaters.push(() => presetButtons.forEach((b, i) => b.classList.toggle('active', i === show.presetIndex)));
  panel.append(section('Сцены (1–8)', el('div', { class: 'grid g4' }, presetButtons)));

  // ---- Эффекты ----
  panel.append(
    section(
      'Эффекты',
      el('div', { class: 'grid g2' },
        hold('Блайндер · B', 'B', () => { show.blinderHold = true; }, () => { show.blinderHold = false; }),
        hold('Строб · S', 'S', () => { show.strobeHold = true; }, () => { show.strobeHold = false; }),
      ),
    ),
  );

  // ---- Приборы ----
  const tabButtons = ['all', ...GROUPS].map((g) => {
    const b = el('button', { class: 'b', type: 'button', onclick: () => { tab = g; refresh(); } }, GROUP_NAMES[g]);
    b.dataset.value = g;
    return b;
  });
  updaters.push(() => tabButtons.forEach((b) => b.classList.toggle('active', b.dataset.value === tab)));

  const colorA = el('input', { type: 'color' });
  const colorB = el('input', { type: 'color' });
  colorA.addEventListener('input', () => setGroup('colorA', colorA.value));
  colorB.addEventListener('input', () => setGroup('colorB', colorB.value));
  updaters.push(() => {
    colorA.value = G().colorA;
    colorB.value = G().colorB;
  });
  const swatches = el('div', { class: 'swatches' }, PALETTE.map((c) => el('div', {
    class: 'sw', style: `background:${c}`, title: 'ЛКМ — цвет A, ПКМ — цвет B',
    onclick: () => setGroup('colorA', c),
    oncontextmenu: (e) => { e.preventDefault(); setGroup('colorB', c); },
  })));

  const focusSelect = el('select', {}, Object.entries(FOCUS_POINTS).map(([k, v]) => el('option', { value: k }, v.name)));
  focusSelect.addEventListener('change', () => setGroup('focus', focusSelect.value));
  updaters.push(() => {
    focusSelect.value = G().focus;
    focusSelect.disabled = G().move !== 'focus';
  });

  panel.append(
    section(
      'Приборы',
      el('div', { class: 'tabs' }, tabButtons),
      el('div', { class: 'note' }, 'Фронт — 6 wash на передней ферме · Середина — 6 beam на средней ферме · Пол — 6 beam перед LED'),

      el('div', { class: 'sub' }, 'Цвет'),
      seg(COLOR_MODES, () => G().colorMode, (v) => setGroup('colorMode', v), 3),
      el('div', { class: 'row' }, el('label', {}, 'Цвет A / B'), colorA, colorB),
      el('div', { class: 'row' }, swatches),

      el('div', { class: 'sub' }, 'Яркость'),
      seg(DIM_MODES, () => G().dimMode, (v) => setGroup('dimMode', v), 3),
      slider('Уровень', 0, 1, 0.01, () => G().intensity, (v) => setGroup('intensity', v), (v) => `${Math.round(v * 100)}%`),

      el('div', { class: 'sub' }, 'Движение'),
      seg(MOVE_MODES, () => G().move, (v) => setGroup('move', v), 3),
      el('div', { class: 'row' }, el('label', {}, 'Точка фокуса'), focusSelect),
      slider('Поворот', -180, 180, 1, () => G().yaw, (v) => setGroup('yaw', v), (v) => `${v}°`),
      slider('Наклон', -90, 90, 1, () => G().pitch, (v) => setGroup('pitch', v), (v) => `${v}°`),
      slider('Размах', 0, 1, 0.01, () => G().size, (v) => setGroup('size', v), (v) => `${Math.round(v * 100)}%`),
      slider('Скорость', 0.25, 4, 0.25, () => G().speed, (v) => setGroup('speed', v), (v) => `×${v}`),
      slider('Фаза', 0, 1, 0.01, () => G().spread, (v) => setGroup('spread', v), (v) => `${Math.round(v * 100)}%`),

      el('div', { class: 'sub' }, 'Луч'),
      slider('Зум', 2, 45, 0.5, () => G().zoom, (v) => setGroup('zoom', v), (v) => `${v}°`),
      el('div', { class: 'note' }, 'Поворот 0° — в зал, 180° — на сцену. Наклон −90° — вниз, +90° — вверх.'),
    ),
  );

  // ---- LED ----
  const ledText = el('input', { type: 'text', value: 'LIVE', maxlength: 40, placeholder: 'Текст (| — новая строка)' });
  ledText.addEventListener('input', () => led.setText(ledText.value));
  panel.append(
    section(
      'LED-экран',
      seg(LED_MODES.map((m) => [m.id, m.name]), () => led.mode, (v) => { takeControl(); led.mode = Number(v); refresh(); }, 4),
      slider('Яркость', 0, 1.5, 0.01, () => led.brightness, (v) => { led.brightness = v; }, (v) => `${Math.round(v * 100)}%`),
      el('div', { class: 'row' }, el('label', {}, 'Текст'), ledText),
      el('div', { class: 'note' }, 'Цвета экрана следуют за группой «Середина».'),
    ),
  );

  // ---- Атмосфера ----
  panel.append(
    section(
      'Атмосфера',
      slider('Дым (haze)', 0, 1, 0.01, () => show.state.haze, (v) => { show.state.haze = v; }, (v) => `${Math.round(v * 100)}%`),
      slider('Свечение', 0, 2, 0.01, () => env.bloom, (v) => { env.bloom = v; }, (v) => v.toFixed(2)),
      slider('Дежурный свет', 0, 1, 0.01, () => env.house, (v) => { env.house = v; }, (v) => `${Math.round(v * 100)}%`),
      el('div', { class: 'grid g2' },
        toggle('Публика', () => env.crowd, (v) => { env.crowd = v; refresh(); }),
        toggle('Танцуют', () => env.dance, (v) => { env.dance = v; refresh(); }),
      ),
    ),
  );

  // ---- Камера ----
  const camButtons = camera.presets.map((p, i) => {
    const b = el('button', { class: 'b', type: 'button', onclick: () => { camera.go(i); refresh(); } }, p.name);
    return b;
  });
  updaters.push(() => camButtons.forEach((b, i) => b.classList.toggle('active', i === camera.current)));
  panel.append(
    section(
      'Камера',
      el('div', { class: 'grid g3' }, camButtons),
      el('div', { class: 'grid g2', style: 'margin-top:4px' },
        toggle('⟳ Облёт', () => camera.orbit, (v) => { camera.orbit = v; refresh(); }),
        el('button', { class: 'b big', type: 'button', onclick: () => camera.next() }, 'Следующий ракурс · C'),
      ),
    ),
  );

  function refresh() {
    for (const u of updaters) u();
    const hudScene = document.getElementById('hud-scene');
    if (hudScene) {
      const name = show.presetIndex >= 0 ? PRESETS[show.presetIndex].name : 'Ручной';
      hudScene.textContent = (show.state.blackout ? 'Блэкаут · ' : '') + name + (show.state.auto ? ' · авто' : '');
    }
    const hudBpm = document.getElementById('hud-bpm');
    if (hudBpm) hudBpm.textContent = `${show.state.bpm} BPM`;
  }

  show.onChange(() => refresh());

  // ---- Клавиатура ----
  const isTyping = () => {
    const a = document.activeElement;
    return a && (a.tagName === 'INPUT' && a.type !== 'range' && a.type !== 'color' || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA');
  };
  window.addEventListener('keydown', (e) => {
    if (isTyping() || e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === ' ') {
      e.preventDefault();
      show.state.auto = !show.state.auto;
      if (show.state.auto && show.presetIndex < 0) show.applyPreset(0);
      toast(show.state.auto ? 'Авто-шоу включено' : 'Авто-шоу выключено');
      refresh();
    } else if (k === 'b' || k === 'и') show.blinderHold = true;
    else if (k === 's' || k === 'ы') show.strobeHold = true;
    else if (k === 'h' || k === 'р') document.body.classList.toggle('panel-hidden');
    else if (k === 'c' || k === 'с') { camera.next(); refresh(); }
    else if (k === 'x' || k === 'ч') { show.state.blackout = !show.state.blackout; refresh(); }
    else if (k === 't' || k === 'е') { show.tap(); refresh(); }
    else if (/^[1-8]$/.test(k)) { show.state.auto = false; show.applyPreset(Number(k) - 1); refresh(); }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'b' || k === 'и') show.blinderHold = false;
    if (k === 's' || k === 'ы') show.strobeHold = false;
  });
  window.addEventListener('blur', () => {
    show.blinderHold = false;
    show.strobeHold = false;
  });

  document.getElementById('panel-toggle').addEventListener('click', () => document.body.classList.toggle('panel-hidden'));

  refresh();
  return { refresh, toast };
}
