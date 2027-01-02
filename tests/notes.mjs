// Every note page: fits a phone, pictures and links work, no conversion leftovers.
// Usage: node tests/notes.mjs [shots-dir] [part/parts]   e.g. node tests/notes.mjs "" 1/3
import { wait, cdp, ev, shot, check, run } from './driver.mjs';
const [part, parts] = (process.argv[3] ?? '1/1').split('/').map(Number);

await run('index.html', async () => {
  const root = await ev(`return new URL('../../', location.href).href`);
  const hubs = ['body-and-brain.html', 'llm.html', 'robot.html'];
  const list = await ev(`const o=new Set(); for(const h of ${JSON.stringify(hubs)}){const d=new DOMParser().parseFromString(await (await fetch('${root}'+h)).text(),'text/html'); for(const a of d.querySelectorAll('.notes a:not([href^="http"])'))o.add(a.getAttribute('href'))} return [...o]`);
  check('notes are listed', list.length > 40, list.length);
  const pages = [...(part === 1 ? hubs : []), ...list.filter((_, i) => i % parts === part - 1)], links = new Set();
  for (const p of pages) {
    const bad = [];
    for (const [w, h] of [[1280, 900], [390, 844]]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
      await cdp('Page.navigate', { url: root + p });
      for (let i = 0; i < 80 && !(await ev(`return location.href==='${root + p}' && document.readyState==='complete'`)); i++) await wait(50);
      const wide = await ev(`const W=document.documentElement.scrollWidth; return W<=innerWidth?null:[W,...[...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&!e.closest('.scroll,pre,.mx,math')).slice(0,3).map(e=>e.tagName+' '+e.textContent.slice(0,60))]`);
      if (wide) bad.push(w, wide);
      await shot(`${p.replace(/.*\//, '').replace('.html', '')}_${w}`);
    }
    const r = await ev(`const o=[];
      for(const i of document.images){i.loading='eager'; try{await i.decode()}catch{o.push('picture '+i.getAttribute('src'))}}
      for(const a of document.querySelectorAll('a[href*="#"]')){const u=new URL(a.href); if(u.pathname===location.pathname&&!document.getElementById(decodeURIComponent(u.hash.slice(1))))o.push('anchor '+u.hash)}
      const c=document.querySelector('main').cloneNode(true); c.querySelectorAll('code,math').forEach(e=>e.remove());
      const m=c.textContent.match(/.{0,30}(IMG:|\\[\\[|\\]\\]|\\*\\*|\\$\\$|\\\\(frac|text|cdot|times)|\\]\\().{0,30}/g); if(m)o.push(...m.slice(0,6));
      return o`);
    check(p, !bad.length && !r.length, [...bad, ...r]);
    for (const l of await ev(`return [...document.querySelectorAll('a[href]')].map(e=>e.href.split('#')[0])`)) if (l.startsWith(root)) links.add(l);
  }
  for (const l of links) if (!(await ev(`return (await fetch('${l}',{method:'HEAD'})).ok`))) check(`exists: ${l.slice(root.length)}`, false);
});
