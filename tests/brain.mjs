// Usage: node tests/brain.mjs [shots-dir]
import { wait, cdp, ev, shot, mouse, click, press, check, spot, lit, same, run } from './driver.mjs';

await run('index.html', async () => {
  await shot('01_start');
  check('real parts are all paired by name', await ev(`return Object.values(viewer.pairs).every(p=>p.real.every(n=>viewer.real.parts.has(n)||viewer.real.parts.has(n+'_R')))`));
  check('left hemisphere is at +X', await ev(`const p=viewer.real.parts; return [...p.values()].filter(q=>q.side==='L').every(q=>q.center.x>p.get(q.base+'_R').center.x)`));
  check('our lateral direction equals the real one', await ev(`const c=(p,i)=>viewer[p].parts.get(i).center; const f=(p,a,b,k)=>Math.sign(c(p,a)[k]-c(p,b)[k]); return ['x','y','z'].length&&f('ours','Put','Thal','x')===f('real','Allen_putamen_R','Allen_thalamus_R','x')&&f('ours','Cb','Pons','z')===f('real','Allen_cerebellar_vermis_R','Allen_basilar_part_of_pons_R','z')&&f('ours','Med','Thal','y')===f('real','Allen_tegmentum_of_medulla_oblongata_R','Allen_thalamus_R','y')`));

  const tags = await ev(`return [...document.querySelectorAll('.labels span')].map(s=>s.textContent)`);
  check('no broken label text', tags.length > 300 && tags.every((t) => t && !/null|undefined/.test(t)), tags.filter((t) => !t || /null|undefined/.test(t)));
  const names = await ev(`return [...document.querySelectorAll('#list button')].map(b=>b.textContent)`);
  check('list names are unique', new Set(names).size === names.length, names.filter((n, i) => names.indexOf(n) !== i));
  check('every listed part shows a description or says there is none', await ev(`for (const k of viewer.item.keys()) { viewer.select(k); const t=document.querySelector('#info').textContent; if(!t.includes('관련 노트')||/null|undefined/.test(t)) return false } viewer.select(null); return true`));
  let p = await spot('ours', 'CC'); check('corpus callosum is clickable on our side', !!p); if (p) await click(p);
  check('left -> right', same(await lit('real'), ['Allen_corpus_callosum_R']), await lit('real'));
  await shot('02_select_cc');
  p = await spot('real', 'Allen_cerebellar_vermis_R'); check('vermis is clickable on the real side', !!p); if (p) await click(p);
  check('right -> left', same(await lit('ours'), ['Cb', 'Cb/DN', 'Cb/FN', 'Cb/IPN']), await lit('ours'));

  await ev(`viewer.select('HC')`);
  check('no counterpart: message, nothing lit', (await lit('real')).length === 0 && !(await ev(`return document.querySelector('#real .msg').hidden`)));
  await shot('03_none');
  const paneH = await ev(`return document.querySelector('#ours').clientHeight`);
  await ev(`viewer.select('CA1')`);
  check('choosing a part does not resize the views', (await ev(`return document.querySelector('#ours').clientHeight`)) === paneH);
  await press('#focus'); await shot('04_focus_ca1');
  check('focus centres each side on its own part', await ev(`const d=(p,i)=>viewer[p].controls.target.distanceTo(viewer[p].parts.get(i).center); return d('ours','CA1')<.01&&d('real','MASSP_CA1_R')<.01`));

  const zr = () => ev(`return [viewer.ours.pose.zoom,viewer.real.pose.zoom]`);
  const z0 = await zr();
  const [cx, cy] = await ev(`const r=document.querySelector('#ours').getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]`);
  await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: cx, y: cy, deltaX: 0, deltaY: 240 }); await wait(200);
  const z1 = await zr();
  check('wheel zooms both by the same ratio', z1[0] > z0[0] * 1.05 && Math.abs(z1[0] / z0[0] - z1[1] / z0[1]) < 1e-3, [z0, z1]);
  await mouse('mousePressed', cx, cy, { buttons: 1 }); for (let i = 1; i < 9; i++) await mouse('mouseMoved', cx + i * 15, cy + i * 5, { buttons: 1 }); await mouse('mouseReleased', cx + 120, cy + 40); await wait(150);
  check('drag turns both alike, keeps selection', await ev(`return viewer.ours.pose.dir.distanceTo(viewer.real.pose.dir)<1e-4&&viewer.S.key==='CA1'`) && Math.abs((await zr())[1] / z1[1] - 1) < 1e-3);

  await press('#mode-board');
  check('selection survives the layout switch', (await ev('return viewer.S.key')) === 'CA1' && same(await lit('ours'), ['CA1']));
  await press('#reset'); await press('#mode-board'); await press('#lines'); await shot('05_board'); await press('#reset');

  const where = () => ev(`return JSON.stringify([viewer.ours,viewer.real].map(p=>[...p.parts.values()].map(q=>q.object.position.toArray())))`);
  const w0 = await where();
  await press('#spread'); await wait(800); await shot('06_explode');
  check('explode moves parts', (await where()) !== w0);
  await press('#gather'); await wait(800);
  check('gather returns exactly', JSON.stringify(JSON.parse(await where()).flat(2).map((x) => x + 0)) === JSON.stringify(JSON.parse(w0).flat(2).map((x) => x + 0)));

  await ev(`viewer.select('Thal')`); await press('#hide');
  check('hide hides both sides', await ev(`return !viewer.ours.parts.get('Thal').object.visible&&!viewer.real.parts.get('Allen_thalamus_R').object.visible`));
  await ev(`viewer.select('Put')`); await press('#solo'); await shot('07_solo');
  check('solo leaves one', await ev(`return [...viewer.ours.parts.values()].filter(p=>p.object.visible).length===1&&[...viewer.real.parts.values()].filter(p=>p.object.visible).length===2`));
  await press('#reset');
  check('reset restores everything', await ev(`return [...viewer.ours.parts.values()].filter(p=>p.object.visible).length===52&&viewer.S.hidden.size===0&&viewer.S.key===null&&Math.abs(viewer.ours.pose.zoom-1)<1e-6`));

  await press('#search'); await cdp('Input.insertText', { text: '해마' }); await wait(100);
  check('search in Korean', (await ev(`return [...document.querySelectorAll('#list button')].map(b=>b.dataset.key)`)).includes('Sub'));
  await ev(`const i=document.querySelector('#search'); i.value='zzz'; i.dispatchEvent(new Event('input'))`);
  check('empty search says so', await ev(`return document.querySelector('#list').textContent.includes('없어요')`));
  await press('#reset');
  check('positional thalamic nuclei carry no Korean', await ev(`return ['Thal/AV','Thal/MD','RE','LD'].every(k=>!/[가-힣]/.test(document.querySelector('#list [data-key="'+k+'"]').textContent))`));
  await ev(`document.querySelector('[data-view=lateral]').click(); document.querySelector('#fade').click()`); await shot('08_lateral_cortex');
});
