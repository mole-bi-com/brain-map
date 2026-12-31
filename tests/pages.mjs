// Usage: node tests/pages.mjs [shots-dir]
import { wait, cdp, ev, shot, check, run } from './driver.mjs';

await run('index.html', async () => {
  const root = await ev(`return new URL('../../', location.href).href`);
  const go = async (p) => { await cdp('Page.navigate', { url: root + p }); await wait(1200); };
  const links = new Set();
  for (const p of ['index.html', 'days.html', 'body-and-brain.html', 'llm.html', 'robot.html', 'neuralink.html', 'brain.html', 'credits.html']) {
    for (const [w, h] of [[390, 844], [1280, 900]]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
      await go(p);
      check(`${p} ${w}: no sideways scroll`, await ev(`return document.documentElement.scrollWidth<=innerWidth`));
      await shot(`${p.split('.')[0]}_${w}`);
    }
    for (const l of await ev(`return [...document.querySelectorAll('a[href],img[src],video[src]')].map(e=>(e.href||e.src).split('#')[0])`)) if (l.startsWith(root)) links.add(l);
    const ids = await ev(`return [...document.querySelectorAll('video')].map(v=>v.dataset.id)`);
    for (const id of ids) {
      const r = await ev(`const v=document.querySelector('video[data-id="${id}"]'); v.muted=true; const b=document.querySelectorAll('#${id} .chapters button'); b[1].click(); const t0=Date.now(); while(Date.now()-t0<20000&&!(v.currentTime>0.3&&v.readyState>2&&!v.paused&&!v.seeking))await new Promise(r=>setTimeout(r,100)); await new Promise(r=>setTimeout(r,700)); const t=v.currentTime; v.pause(); const o={n:b.length,t,d:v.duration,w:v.videoWidth,seekable:v.seekable.length&&v.seekable.end(0)}; v.removeAttribute('src'); v.load(); return o`); // let go of the file: over HTTP/1.1 six open videos use up every connection and the next page never loads
      const jumped = !process.env.SITE || r.t > 15; // the plain local server cannot seek
      check(`${id} plays`, r.t > 0.3 && r.w === 1920 && r.n > 5 && jumped, r);
    }
  }
  await go('index.html#days');
  check('old #days address opens days.html', await ev(`return location.pathname.endsWith('/days.html')`));
  const film = await ev(`const a=document.querySelector('a[data-film]'); a.click(); const v=a.parentNode.querySelector('video'); v.muted=true; v.play(); const t0=Date.now(); while(Date.now()-t0<20000&&!(v.currentTime>0.3))await new Promise(r=>setTimeout(r,100)); return {t:v.currentTime,w:v.videoWidth,stay:location.pathname.endsWith('/days.html')}`);
  check('a video plays in place on days.html', film.t > 0.3 && film.w === 1920 && film.stay, film);
  for (const l of links) check(`exists: ${l.slice(root.length)}`, await ev(`return (await fetch('${l}',{method:'HEAD'})).ok`));
});
