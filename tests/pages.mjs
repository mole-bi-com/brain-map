// Usage: node tests/pages.mjs [shots-dir]
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { wait, cdp, ev, shot, check, run } from './driver.mjs';

await run('index.html', async () => {
  const root = await ev(`return new URL('../../', location.href).href`);
  const go = async (p) => { await cdp('Page.navigate', { url: root + p }); await wait(1200); };
  const links = new Set(), seen = [];
  const listed = () => ev(`const f=await import('${root}films.js'); return Object.fromEntries(['brain-3d-board','brain-3d-draw','brain-3d-draw-2','brain-3d-draw-3','brain-3d-tracts','brain-flat-map','neuralink'].filter(f.hosted).map(n=>[n,f.hosted(n)]))`); // asked on the page: an English page prefers the English film
  for (const p of ['index.html', 'days.html', 'body-and-brain.html', 'llm.html', 'robot.html', 'neuralink.html', 'brain.html', 'credits.html', 'en/index.html', 'en/days.html', 'en/body-and-brain.html', 'en/llm.html', 'en/robot.html', 'en/brain.html', 'en/credits.html', 'en/notes/brain-draw-sheets.html']) {
    for (const [w, h] of [[390, 844], [1280, 900]]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
      await go(p);
      check(`${p} ${w}: no sideways scroll`, await ev(`return document.documentElement.scrollWidth<=innerWidth`));
      await shot(`${p.split('.')[0].replaceAll('/', '_')}_${w}`);
    }
    for (const l of await ev(`return [...document.querySelectorAll('a[href],img[src],video[src]')].map(e=>(e.href||e.src).split('#')[0])`)) if (l.startsWith(root)) links.add(l);
    const films = await listed();
    for (const id of await ev(`return [...document.querySelectorAll('section.video')].map(s=>s.id)`)) {
      seen.push(id);
      if (films[id]) {
        const r = await ev(`const s=document.getElementById('${id}'), b=s.querySelectorAll('.chapters button'), src=()=>s.querySelector('iframe')?.src; const before={video:!!s.querySelector('video'),frame:!!src(),img:s.querySelector('.player img')?.src}; const times=[1,2].map(i=>{b[i].click(); const [m,x]=b[i].querySelector('span').textContent.split(':'); return [src(),m*60+ +x]}); return {before,times,n:b.length,wide:s.querySelector('.player').offsetWidth,sec:s.offsetWidth}`);
        check(`${id} plays from YouTube, and a chapter starts at its second`, !r.before.video && !r.before.frame && r.before.img === `${root}videos/${id}.jpg` && r.n > 5 && r.times.every(([u, t]) => u === `https://www.youtube-nocookie.com/embed/${films[id][0].id}?autoplay=1&start=${t}`), r);
        await shot(`youtube_${id}`);
        continue;
      }
      const r = await ev(`const v=document.querySelector('video[data-id="${id}"]'); v.muted=true; const b=document.querySelectorAll('#${id} .chapters button'); b[1].click(); const t0=Date.now(); while(Date.now()-t0<20000&&!(v.currentTime>0.3&&v.readyState>2&&!v.paused&&!v.seeking))await new Promise(r=>setTimeout(r,100)); await new Promise(r=>setTimeout(r,700)); const t=v.currentTime; v.pause(); const o={n:b.length,t,d:v.duration,w:v.videoWidth,seekable:v.seekable.length&&v.seekable.end(0)}; v.removeAttribute('src'); v.load(); return o`); // let go of the file: over HTTP/1.1 six open videos use up every connection and the next page never loads
      const jumped = !process.env.SITE || r.t > 15; // the plain local server cannot seek
      check(`${id} plays`, r.t > 0.3 && r.w === 1920 && r.n > 5 && jumped, r);
    }
  }
  await go('index.html#days');
  check('old #days address opens days.html', await ev(`return location.pathname.endsWith('/days.html')`));
  check('the seven films have their places', ['brain-3d-board', 'brain-3d-draw', 'brain-3d-draw-2', 'brain-3d-draw-3', 'brain-3d-tracts', 'brain-flat-map', 'neuralink'].every((n) => seen.includes(n)), seen);
  const films = await listed(), file = seen.find((n) => !films[n]), tube = seen.find((n) => films[n]);
  const open = (n) => `const a=document.querySelector('a[data-film="${n}"]'); a.closest('details').open=true; a.click(); const li=a.parentNode;`;
  if (file) {
    const film = await ev(`${open(file)} const v=li.querySelector('video'); v.muted=true; v.play(); const t0=Date.now(); while(Date.now()-t0<20000&&!(v.currentTime>0.3))await new Promise(r=>setTimeout(r,100)); return {t:v.currentTime,w:v.videoWidth,stay:location.pathname.endsWith('/days.html')}`);
    check('a film plays in place on days.html', film.t > 0.3 && film.w === 1920 && film.stay, film);
  }
  if (tube) {
    const film = await ev(`${open(tube)} const src=li.querySelector('iframe')?.src, others=document.querySelectorAll('.days video, .days .player').length; li.scrollIntoView(); return {src,others,stay:location.pathname.endsWith('/days.html')}`);
    check('a YouTube film plays in place on days.html', film.src === `https://www.youtube-nocookie.com/embed/${films[tube][0].id}?autoplay=1` && film.others === 1 && film.stay, film);
    await shot('youtube_days');
    check('a second press closes it', await ev(`${open(tube)} return !document.querySelector('.days .player')`));
  }
  for (const l of links) check(`exists: ${l.slice(root.length)}`, await ev(`return (await fetch('${l}',{method:'HEAD'})).ok`));
  // New films go to YouTube first (README). Only the files listed in videos/SHA256SUMS may be here, unchanged.
  if (!process.env.SITE) {
    const top = join(dirname(fileURLToPath(import.meta.url)), '..');
    const may = new Set(readFileSync(join(top, 'videos/SHA256SUMS'), 'utf8').trim().split('\n'));
    const here = readdirSync(top, { recursive: true }).filter((f) => /\.(mp4|mov|webm|m4v|mkv)$/i.test(f) && !f.startsWith('.git/'));
    const extra = here.filter((f) => !may.has(`${createHash('sha256').update(readFileSync(join(top, f))).digest('hex')}  ${f.replace(/^videos\//, '')}`));
    check('no new or changed film file', extra.length === 0, extra);
  }
});
