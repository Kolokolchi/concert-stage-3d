import { el } from './util.js';

const SEC_COLORS = { intro: '#3a6df0', groove: '#2bb673', build: '#ffd21a', drop: '#ff3d6e', break: '#8a5cff', outro: '#5f6b7a' };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

/** Оверлей презентации: название, секция, прогресс с разметкой трека, пауза, камера, выход. */
export function createOverlay({ onPause, onCamera, onExit, onAgain }) {
  const title = el('div', { class: 'ov-title' });
  const section = el('div', { class: 'ov-sec' });
  const time = el('div', { class: 'ov-time' });
  const marks = el('div', { class: 'ov-marks' });
  const fill = el('div', { class: 'ov-fill' });
  const head = el('div', { class: 'ov-head' });
  const play = el('button', { class: 'ov-btn', type: 'button', title: 'Пауза (Пробел)', onclick: onPause }, '❚❚');
  const camAuto = el('button', { class: 'ov-btn', type: 'button', onclick: () => onCamera('auto') }, 'Авто-камера');
  const camFree = el('button', { class: 'ov-btn', type: 'button', onclick: () => onCamera('free') }, 'Свободная');
  const exit = el('button', { class: 'ov-btn', type: 'button', title: 'Выход (Esc)', onclick: onExit }, '✕ Выход');
  const end = el('div', { class: 'ov-end', hidden: true },
    el('div', { class: 'ov-end-t' }, 'Шоу окончено'),
    el('div', { class: 'grid g2' },
      el('button', { class: 'ov-btn', type: 'button', onclick: onAgain }, '↻ Ещё раз'),
      el('button', { class: 'ov-btn hot', type: 'button', onclick: onExit }, '← В конструктор'),
    ),
  );

  const root = el('div', { id: 'show-ui', hidden: true },
    el('div', { class: 'ov-top' },
      el('div', { class: 'badge kick' }, el('img', { src: 'assets/logo-512.webp', alt: 'Pink Noise' })),
      el('div', { class: 'ov-col' }, el('div', { class: 'ov-live' }, el('i', {}), 'LIVE'), title, section),
    ),
    end,
    el('div', { class: 'ov-bar' },
      play,
      time,
      el('div', { class: 'ov-progress' }, marks, fill, head),
      el('div', { class: 'ov-cam' }, camAuto, camFree),
      exit,
    ),
  );
  document.body.append(root);

  let marksKey = '';

  function update(info) {
    const active = info.state !== 'idle';
    root.hidden = !active;
    document.body.classList.toggle('presenting', active);
    if (!active) return;
    title.textContent = info.title;
    section.textContent = info.section;
    const dur = info.duration || 1;
    time.textContent = `${mmss(info.time)} / ${mmss(dur)}`;
    const p = Math.min(1, info.time / dur);
    fill.style.width = `${p * 100}%`;
    head.style.left = `${p * 100}%`;
    play.textContent = info.state === 'paused' ? '▶' : '❚❚';
    play.disabled = info.state !== 'playing' && info.state !== 'paused';
    camAuto.classList.toggle('on', info.cameraMode === 'auto');
    camFree.classList.toggle('on', info.cameraMode === 'free');
    end.hidden = !(info.state === 'ended' && info.endT > 1.2);
    root.classList.toggle('preroll', info.state === 'preroll');

    const key = `${info.trackName}|${info.sections.length}`;
    if (key !== marksKey) {
      marksKey = key;
      const spb = 60 / info.bpm;
      marks.replaceChildren(...info.sections.map((s) => {
        const t0 = info.offset + s.startBeat * spb;
        const t1 = info.offset + s.endBeat * spb;
        return el('i', { style: `left:${(t0 / dur) * 100}%;width:${((t1 - t0) / dur) * 100}%;background:${SEC_COLORS[s.kind]}` });
      }));
    }
  }

  return { update, root };
}
