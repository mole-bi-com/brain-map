// Usage: node tests/body.mjs [shots-dir]
import { wait, ev, shot, click, press, check, spot, lit, same, run } from './driver.mjs';

await run('body.html', async () => {
  await shot('01_start');
  check('the whole body fits in both views', await ev(`return ['ours','real'].every(k=>{const v=viewer[k], c=v.camera; c.updateMatrixWorld(); return [...v.parts.values()].filter(p=>p.object.visible&&p.kind!=='bone').every(p=>{const q=p.center.clone().project(c); return Math.abs(q.x)<1&&Math.abs(q.y)<.97})})`));
  check('every paired real part is loaded', await ev(`return Object.values(viewer.pairs).every(p=>p.real.every(n=>viewer.real.parts.has(n)))`));
  check('loaded parts sit where they were measured', await ev(`return viewer.real.parts.size>150 && [...viewer.item.values()].filter(i=>!i.cell&&i.block.measured).every(i=>{const m=i.block.measured; const T=viewer.real.centerOf(viewer.realIds(i.key)).center; return Math.hypot(T.x-(m[0]+m[1])/2,T.y-(m[2]+m[3])/2,T.z-(m[4]+m[5])/2)<.12})`));
  check('.l parts are on +X', await ev(`const p=viewer.real.parts; return [...p.keys()].filter(k=>k.endsWith('.l')&&p.has(k.slice(0,-2)+'.r')).every(k=>p.get(k).center.x>p.get(k.slice(0,-2)+'.r').center.x)`));
  check('no part is listed without its reason', await ev(`for (const k of viewer.item.keys()) { viewer.select(k); const t=document.querySelector('#info').textContent; if(!t.includes('관련 노트')||/null|undefined/.test(t)) return false } viewer.select(null); return true`));
  const tags = await ev(`return [...document.querySelectorAll('.labels span')].map(s=>s.textContent)`);
  check('no broken label text', tags.every((t) => t && !/null|undefined/.test(t)));

  await ev(`document.querySelector('[data-view=front]').click()`); await wait(200);
  let p = await spot('ours', 'Liver'); check('liver is clickable on our side', !!p); if (p) await click(p);
  check('left -> right', same(await lit('real'), ['Liver']), await lit('real'));
  await shot('02_liver');
  p = await spot('real', 'Stomach'); check('stomach is clickable on the real side', !!p); if (p) await click(p);
  check('right -> left', same(await lit('ours'), ['Stomach']), await lit('ours'));
  check('on screen the liver is left of the stomach (its right side)', (await spot('real', 'Liver'))[0] < (await spot('real', 'Stomach'))[0]);
  await ev(`viewer.select('Thoracic')`);
  check('no counterpart: message, nothing lit', (await lit('real')).length === 0 && !(await ev(`return document.querySelector('#real .msg').hidden`)));
  await shot('03_thoracic');
  await ev(`viewer.select('LV')`); await press('#focus'); await shot('04_focus_heart');
  check('no non-commercial part is loaded', await ev(`const n=[...viewer.real.parts.keys(),...viewer.real.parts.get('Skeleton').object.userData.names]; return n.length>400&&!n.some(x=>/idney|enal |Cochlea|Vestibule|Incus|Malleus|Stapes/.test(x))`));
  await press('#reset'); await press('#lines'); await shot('05_routes');
  await ev(`document.querySelector('[data-view=left]').click()`); await shot('05b_routes_left');
  await press('#reset'); await ev(`document.querySelector('[data-view=left]').click()`); await shot('06_from_left');
  await press('#reset');
  const where = () => ev(`return JSON.stringify([viewer.ours,viewer.real].map(p=>[...p.parts.values()].map(q=>q.object.position.toArray().map(x=>x+0))))`);
  const w0 = await where();
  await press('#spread'); await wait(900); await shot('07_explode');
  check('explode moves parts', (await where()) !== w0);
  check('the skeleton is put away while parts are spread', await ev(`return !viewer.real.parts.get('Skeleton').object.visible`));
  await press('#gather'); await wait(900);
  check('gather returns exactly', (await where()) === w0);
  await press('#others'); await shot('08_others');
  await ev(`viewer.select('Aorta')`); await press('#solo'); await shot('09_solo_aorta');
  check('solo leaves one', await ev(`return [...viewer.ours.parts.values()].filter(p=>p.object.visible).length===1`));
  await press('#reset');
  check('reset restores everything', await ev(`return [...viewer.ours.parts.values()].every(p=>p.object.visible)&&!document.querySelector('#others').checked&&document.querySelector('#bones').checked&&viewer.S.key===null`));
  await press('.tabs a:first-child'); await wait(300);
  for (let i = 0; i < 100 && !(await ev(`return document.body?.dataset.page==='brain'&&!!window.viewer`)); i++) await wait(150);
  check('the tab opens the brain', await ev(`return !!window.viewer&&viewer.item.has('Thal')`));
});
