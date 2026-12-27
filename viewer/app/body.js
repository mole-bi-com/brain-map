// Builds the two bodies: our blocks from data/ours_body.json, the real one from the Z-Anatomy files.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { json, mesh, bake, polyline } from './brain.js';

// Metres -> viewer units. The file already has +X anatomical left, +Y up, +Z front, and our blocks use the same place and scale.
const M = new THREE.Matrix4().makeScale(10, 10, 10);
const DARK = '#1C1C1C';
const FILES = ['cardiovascular', 'visceral', 'nervous', 'muscular', 'lymphatic', 'skeletal'];
// Organs our map leaves out, offered as an extra layer.
const OTHER = /^(Oesophagus|(Ascending|Descending|Sigmoid|Transverse) colon|Vermiform appendix|Gallbladder|Trachea|(Left|Right) main bronchus|Thyroid gland|Urinary bladder|Spleen)$/;
// From source models with non-commercial terms, or possibly so: never loaded into the scene.
const LEAVE_OUT = /^(Incus|Malleus|Stapes)\./;
const KO = {
  Oesophagus: '식도', 'Ascending colon': '오름잘록창자', 'Descending colon': '내림잘록창자', 'Sigmoid colon': '구불잘록창자', 'Transverse colon': '가로잘록창자',
  'Vermiform appendix': '막창자꼬리', Gallbladder: '쓸개', Trachea: '기관', 'Left main bronchus': '왼쪽 주기관지', 'Right main bronchus': '오른쪽 주기관지',
  'Thyroid gland': '갑상샘', 'Urinary bladder': '방광', Spleen: '지라(비장)',
};
const pretty = (n) => n.replace(/\s*\*/g, '').replace(/^(.*)\.([lr])$/, (_, s, d) => `${d === 'l' ? 'Left' : 'Right'} ${s[0].toLowerCase()}${s.slice(1)}`);

function block(b) {
  const g = new THREE.Group();
  const add = (geo, color, data) => g.add(mesh(geo, color, data));
  for (const [x0, x1, y0, y1, z0, z1] of b.boxes) {
    const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    geo.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    add(geo, b.color);
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: DARK, transparent: true, opacity: 0.75 })));
  }
  for (const c of b.cells) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(c.quad.flat(), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.computeVertexNormals();
    add(geo, c.color, { cell: `${b.id}/${c.id}`, part: b.id });
    g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c.quad.map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: DARK })));
  }
  return g;
}

// The routes run inside the blocks, so they are drawn over everything.
function route(r) {
  const g = polyline(r.pts, r.color, 2.2);
  g.traverse((o) => { if (o.isMesh) { o.material.depthTest = false; o.material.transparent = true; o.renderOrder = 20; } });
  return g;
}

async function realBody(colorOf, wanted) {
  const draco = new DRACOLoader().setDecoderPath('../vendor/three/package/examples/jsm/libs/draco/gltf/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const files = await Promise.all(FILES.map((f) => loader.loadAsync(`../models/zanatomy/${f}.glb`)));
  draco.dispose();
  const out = [], bones = new THREE.Group();
  files.forEach(({ scene, parser }, i) => {
    const nodeOf = (o) => parser.json.nodes[parser.associations.get(o)?.nodes];
    const bone = FILES[i] === 'skeletal';
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const node = nodeOf(o);
      if (node?.mesh === undefined || LEAVE_OUT.test(node.name)) return;
      if (!bone && !wanted.has(node.name) && !OTHER.test(node.name)) return;
      const kind = bone ? 'bone' : wanted.has(node.name) ? 'deep' : 'other';
      const color = colorOf(bone ? 'Skeleton' : node.name, kind);
      const object = bone ? bones : new THREE.Group();
      // Nodes can hold other named parts, so take only the pieces that belong to this one.
      const own = o.isMesh ? [o] : o.children.filter((c) => c.isMesh && nodeOf(c)?.mesh === undefined);
      for (const c of own) object.add(mesh(bake(c.geometry, c.matrixWorld, M), color));
      if (bone) (bones.userData.names ??= []).push(node.name);
      else out.push({ base: node.name, side: '', kind, object, color });
    });
  });
  out.push({ base: 'Skeleton', side: '', kind: 'bone', object: bones, color: colorOf('Skeleton', 'bone') });
  return out;
}

export async function open() {
  const [model, pairs, notes] = await Promise.all(['ours', 'pairs', 'notes'].map((n) => json(`../data/${n}_body.json`)));
  const wanted = new Set(Object.values(pairs).flatMap((r) => r.real));
  const lead = new Map(); // many pieces, one name: it goes on the largest piece
  return {
    model, pairs, notes, pretty,
    start: [0.32, 0.12, 0.94],
    width: 0.55,
    fit: 1.02, // a standing body is as tall as its bounding sphere
    kindColor: { bone: '#D9D4C7', other: '#8F9AA3' },
    block,
    lines: () => model.routes.map(route),
    async real(colorOf) {
      const parts = await realBody(colorOf, wanted);
      const size = new Map(parts.map((p) => [p.base, new THREE.Box3().setFromObject(p.object).getSize(new THREE.Vector3()).length()]));
      for (const r of Object.values(pairs)) if (r.real.length) lead.set(r.real.reduce((a, b) => (size.get(b) > size.get(a) ? b : a)), r.label);
      for (const p of parts) p.label = lead.get(p.base) ?? KO[p.base];
      return parts;
    },
    framed: (p) => p.kind === 'deep',
    pieces: (row) => row.real,
    look: (p, on, solo, owner, spread) => ({
      shown: solo || p.kind === 'deep' || (p.kind === 'bone' ? on('bones') && spread === 0 : on('others')),
      labelled: p.kind === 'other' || lead.has(p.base),
      faded: !solo && p.kind === 'bone',
    }),
  };
}
