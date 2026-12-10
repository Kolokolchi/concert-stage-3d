import * as THREE from 'three';

export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const smooth = (t) => t * t * (3 - 2 * t);
export const round = (v, step = 0.01) => Math.round(v / step) * step;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Пометить геометрию/материал как общий: при пересборке сцены он не освобождается. */
export function shared(obj) {
  obj.userData.shared = true;
  return obj;
}

/** Освободить GPU-ресурсы поддерева (кроме общих) и отцепить его от родителя. */
export function disposeObject(root) {
  if (!root) return;
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    // геометрия спрайтов общая на весь three.js — её не трогаем
    if (o.geometry && !o.isSprite && !o.geometry.userData.shared) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.userData.shared) continue;
      if (m.userData.ownMaps) for (const t of m.userData.ownMaps) t.dispose();
      m.dispose();
    }
  });
  root.removeFromParent();
}

const _box = new THREE.Box3();

/** Габариты объекта в мире без лучей, бликов и прочих «невидимых» частей. */
export function boundsOf(object, target = new THREE.Box3()) {
  target.makeEmpty();
  object.updateWorldMatrix(true, true);
  (function walk(o) {
    if (!o.visible || o.userData.noBounds) return;
    if (o.isInstancedMesh) {
      o.computeBoundingBox();
      target.union(_box.copy(o.boundingBox).applyMatrix4(o.matrixWorld));
    } else if (o.isMesh && o.geometry) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      target.union(_box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    }
    for (const c of o.children) walk(c);
  })(object);
  return target;
}

/** Мини-конструктор DOM. */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}
