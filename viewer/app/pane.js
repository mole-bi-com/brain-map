// One 3D view: parts, picking, highlight, explode, camera. World: +X anatomical left, +Y up, +Z front.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const HI = new THREE.Color('#FFE066');
const FOV = 28;
const ID_SCALE = 4; // the visibility pass is drawn at a quarter of the pane size
const ruler = document.createElement('canvas').getContext('2d');
ruler.font = '12px "Apple SD Gothic Neo", system-ui, sans-serif';

export class Pane {
  constructor(el) {
    this.el = el;
    this.labelBox = el.querySelector('.labels');
    this.msgEl = el.querySelector('.msg');
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 500);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.prepend(this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#555555', 1.7));
    const key = new THREE.DirectionalLight('#ffffff', 1.9);
    key.position.set(0.5, 0.9, 0.7);
    this.camera.add(key);
    this.scene.add(this.camera);
    this.lines = new THREE.Group();
    this.scene.add(this.lines);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false;
    this.parts = new Map();
    this.home = new THREE.Vector3();
    this.origin = new THREE.Vector3();
    this.base = 10;
    this.width = 1; // how wide the model is for its height
    this.t = 0;
    this.on = new Set();
    this.showLabels = true;
    this.controls.addEventListener('change', () => { this.dirty = true; if (!this.quiet) this.onMove?.(); });
    this.bindPointer();
    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
  }

