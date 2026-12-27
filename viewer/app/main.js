import * as THREE from 'three';
import { Pane } from './pane.js';

const $ = (s) => document.querySelector(s);
const STATE = { same: '같음', part: '일부만 같음', none: '실제 모델에 없음' };
const VIEWS = { medial: [1, 0, 0], lateral: [-1, 0, 0], left: [1, 0, 0], right: [-1, 0, 0], front: [0, 0, 1], back: [0, 0, -1], top: [0, 1, 0.001], bottom: [0, -1, 0.001] };
const on = (id) => $(`#${id}`)?.checked ?? false; // a page may leave out a checkbox

const S = { mode: 'anatomy', key: null, realOnly: null, hidden: new Set(), solo: null, explode: 0, also: { ours: [], real: [] }, routes: null }; // also: parts lit beside the chosen one; routes: only these lines
const ours = new Pane($('#ours'));
const real = new Pane($('#real'));
const { open } = await import(document.body.dataset.page === 'body' ? './body.js' : './brain.js');
const scene = await open();
const { model, pairs, notes, pretty } = scene;
for (const p of [ours, real]) { p.width = scene.width ?? 1; p.resize(); }
const START = new THREE.Vector3(...scene.start).normalize();
const EXTRA = scene.extra ?? new Set();
const LIST_SKIP = scene.listSkip ?? new Set();
const item = new Map(); // key -> {key, block, cell, name, color}
for (const b of model.blocks) {
  item.set(b.id, { key: b.id, block: b, name: b.name, color: b.color });
  for (const c of b.cells) item.set(`${b.id}/${c.id}`, { key: `${b.id}/${c.id}`, block: b, cell: c, name: c.name, color: c.color });
}
scene.names?.(item);

// A real part takes the colour of the most specific of our parts that names it.
const owner = new Map();
for (const [key, row] of Object.entries(pairs)) {
  const score = row.real.length + (row.state === 'same' ? 0 : 100) + (key.includes('/') ? 0.5 : 0);
  for (const r of row.real) if (!owner.has(r) || score < owner.get(r).score) owner.set(r, { key, score });
}
const colorOf = (base, kind) => owner.has(base) ? item.get(owner.get(base).key).color : scene.kindColor[kind] ?? '#A89F94';

// Our Korean name goes on a real part only when it stands for exactly the same structure.
const twin = (base) => { const k = owner.get(base)?.key; return k && pairs[k].state === 'same' && pairs[k].real.length === 1 ? item.get(k).name.ko : null; };
const realLabel = (base) => twin(base) ?? pretty(base);
const realId = (p) => (p.side ? `${p.base}_${p.side}` : p.base);

function buildOurs() {
  for (const id of [...ours.parts.keys()]) ours.remove(id);
  for (const b of model.blocks) {
    const n = item.get(b.id).name;
    ours.add({ id: b.id, label: [n.ko, n.abbr].filter(Boolean).join(' '), object: scene.block(b, S.mode), labelled: true, weight: b.layer === 'L0' ? 2 : 1 });
  }
  ours.lines.clear();
  const routes = S.mode === 'board' ? model.routes : model.paths ?? model.routes;
  scene.lines(S.mode).forEach((o, i) => { o.userData.route = routes[i].id ?? routes[i].name; ours.lines.add(o); });
  ours.frame(model.blocks.filter((b) => !EXTRA.has(b.id) && !scene.offFrame?.has(b.id)).map((b) => b.id), scene.fit);
}
buildOurs();
for (const p of await scene.real(colorOf)) real.add({ ...p, id: realId(p), label: p.label ?? realLabel(p.base), labelled: true, weight: owner.has(p.base) ? 2 : 1 });
real.frame([...real.parts.values()].filter(scene.framed).map((p) => p.id), scene.fit);

const realIds = (key) => (pairs[key]?.real ?? []).flatMap((b) => [b, `${b}_R`, ...(on('both') ? [`${b}_L`] : [])]).filter((id) => real.parts.has(id));
const blockOf = (key) => key.split('/')[0];

function litIds() {
  const keys = [S.key, ...S.also.ours].filter(Boolean);
  return { ours: keys, real: [...new Set([...keys.flatMap(realIds), S.realOnly, ...S.also.real])].filter(Boolean) };
}

