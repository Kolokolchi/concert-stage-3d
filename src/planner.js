import * as THREE from 'three';
import { FX } from './fixtures.js';
import { boundsOf, clamp, round } from './util.js';
import { VENUES } from './config.js';

const ROT_STEP = 15;

/**
 * Редактор расстановки. В режиме «План» — ортографический вид сверху со своим сдвигом и зумом;
 * в режиме «3D» — перетаскивание объектов прямо в перспективе поверх OrbitControls.
 * Двигать можно всё, что мир отдал как items: бэклайн, стойки света, головы на полу, звук, FOH.
 */
export class Planner {
  constructor({ renderer, scene, world, camera, controls, env, onSelect, onMoved, onCommit, getViewShift }) {
    this.renderer = renderer;
    this.scene = scene;
    this.world = world;
    this.persp = camera;
    this.controls = controls;
    this.env = env;
    this.onSelect = onSelect;
    this.onMoved = onMoved;
    this.onCommit = onCommit;
    this.getViewShift = getViewShift;
    this.canvas = renderer.domElement;

    this.editing = false;
    this.view = '2d';
    this.selected = null;
    this.hover = null;
    this.drag = null;
    this.pan = null;
    this.snap = 0.1;
    this.viewH = 60;

    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
    this.ortho.up.set(0, 0, -1);
    this.ortho.position.set(0, 200, 10);
    this.ortho.lookAt(0, 0, 10);

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._v = new THREE.Vector3();
    this._box = new THREE.Box3();

    // Вспомогательная графика плана
    this.helpers = new THREE.Group();
    this.helpers.name = 'plan-helpers';
    this.helpers.visible = false;
    scene.add(this.helpers);

    this.selBox = new THREE.Box3Helper(new THREE.Box3(), 0xff6a1a);
    this.selBox.material.depthTest = false;
    this.selBox.material.toneMapped = false;
    this.selBox.material.fog = false;
    this.selBox.renderOrder = 10;
    this.selBox.visible = false;
    this.selBox.userData.noBounds = true;
    scene.add(this.selBox);

    this.hoverBox = new THREE.Box3Helper(new THREE.Box3(), 0xffffff);
    this.hoverBox.material.transparent = true;
    this.hoverBox.material.opacity = 0.35;
    this.hoverBox.material.depthTest = false;
    this.hoverBox.material.toneMapped = false;
    this.hoverBox.material.fog = false;
    this.hoverBox.visible = false;
    scene.add(this.hoverBox);

    this.label = document.getElementById('plan-label');
    this.scale = document.getElementById('plan-scale');

    this._saved = null;
    this._gridKey = '';
    this._bind();
  }

  get is2D() {
    return this.editing && this.view === '2d';
  }

  /** Камера, которой сейчас рисуется кадр. */
  get camera() {
    return this.is2D ? this.ortho : this.persp;
  }

  setEditing(on) {
    if (on === this.editing) return;
    this.editing = on;
    if (!on) this.select(null);
    this._applyMode();
  }

  setView(view) {
    if (view === this.view) return;
    this.view = view;
    this._applyMode();
  }

  _applyMode() {
    const flat = this.is2D;
    if (flat && !this._saved) {
      this._saved = { house: this.env.house, fog: this.scene.fog.density, beams: FX.beams };
      this.env.house = Math.max(0.9, this.env.house);
      this.scene.fog.density = 0;
      FX.beams = false;
      this.fit();
    } else if (!flat && this._saved) {
      this.env.house = this._saved.house;
      this.scene.fog.density = this.world.parts.venue?.fog?.[1] ?? this._saved.fog;
      FX.beams = this._saved.beams;
      this._saved = null;
    }
    this.controls.enabled = !flat;
    this.helpers.visible = flat;
    this._overhead(flat);
    this.canvas.style.cursor = '';
    document.body.classList.toggle('plan-2d', flat);
    document.body.classList.toggle('plan-edit', this.editing);
    this._updateSel();
  }

  _overhead(hidden) {
    for (const o of this.world.overhead()) o.visible = !hidden;
  }

