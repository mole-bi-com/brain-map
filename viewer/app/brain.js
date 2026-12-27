// Builds the two brains: our blocks from data/ours_brain.json, the real one from HRA meshes + MASSP surfaces.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); };
const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, side: THREE.DoubleSide, ...extra });
export const mesh = (geo, color, data = {}) => {
  const m = new THREE.Mesh(geo, mat(color, data.cell ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : {}));
  Object.assign(m.userData, { color, ...data });
  return m;
};

export function polyline(pts, color, k = 1) {
  const g = new THREE.Group();
  const V = pts.map((p) => new THREE.Vector3(...p));
  const m = new THREE.MeshBasicMaterial({ color });
  for (let i = 1; i < V.length; i++) {
    const d = V[i].clone().sub(V[i - 1]);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * k, 0.022 * k, d.length(), 6), m);
    c.position.copy(V[i - 1]).addScaledVector(d, 0.5);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(c);
  }
  const last = V.at(-1), dir = last.clone().sub(V.at(-2)).normalize();
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07 * k, 0.18 * k, 10), m);
  tip.position.copy(last).addScaledVector(dir, -0.09 * k);
  tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  g.add(tip);
  return g;
}

function ourBlock(b, mode) {
  const g = b.modes[mode];
  // Shape plane: a = -x (front), b = y; extrude = l. Rotating by -90 deg about Y gives X = -l, Z = a.
  const shape = new THREE.Shape(g.outline.map(([x, y]) => new THREE.Vector2(-x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: g.l1 - g.l0, bevelEnabled: false });
  geo.translate(0, 0, g.l0);
  geo.rotateY(-Math.PI / 2);
  const obj = new THREE.Group();
  const body = mesh(geo, b.color);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: '#1C1C1C', transparent: true, opacity: 0.75 }));
  obj.add(body, edge);
  for (const c of b.cells) {
    const q = g.cells[c.id];
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(q.flat(), 3));
    cg.setIndex([0, 1, 2, 0, 2, 3]);
    cg.computeVertexNormals();
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(q.map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: '#1C1C1C' }));
    obj.add(mesh(cg, c.color, { cell: `${b.id}/${c.id}`, part: b.id }), line);
  }
  return obj;
}

// HRA metres -> viewer units, mirrored so that anatomical left is +X; midline of the brain at x = 0.
const S = 60;
const M = new THREE.Matrix4().makeScale(-S, S, S).multiply(new THREE.Matrix4().makeTranslation(0.006, -0.785, 0.055));

export function bake(src, world, to = M) {
  const geo = new THREE.BufferGeometry();
  const pos = src.attributes.position;
  const a = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const m = to.clone().multiply(world);
  for (let i = 0; i < pos.count; i++) v.fromBufferAttribute(pos, i).applyMatrix4(m).toArray(a, i * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const idx = src.index ? Array.from(src.index.array) : Array.from({ length: pos.count }, (_, i) => i);
  if (m.determinant() < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  geo.setIndex(idx);
  if (src.attributes.normal) {
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const n = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(nm).normalize().toArray(n, i * 3);
    geo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  } else geo.computeVertexNormals();
  return geo;
}

const CORTEX = /gyrus|gyri|cortex|cuneus|lobule|pole$|operculum|planum|cingulate|isthmus|piriform|limen/;
const KIND = (n) => /white_matter/.test(n) ? 'white' : /ventricle|aqueduct|canal/.test(n) ? 'space' : n.startsWith('VH_F_C') ? 'deep' : CORTEX.test(n) && !/dentate/.test(n) ? 'cortex' : 'deep';
const pretty = (n) => n.replace(/^Allen_|^MASSP_|^VH_F_/, '').replace(/^ingulo/, 'cingulo').replace(/_HTH$/, '_hypothalamus').replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

// Returns [{base, side, kind, object}] with baked geometry.
async function realBrain(fix, massp, colorOf) {
  const loader = new GLTFLoader();
  const files = await Promise.all(['hra_brain/brain.glb', 'hra_cord/cord.glb'].map((f) => loader.loadAsync(`../models/${f}`)));
  const out = [];
  const push = (base, side, geos) => {
    const object = new THREE.Group();
    const color = colorOf(base, KIND(base));
    for (const g of geos) object.add(mesh(g, color));
    out.push({ base, side, kind: KIND(base), object, color });
  };
  for (const { scene, parser } of files) {
    scene.updateMatrixWorld(true);
    (function walk(o) {
      // Only nodes that carry a mesh in the file are parts; hemisphere groups are containers.
      const node = parser.json.nodes[parser.associations.get(o)?.nodes];
      const isPart = node?.mesh !== undefined;
      if (!isPart) { o.children.forEach(walk); return; }
      const [, name, side = ''] = node.name.match(/^(.*?)(?:_([LR]))?$/);
      if (/thoracic|lumbar|sacral|coccyg/.test(name)) return;
      const geos = [];
      o.traverse((c) => { if (c.isMesh) geos.push(bake(c.geometry, c.matrixWorld)); });
      push(fix.rename[name] ?? name, side, geos);
    })(scene);
  }
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
  for (const [k, v] of Object.entries(massp)) {
    const [, name, side = ''] = k.match(/^(.*?)(?:_([LR]))?$/);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bytes(v.pos)), 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(bytes(v.idx)), 1));
    g.computeVertexNormals();
    push(name, side, [bake(g, new THREE.Matrix4())]);
  }
  return out;
}