function apply() {
  const soloReal = S.solo && new Set(realIds(S.solo));
  const hiddenReal = new Set([...S.hidden].flatMap(realIds));
  for (const p of ours.parts.values()) {
    p.hidden = S.hidden.has(p.id) || (S.solo !== null && blockOf(S.solo) !== p.id);
    p.shown = !p.hidden && (!EXTRA.has(p.id) || S.solo !== null);
  }
  for (const p of real.parts.values()) {
    p.hidden = hiddenReal.has(p.id) || (soloReal ? !soloReal.has(p.id) : false);
    Object.assign(p, scene.look(p, on, soloReal !== null, owner, S.explode));
    p.shown &&= !p.hidden;
  }
  const lit = litIds(), any = S.key || S.realOnly; // [''] lights nothing but still dims the rest
  ours.paint(lit.ours.length || !any ? lit.ours : ['']);
  real.paint(lit.real.length || !any ? lit.real : ['']);
  ours.showLabels = real.showLabels = on('labels');
  ours.lines.visible = (on('lines') || S.routes !== null) && S.explode === 0 && !S.solo;
  for (const o of ours.lines.children) o.visible = S.routes === null || S.routes.includes(o.userData.route);
  if ($('#mode-board')) {
    $('#ours-mode').textContent = S.mode === 'board' ? '배선도 배치' : '실제 자리 배치';
    $('#mode-board').ariaPressed = S.mode === 'board';
    $('#mode-anatomy').ariaPressed = S.mode === 'anatomy';
  }
  $('#explode').value = Math.round(S.explode * 100);
  for (const id of ['hide', 'solo', 'focus']) $(`#${id}`).disabled = !S.key;
  $('#solo').textContent = S.solo ? '모두 보기' : '이것만 보기';
  if (S.solo) $('#solo').disabled = false;
  info();
  for (const b of $('#list').querySelectorAll('button')) {
    b.ariaCurrent = b.dataset.key === S.key;
    b.classList.toggle('off', S.hidden.has(blockOf(b.dataset.key)));
  }
}

function line(tag, text, cls) {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  return e;
}

function info() {
  const box = $('#info');
  box.replaceChildren();
  real.message('');
  ours.message('');
  if (S.realOnly) {
    box.append(line('b', pretty(real.parts.get(S.realOnly).base)), line('span', '우리 모델에 없음', 'state'));
    ours.message('우리 모델에는 이 부위가 따로 없어요.');
    return;
  }
  if (!S.key) {
    box.append(line('span', '부위를 누르면 양쪽에서 같은 곳이 켜져요. 끌면 돌아가고, 두 손가락으로 밀거나 휠을 굴리면 커지고 작아져요.', 'dim'));
    return;
  }
  const it = item.get(S.key), row = pairs[S.key];
  box.append(line('b', it.name.ko ? `${it.name.ko} · ${it.name.title}` : it.name.title), line('span', STATE[row.state], 'state'));
  const note = notes[S.key];
  const desc = line('p', note.text || '노트에는 이름만 있고 설명이 없어요.', note.text ? 'desc' : 'dim');
  desc.append(line('small', `관련 노트: ${note.note}`));
  box.append(desc);
  if (row.why) box.append(line('p', `실제 모델과 비교: ${row.why}`));
  const names = scene.pieces(row).map(pretty);
  if (names.length) box.append(line('p', `실제 모델의 조각: ${names.slice(0, 6).join(', ')}${names.length > 6 ? ` 외 ${names.length - 6}개` : ''}`, 'dim'));
  if (row.state === 'none') real.message(row.why);
}

function select(key, realOnly = null) {
  S.key = key;
  S.realOnly = realOnly;
  S.also = { ours: [], real: [] };
  S.routes = null;
  if (key && S.solo && S.solo !== key) S.solo = null;
  if (key) S.hidden.delete(blockOf(key));
  apply();
  const b = key && $('#list').querySelector(`[data-key="${key}"]`);
  b?.scrollIntoView({ block: 'nearest' });
}

function selectReal(id) {
  const base = real.parts.get(id).base;
  const row = pairs[S.key];
  if (row?.real.includes(base)) return select(S.key);
  owner.has(base) ? select(owner.get(base).key) : select(null, id);
}

function setPose(p) { ours.setPose(p); real.setPose(p); }
function homeAll() { ours.home.copy(ours.origin); real.home.copy(real.origin); }
function overview(dir = START) { homeAll(); setPose({ dir: dir.clone(), zoom: 1, pan: new THREE.Vector3() }); }