  // part: {id, label, object, color, faded, shown, labelled}
  add(part) {
    part.object.traverse((o) => { if (o.isMesh) o.userData.part ??= part.id; });
    part.center = new THREE.Box3().setFromObject(part.object).getCenter(new THREE.Vector3());
    part.tag = document.createElement('span');
    part.tag.textContent = part.label;
    part.tag.hidden = true;
    part.width = ruler.measureText(part.label).width + 12;
    part.object.traverse((o) => { if (o.isMesh) o.userData.idMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }); });
    this.labelBox.append(part.tag);
    this.scene.add(part.object);
    this.parts.set(part.id, part);
  }

  remove(id) {
    const p = this.parts.get(id);
    p.object.traverse((o) => { if (o.isMesh || o.isLine) { o.geometry.dispose(); o.material.dispose(); o.userData.idMat?.dispose(); } });
    this.scene.remove(p.object);
    p.tag.remove();
    this.parts.delete(id);
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.el;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // A pane narrower than the model needs shows more height, so the sides are not cut off.
    this.camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * Math.max(1, this.width / this.camera.aspect)));
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  // Centre and base distance from the parts that define the overall shape.
  frame(ids, fit = 0.86) {
    const box = new THREE.Box3();
    for (const id of ids) box.expandByObject(this.parts.get(id).object);
    box.getCenter(this.origin);
    this.radius = box.getSize(new THREE.Vector3()).length() / 2;
    this.base = this.radius / Math.sin(THREE.MathUtils.degToRad(FOV / 2)) * fit;
    this.controls.minDistance = this.base * 0.04;
    this.controls.maxDistance = this.base * 6;
    this.home.copy(this.origin);
  }

  explode(t) {
    this.t = t;
    for (const p of this.parts.values()) p.object.position.copy(p.center).sub(this.origin).multiplyScalar(t * 1.25);
    this.dirty = true;
  }

  // Selected ids glow, the rest step back.
  paint(on) {
    this.on = new Set(on);
    const any = this.on.size > 0;
    for (const p of this.parts.values()) {
      const lit = this.on.has(p.id);
      p.object.visible = p.shown || (lit && !p.hidden);
      p.object.traverse((o) => {
        if (o.isLine) o.renderOrder = lit ? 11 : 0;
        if (!o.isMesh) return;
        const own = this.on.has(o.userData.cell);
        const hit = lit || own;
        const m = o.material;
        m.color.set(o.userData.color).lerp(HI, hit ? 0.8 : 0);
        m.emissive.copy(HI).multiplyScalar(hit ? 0.22 : 0);
        const a = hit ? 1 : p.faded ? (any ? 0.05 : 0.13) : any ? 0.2 : 1;
        // A chosen part is drawn last, over the see-through rest, so nothing tints it.
        const clear = a < 1 || hit;
        if (m.transparent !== clear) { m.transparent = clear; m.needsUpdate = true; }
        m.opacity = a;
        m.depthWrite = a === 1;
        o.renderOrder = hit ? 10 : p.faded ? 2 : 1;
      });
    }
    this.dirty = true;
  }

  centerOf(ids) {
    const box = new THREE.Box3();
    this.scene.updateMatrixWorld(true);
    for (const p of this.parts.values()) {
      if (ids.includes(p.id)) box.expandByObject(p.object);
      else p.object.traverse((o) => { if (ids.includes(o.userData.cell)) box.expandByObject(o); });
    }
    return box.isEmpty() ? null : { center: box.getCenter(new THREE.Vector3()), radius: box.getSize(new THREE.Vector3()).length() / 2 };
  }

  get pose() {
    const d = this.camera.position.clone().sub(this.controls.target);
    return { dir: d.clone().normalize(), zoom: d.length() / this.base, pan: this.controls.target.clone().sub(this.home).divideScalar(this.base) };
  }

  setPose({ dir, zoom, pan }) {
    this.quiet = true;
    this.controls.target.copy(this.home).addScaledVector(pan, this.base);
    this.camera.position.copy(this.controls.target).addScaledVector(dir, zoom * this.base);
    this.controls.update();
    this.quiet = false;
    this.dirty = true;
  }

  message(text) {
    this.msgEl.textContent = text || '';
    this.msgEl.hidden = !text;
  }

  pickAt(x, y) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    const objs = [...this.parts.values()].filter((p) => p.object.visible).map((p) => p.object);
    const hits = ray.intersectObjects(objs, true).filter((h) => h.object.isMesh);
    // See-through cortex should not block what is behind it.
    const hit = hits.find((h) => !this.parts.get(h.object.userData.part).faded) ?? hits[0];
    return hit ? { part: hit.object.userData.part, cell: hit.object.userData.cell ?? null } : null;
  }

  bindPointer() {
    const c = this.renderer.domElement;
    let down = null;
    c.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; this.onHover?.(null); });
    c.addEventListener('pointerup', (e) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) this.onPick?.(this.pickAt(e.clientX, e.clientY));
      down = null;
    });
    c.addEventListener('pointercancel', () => { down = null; });
    c.addEventListener('pointermove', (e) => {
      if (e.buttons || this.waiting) return;
      this.waiting = true;
      requestAnimationFrame(() => { this.waiting = false; this.onHover?.(this.pickAt(e.clientX, e.clientY), e.clientX, e.clientY); });
    });
    c.addEventListener('pointerleave', () => this.onHover?.(null));
  }

  render() {
    if (!this.dirty) return;
    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  }

  // Which parts can be seen, and where: every solid part drawn in its own flat colour, read back from a small image.
  seen() {
    const w = Math.max(1, Math.round(this.el.clientWidth / ID_SCALE)), h = Math.max(1, Math.round(this.el.clientHeight / ID_SCALE));
    this.idTarget ??= new THREE.WebGLRenderTarget(w, h);
    if (this.idTarget.width !== w || this.idTarget.height !== h) this.idTarget.setSize(w, h);
    const parts = [...this.parts.values()], undo = [];
    const hide = (o) => { if (o.visible) { o.visible = false; undo.push(() => { o.visible = true; }); } };
    hide(this.lines);
    parts.forEach((p, i) => {
      if (!p.object.visible) return;
      if (p.faded && !this.on.has(p.id)) return hide(p.object);
      p.object.traverse((o) => {
        if (o.isLine) hide(o);
        if (!o.isMesh) return;
        const m = o.material, n = i + 1;
        o.userData.idMat.color.setRGB((n & 255) / 255, (n >> 8) / 255, 0);
        o.material = o.userData.idMat;
        undo.push(() => { o.material = m; });
      });
    });
    this.renderer.setRenderTarget(this.idTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    const px = new Uint8Array(w * h * 4);
    this.renderer.readRenderTargetPixels(this.idTarget, 0, 0, w, h, px);
    this.renderer.setRenderTarget(null);
    for (const f of undo) f();
    const spots = new Map();
    const each = (f) => { for (let i = 0; i < w * h; i++) { const n = px[i * 4] + px[i * 4 + 1] * 256; if (n && n <= parts.length) f(parts[n - 1].id, i % w, (i / w) | 0); } };
    each((id, x, y) => { const s = spots.get(id) ?? { n: 0, x: 0, y: 0, d: Infinity }; s.n++; s.x += x; s.y += y; spots.set(id, s); });
    // Nearest visible point to the middle, so the label sits on the part even when the part is bent.
    each((id, x, y) => { const s = spots.get(id), d = Math.hypot(x - s.x / s.n, y - s.y / s.n); if (d < s.d) { s.d = d; s.at = [x, y]; } });
    for (const s of spots.values()) s.at = [(s.at[0] + 0.5) * ID_SCALE, (h - s.at[1] - 0.5) * ID_SCALE];
    return spots;
  }

  // Greedy: selected first, then larger parts; a label that would cover another is left out.
  placeLabels() {
    const { clientWidth: w, clientHeight: h } = this.el;
    const taken = [{ x: 0, y: 0, w: 190, h: 34 }];
    const spots = this.showLabels || this.on.size ? this.seen() : new Map();
    const v = new THREE.Vector3();
    const area = (p) => spots.get(p.id)?.n ?? 0;
    const list = [...this.parts.values()].sort((a, b) => this.on.has(b.id) - this.on.has(a.id) || b.weight - a.weight || area(b) - area(a));
    for (const p of list) {
      const lit = this.on.has(p.id);
      let show = p.object.visible && (lit || (this.showLabels && p.labelled && !this.on.size && area(p) >= 12));
      if (show) {
        let at = spots.get(p.id)?.at;
        if (!at) { v.copy(p.center).add(p.object.position).project(this.camera); at = [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]; }
        const box = { x: at[0] - p.width / 2, y: at[1] - 9, w: p.width, h: 18 };
        show = box.x > 0 && box.y > 0 && box.x + box.w < w && box.y + 18 < h
          && !taken.some((t) => box.x < t.x + t.w && t.x < box.x + box.w && box.y < t.y + t.h && t.y < box.y + box.h);
        if (show) {
          taken.push(box);
          p.tag.style.transform = `translate(${at[0]}px, ${box.y}px) translateX(-50%)`;
        }
      }
      p.tag.hidden = !show;
      p.tag.classList.toggle('on', lit);
    }
  }
}