  /** После пересборки мира: обновить сетку, выбор и скрытые объекты. */
  refresh(venueChanged = false) {
    const d = this.world.d;
    const key = JSON.stringify([d.venue.type, d.venue.z0, d.truss]);
    if (key !== this._gridKey) {
      this._gridKey = key;
      this._buildGrid();
    }
    if (this.selected && !this.world.items.has(this.selected.id)) this.select(null);
    else if (this.selected) this.selected = this.world.items.get(this.selected.id);
    this.hover = null;
    if (this.is2D) this._overhead(true);
    if (venueChanged && this.is2D) this.fit();
    if (this._saved && venueChanged) this._saved.fog = this.world.parts.venue?.fog?.[1] ?? this._saved.fog;
    this._updateSel();
  }

  _buildGrid() {
    for (const c of [...this.helpers.children]) {
      c.geometry?.dispose();
      c.material?.dispose();
      c.removeFromParent();
    }
    const v = this.world.d.venue;
    const w = v.x1 - v.x0;
    const dz = v.z1 - v.z0;
    const cz = (v.z0 + v.z1) / 2;
    const mk = (step, opacity) => {
      const size = Math.ceil(Math.max(w, dz) / step) * step + step * 2;
      const g = new THREE.GridHelper(size, size / step, 0xffffff, 0xffffff);
      g.material.transparent = true;
      g.material.opacity = opacity;
      g.material.depthWrite = false;
      g.material.toneMapped = false;
      g.material.fog = false;
      g.position.set(0, 0.03, round(cz, step));
      return g;
    };
    this.helpers.add(mk(1, 0.07), mk(5, 0.16));
    // контур площадки
    const pts = [
      [v.x0, v.z0], [v.x1, v.z0], [v.x1, v.z1], [v.x0, v.z1], [v.x0, v.z0],
    ].map(([x, z]) => new THREE.Vector3(x, 0.05, z));
    const outline = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({ color: 0xffd21a, dashSize: 1, gapSize: 0.6, toneMapped: false, fog: false }),
    );
    outline.computeLineDistances();
    this.helpers.add(outline);
    // пояса фермы — куда можно повесить прибор (на плане сама ферма скрыта)
    const chords = this.world.trussChords();
    if (chords.length) {
      const seg = [];
      for (const c of chords) {
        const ex = c.x1 === c.x0 ? 0 : 0.4;
        const ez = c.z1 === c.z0 ? 0 : 0.4;
        for (const off of [-0.2, 0.2]) {
          const ox = c.x1 === c.x0 ? off : 0;
          const oz = c.z1 === c.z0 ? off : 0;
          seg.push(new THREE.Vector3(c.x0 - ex + ox, 0.06, c.z0 - ez + oz), new THREE.Vector3(c.x1 + ex + ox, 0.06, c.z1 + ez + oz));
        }
      }
      const truss = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(seg),
        new THREE.LineDashedMaterial({ color: 0xff8c1a, dashSize: 0.35, gapSize: 0.2, transparent: true, opacity: 0.75, toneMapped: false, fog: false }),
      );
      truss.computeLineDistances();
      this.helpers.add(truss);
    }
  }

  /** Вписать в кадр сцену и ближнюю часть зала. */
  fit() {
    const d = this.world.d;
    const S = d.stage;
    const halfX = Math.max(S.hw + 6, d.truss?.wings ? d.truss.wingX + 2 : 0, d.sound ? d.sound.paX + 3 : 0);
    const z0 = Math.max(d.venue.z0, -(d.truss?.halfZ ?? S.front) - 3);
    const z1 = Math.min(d.venue.z1, Math.max(d.foh.z + 4, d.audience.z0 + 8));
    const { w, h, shift } = this._viewport();
    const freeW = w - shift * 2;
    const boxW = halfX * 2;
    const boxH = z1 - z0;
    // высота кадра в метрах, чтобы и ширина, и глубина влезли в свободную часть экрана
    this.viewH = Math.max(boxH, (boxW * h) / Math.max(200, freeW)) * 1.08;
    this.ortho.zoom = 1;
    this.ortho.position.set(0, 200, (z0 + z1) / 2);
    this.resize();
  }

  _viewport() {
    const r = this.canvas.getBoundingClientRect();
    return { w: r.width || window.innerWidth, h: r.height || window.innerHeight, shift: this.getViewShift() };
  }

  resize() {
    const { w, h, shift } = this._viewport();
    const aspect = w / h;
    const o = this.ortho;
    o.top = this.viewH / 2;
    o.bottom = -this.viewH / 2;
    o.left = (-this.viewH * aspect) / 2;
    o.right = (this.viewH * aspect) / 2;
    if (shift) o.setViewOffset(w, h, shift, 0, w, h);
    else o.clearViewOffset();
    o.updateProjectionMatrix();
  }

  // ---------- Выбор и перемещение ----------

  select(id) {
    const it = id ? this.world.items.get(id) : null;
    this.selected = it || null;
    this._updateSel();
    this.onSelect?.(this.selected);
  }

  rotateSelected(delta) {
    const it = this.selected;
    if (!it) return;
    let r = (it.rot + delta) % 360;
    if (r > 180) r -= 360;
    if (r < -180) r += 360;
    this.world.moveItem(it.id, it.x, it.z, r);
    this._afterMove(true);
  }

  nudgeSelected(dx, dz) {
    const it = this.selected;
    if (!it) return;
    this.world.moveItem(it.id, it.x + dx, it.z + dz, it.rot);
    this._afterMove(true);
  }

  /** Крепление выбранного прибора: 'floor' | 'speaker' | 'truss'. Возвращает текст ошибки или null. */
  setMountSelected(m) {
    const it = this.selected;
    if (!it) return null;
    const err = this.world.setMount(it.id, m);
    if (!err) this._afterMove(true);
    return err;
  }

  resetSelected() {
    const it = this.selected;
    if (!it) return;
    this.world.resetItem(it.id);
    this._afterMove(true);
  }

  resetAll() {
    this.world.resetLayout();
    this._afterMove(true);
  }

  _afterMove(commit) {
    this._updateSel();
    this.onMoved?.(this.selected);
    if (commit) this.onCommit?.(this.selected);
  }

  _updateSel() {
    const it = this.selected;
    this.selBox.visible = !!(it && this.editing);
    if (this.selBox.visible) boundsOf(it.object, this.selBox.box).expandByScalar(0.08);
    const h = this.hover;
    this.hoverBox.visible = !!(h && this.editing && h !== it);
    if (this.hoverBox.visible) boundsOf(h.object, this.hoverBox.box).expandByScalar(0.05);
  }

  _setNdc(e) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
  }

  _pick(e) {
    this._setNdc(e);
    const objs = this.world.itemList().map((it) => it.object);
    const hits = this.raycaster.intersectObjects(objs, true);
    for (const h of hits) {
      let o = h.object;
      while (o && o.userData.itemId === undefined) o = o.parent;
      if (o) return this.world.items.get(o.userData.itemId) || null;
    }
    return null;
  }

  _ground(e, y = 0) {
    this._setNdc(e);
    this.plane.constant = -y;
    return this.raycaster.ray.intersectPlane(this.plane, this._v) ? this._v.clone() : null;
  }

  _bind() {
    const c = this.canvas;

    // захват раньше OrbitControls: если под курсором объект — тащим его, а не вращаем камеру
    window.addEventListener('pointerdown', (e) => {
      if (!this.editing || e.target !== c) return;
      const it = e.button === 0 ? this._pick(e) : null;
      if (it) {
        e.stopImmediatePropagation();
        e.preventDefault();
        const y = this.is2D ? 0 : it.object.position.y;
        const p = this._ground(e, y);
        if (!p) return;
        this.select(it.id);
        this.drag = { it, y, dx: it.x - p.x, dz: it.z - p.z, moved: false, x0: e.clientX, y0: e.clientY };
        c.setPointerCapture(e.pointerId);
        c.style.cursor = 'grabbing';
        return;
      }
      if (this.is2D) {
        e.stopImmediatePropagation();
        this.pan = { x: e.clientX, y: e.clientY, moved: false };
        c.setPointerCapture(e.pointerId);
        c.style.cursor = 'move';
      }
    }, { capture: true });

    c.addEventListener('pointermove', (e) => {
      if (!this.editing) return;
      if (this.drag) {
        const D = this.drag;
        if (!D.moved && Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < 3) return;
        D.moved = true;
        const p = this._ground(e, D.y);
        if (!p) return;
        let x = p.x + D.dx;
        let z = p.z + D.dz;
        if (!e.altKey) {
          x = round(x, this.snap);
          z = round(z, this.snap);
        }
        this.world.moveItem(D.it.id, x, z, D.it.rot, true);
        this._afterMove(false);
        return;
      }
      if (this.pan) {
        const dx = e.clientX - this.pan.x;
        const dy = e.clientY - this.pan.y;
        if (Math.abs(dx) + Math.abs(dy) > 2) this.pan.moved = true;
        this.pan.x = e.clientX;
        this.pan.y = e.clientY;
        const { h } = this._viewport();
        const wpp = this.viewH / this.ortho.zoom / h;
        this.ortho.position.x -= dx * wpp;
        this.ortho.position.z -= dy * wpp;
        this._clampPan();
        return;
      }
      if (e.buttons) return;
      const it = this._pick(e);
      if (it !== this.hover) {
        this.hover = it;
        this._updateSel();
      }
      c.style.cursor = it ? 'grab' : this.is2D ? 'default' : '';
    });

    const end = (e) => {
      if (this.drag) {
        const moved = this.drag.moved;
        this.drag = null;
        c.style.cursor = 'grab';
        if (moved) this._afterMove(true);
      } else if (this.pan) {
        if (!this.pan.moved && e.type === 'pointerup') this.select(null);
        this.pan = null;
        c.style.cursor = 'default';
      }
      if (c.hasPointerCapture?.(e.pointerId)) c.releasePointerCapture(e.pointerId);
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);

    c.addEventListener('wheel', (e) => {
      if (!this.is2D) return;
      e.preventDefault();
      const before = this._ground(e);
      const o = this.ortho;
      o.zoom = clamp(o.zoom * Math.exp(-e.deltaY * 0.0015), 0.25, 12);
      o.updateProjectionMatrix();
      const after = this._ground(e);
      if (before && after) {
        o.position.x += before.x - after.x;
        o.position.z += before.z - after.z;
      }
      this._clampPan();
    }, { passive: false });
  }

  _clampPan() {
    const v = this.world.d.venue;
    const o = this.ortho.position;
    o.x = clamp(o.x, v.x0 - 10, v.x1 + 10);
    o.z = clamp(o.z, v.z0 - 10, v.z1 + 10);
  }

  /** Клавиши редактора. true — клавиша обработана. */
  onKey(e) {
    if (!this.editing) return false;
    const k = e.key.toLowerCase();
    const step = e.shiftKey ? 1 : 0.1;
    const rot = e.shiftKey ? 5 : ROT_STEP;
    if (k === 'q' || k === 'й') this.rotateSelected(-rot);
    else if (k === 'e' || k === 'у') this.rotateSelected(rot);
    else if (k === 'r' || k === 'к') this.resetSelected();
    else if (k === 'escape') this.select(null);
    else if (k === 'f' || k === 'а') this.fit();
    else if (k === 'arrowleft' && this.selected) this.nudgeSelected(-step, 0);
    else if (k === 'arrowright' && this.selected) this.nudgeSelected(step, 0);
    else if (k === 'arrowup' && this.selected) this.nudgeSelected(0, -step);
    else if (k === 'arrowdown' && this.selected) this.nudgeSelected(0, step);
    else return false;
    e.preventDefault();
    return true;
  }

  /** Каждый кадр: подпись выбранного объекта и масштабная линейка. */
  update() {
    const it = this.selected;
    if (this.label) {
      if (it && this.editing) {
        const b = this.selBox.box;
        this._v.set((b.min.x + b.max.x) / 2, b.max.y, this.is2D ? b.min.z : (b.min.z + b.max.z) / 2).project(this.camera);
        const { w, h } = this._viewport();
        const x = (this._v.x * 0.5 + 0.5) * w;
        const y = (-this._v.y * 0.5 + 0.5) * h;
        const f = (v) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',').replace('-', '−');
        const where = it.light ? { truss: ' · на ферме', speaker: ' · на колонке', floor: ' · на полу' }[it.mount] || '' : '';
        this.label.innerHTML = `<b></b><span>x ${f(it.x)} · z ${f(it.z)} · ${Math.round(it.rot)}°${where}</span>`;
        this.label.firstChild.textContent = it.label;
        this.label.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -130%)`;
        this.label.hidden = this._v.z > 1;
      } else this.label.hidden = true;
    }
    if (this.scale) {
      this.scale.hidden = !this.is2D;
      if (this.is2D) {
        const { h } = this._viewport();
        const ppm = (h * this.ortho.zoom) / this.viewH;
        const m = [1, 2, 5, 10, 20, 50].find((s) => s * ppm >= 70) || 50;
        this.scale.style.width = `${Math.round(m * ppm)}px`;
        this.scale.dataset.m = `${m} м`;
      }
    }
  }

  /** Подсказка для HUD: подпись площадки в плане. */
  venueName() {
    return VENUES[this.world.cfg.venue.type].name;
  }
}