function focus() {
  const lit = litIds();
  const { dir } = ours.pose;
  near(ours, ours.centerOf(lit.ours), dir);
  near(real, real.centerOf(lit.real), dir);
}
function near(pane, c, dir, room = 5.5, least = 0.16) {
  pane.home.copy(c ? c.center : pane.origin);
  pane.setPose({ dir, zoom: c ? Math.min(1, Math.max(least, (c.radius * room) / pane.base)) : 1, pan: new THREE.Vector3() });
}

// Moves both cameras to where `place` puts them, turning around the body instead of through it. A drag stops it.
let flight = 0;
for (const p of [ours, real]) p.controls.addEventListener('start', () => { flight++; });
function fly(place) {
  const from = [ours, real].map((p) => [p, p.camera.position.clone(), p.controls.target.clone()]);
  place();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const legs = from.map(([p, eye, target]) => {
    const start = { dir: eye.clone().sub(target).normalize(), zoom: eye.distanceTo(target) / p.base, pan: target.clone().sub(p.home).divideScalar(p.base) };
    const a = new THREE.Spherical().setFromVector3(start.dir), end = p.pose, b = new THREE.Spherical().setFromVector3(end.dir);
    const turn = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta));
    return (k) => p.setPose({ dir: new THREE.Vector3().setFromSphericalCoords(1, a.phi + (b.phi - a.phi) * k, a.theta + turn * k), zoom: start.zoom * (end.zoom / start.zoom) ** k, pan: start.pan.clone().lerp(end.pan, k) });
  });
  const t0 = performance.now(), run = ++flight;
  (function step(now) {
    if (run !== flight) return;
    const k = Math.min(1, Math.max(0, (now - t0) / 700));
    for (const go of legs) go(k * k * (3 - 2 * k));
    if (k < 1) requestAnimationFrame(step);
  })(t0);
}

// Lights several parts and lines at once and turns to them. A part is one of our keys, or 'real:<base>' for one only the real model has.
const find = (part) => {
  if (item.has(part)) return { key: part };
  const base = part.startsWith('real:') ? part.slice(5) : '';
  const id = [base, `${base}_R`].find((i) => real.parts.has(i));
  return id ? { id } : null;
};
function show({ parts = [], view, zoom = 'near', routes = [] }) {
  const found = parts.map(find).filter(Boolean);
  const [first] = found;
  if (S.explode) { anim++; setExplode(0); }
  if (routes.length) setMode('anatomy');
  S.solo = null;
  S.hidden.clear();
  select(first?.key ?? null, first?.id ?? null);
  S.also = { ours: found.slice(1).flatMap((f) => f.key ?? []), real: found.slice(1).flatMap((f) => f.id ?? []) };
  S.routes = routes.length ? routes : null;
  apply();
  fly(() => {
    const dir = view in VIEWS ? new THREE.Vector3(...VIEWS[view]).normalize() : ours.pose.dir;
    if (zoom === 'near' && found.length) {
      const lit = litIds(); // wider than the button's close-up, so the neighbours stay in view
      near(ours, ours.centerOf(lit.ours), dir, 7, 0.32);
      near(real, real.centerOf(lit.real), dir, 7, 0.32);
    } else overview(dir);
  });
}

// Spreading parts also steps the camera back so they stay in view; gathering undoes it exactly.
const room = (t) => 1 + 1.1 * t;
function setExplode(t) {
  const k = room(t) / room(S.explode);
  S.explode = t;
  for (const p of [ours, real]) { p.explode(t); const q = p.pose; p.setPose({ ...q, zoom: q.zoom * k }); }
  apply();
}
let anim = 0;
function glide(to) {
  const from = S.explode, t0 = performance.now(), run = ++anim;
  const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500;
  (function step(now) {
    if (run !== anim) return;
    const k = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1;
    setExplode(k === 1 ? to : from + (to - from) * k * k * (3 - 2 * k));
    if (k < 1) requestAnimationFrame(step);
  })(t0);
}

function setMode(mode) {
  if (mode === S.mode) return;
  const pose = ours.pose;
  S.mode = mode;
  buildOurs();
  ours.explode(S.explode);
  ours.setPose({ ...pose, pan: new THREE.Vector3() });
  apply();
}