// Fuller names, so that no two rows of the list read the same.
function names(item) {
  item.get('ECstrip').name = { abbr: 'EC', en: 'Entorhinal–parahippocampal strip', ko: '내후각·해마곁 띠', title: 'Entorhinal–parahippocampal strip (EC)' };
  const rename = (key, ko, title) => { const it = item.get(key); it.name = { ...it.name, ko, title: title ?? it.name.title }; };
  rename('FrameL', '전두엽 피질 (틀)', 'Frontal cortex (frame)');
  rename('FrameR', '두정·후두엽 피질 (틀)', 'Parietal and occipital cortex (frame)');
  rename('OFC/OFC', '안와전두피질 칸');
  rename('Amg/Amg', '편도체 칸');
  rename('Thal/RE_mark', null, 'RE · Nucleus reuniens (시상 안 표시)');
  const front = (id) => Math.max(...item.get(id).block.modes.anatomy.outline.map(([x]) => -x));
  for (const [a, b] of [['IC_ant_a', 'IC_ant_b'], ['IC_post_a', 'IC_post_b']]) {
    const [f, r] = front(a) > front(b) ? [a, b] : [b, a];
    rename(f, `${item.get(f).name.ko} (앞 조각)`);
    rename(r, `${item.get(r).name.ko} (뒤 조각)`);
  }
  item.get('Mid/V4_in').name = item.get('Mid/V4').name;
}

const named = (p) => !p.base.startsWith('VH_F_C'); // cord segments: shown, not labelled

export async function open() {
  const [model, pairs, fix, massp, notes] = await Promise.all(['ours_brain', 'pairs_brain', 'real_fix', 'massp', 'notes_brain'].map((n) => json(`../data/${n}.json`)));
  return {
    model, pairs, notes, pretty, names,
    start: [0.88, 0.3, 0.42],
    extra: new Set(['Floor', 'CordX']), // plates kept beside the brain: listed, shown when chosen
    offFrame: new Set(['Cord']),
    listSkip: new Set(['Mid/V4_in', 'Mid/SNf']), // second faces of a listed cell
    kindColor: { cortex: '#C9B8A0', white: '#E6E2DA', space: '#7FA6C9' },
    block: ourBlock,
    lines: (mode) => (mode === 'board' ? model.routes : model.paths).map((r) => polyline(r.pts, r.color)),
    real: (colorOf) => realBrain(fix, massp, colorOf),
    framed: (p) => p.side !== 'L' && named(p),
    pieces: (row) => row.real.filter((r) => !r.startsWith('VH_F_C')),
    look: (p, on, solo, owner) => ({
      shown: (solo || (p.kind === 'cortex' ? on('cortex') : p.kind === 'white' ? on('white') : p.kind !== 'space')) && (p.side !== 'L' || on('both')),
      labelled: named(p) && (p.kind === 'deep' || (p.kind === 'cortex' && !on('fade') && owner.has(p.base))),
      faded: !solo && ((p.kind === 'cortex' && on('fade')) || p.kind === 'white'),
    }),
  };
}