// Rotation and pan follow each other; zoom follows as a ratio, so each side keeps its own distance after focus.
for (const [a, b] of [[ours, real], [real, ours]]) {
  let last = null;
  a.controls.addEventListener('start', () => { last = a.pose; });
  a.onMove = () => {
    const now = a.pose, other = b.pose;
    const prev = last ?? now;
    b.setPose({ dir: now.dir, zoom: other.zoom * (now.zoom / prev.zoom), pan: other.pan.clone().add(now.pan.clone().sub(prev.pan)) });
    last = now;
  };
  a.onHover = (hit, x, y) => {
    const tip = $('#tip');
    tip.hidden = !hit;
    if (!hit) return;
    const it = a === ours ? item.get(hit.cell ?? hit.part) : null;
    tip.textContent = it ? [it.name.ko, it.name.title].filter(Boolean).join(' · ')   : [twin(real.parts.get(hit.part).base), pretty(real.parts.get(hit.part).base)].filter(Boolean).join(' · ');
    tip.style.left = `${Math.min(x + 14, innerWidth - tip.offsetWidth - 8)}px`;
    tip.style.top = `${y + 14}px`;
  };
}
ours.onPick = (h) => select(h ? h.cell ?? h.part : null);
real.onPick = (h) => (h ? selectReal(h.part) : select(null));

function zoomBy(k) { for (const p of [ours, real]) { const q = p.pose; p.setPose({ ...q, zoom: Math.min(6, Math.max(0.04, q.zoom * k)) }); } }

function list(q = '') {
  const words = q.trim().toLowerCase();
  const ul = $('#list');
  ul.replaceChildren();
  for (const it of item.values()) {
    if (LIST_SKIP.has(it.key)) continue;
    const text = [it.name.ko, it.name.title, it.name.abbr].filter(Boolean).join(' ');
    if (words && !text.toLowerCase().includes(words)) continue;
    const li = document.createElement('li');
    if (it.cell) li.className = 'cell';
    const b = line('button', it.name.ko ? [it.name.ko, it.name.abbr].filter(Boolean).join(' ') : it.name.title);
    b.title = it.name.title;
    b.dataset.key = it.key;
    b.style.setProperty('--c', it.color);
    b.onclick = () => select(it.key);
    li.append(b);
    ul.append(li);
  }
  if (!ul.children.length) ul.append(line('li', '찾는 부위가 없어요.', 'empty'));
  apply();
}

$('#search').oninput = (e) => list(e.target.value);
$('#search').onkeydown = (e) => { if (e.key === 'Enter') $('#list button')?.click(); };
if ($('#mode-board')) {
  $('#mode-board').onclick = () => setMode('board');
  $('#mode-anatomy').onclick = () => setMode('anatomy');
}
$('#explode').oninput = (e) => { anim++; setExplode(e.target.value / 100); };
$('#gather').onclick = () => glide(0);
$('#spread').onclick = () => glide(1);
$('#zoom-in').onclick = () => zoomBy(0.8);
$('#zoom-out').onclick = () => zoomBy(1.25);
for (const b of $('#views').children) b.onclick = () => { const d = new THREE.Vector3(...VIEWS[b.dataset.view]).normalize(); for (const p of [ours, real]) p.setPose({ ...p.pose, dir: d }); };
const boxes = document.querySelectorAll('.bar input');
for (const b of boxes) b.onchange = apply;
$('#hide').onclick = () => { const k = blockOf(S.key); S.solo = null; select(null); S.hidden.add(k); apply(); };
$('#solo').onclick = () => { S.solo = S.solo ? null : S.key; apply(); };
$('#focus').onclick = focus;
$('#reset').onclick = () => {
  anim++;
  flight++;
  Object.assign(S, { key: null, realOnly: null, solo: null, also: { ours: [], real: [] }, routes: null });
  S.hidden.clear();
  for (const b of boxes) b.checked = b.defaultChecked;
  $('#search').value = '';
  setMode('anatomy');
  setExplode(0);
  list();
  overview();
};

list();
overview();
$('#loading').remove();
window.viewer = { S, ours, real, item, pairs, select, realIds, owner, show, find, listSkip: LIST_SKIP, routes: () => ours.lines.children.map((o) => o.userData.route) };
dispatchEvent(new Event('viewer-ready'));
(function loop() { ours.render(); real.render(); requestAnimationFrame(loop); })();
