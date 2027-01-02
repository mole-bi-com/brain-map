// The films on YouTube. Every address lives in videos/youtube.txt; site.js, watch.js and days.html read it through here.
const base = new URL('.', import.meta.url);
const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const watch = (id) => `https://www.youtube.com/watch?v=${id}`;

const films = {};   // name of a note or a film -> [{ id, len, at }]
const text = await fetch(new URL('videos/youtube.txt', base)).then((r) => (r.ok ? r.text() : ''), () => '');
for (const raw of text.split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const [name, url = '', len = '', at = ''] = line.split('|').map((s) => s.trim());
  const id = url.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/)?.[1];
  if (id) (films[name] ??= []).push({ id, len, at }); else console.warn(`youtube.txt: ${line}`);
}

// A picture that becomes the YouTube player after a press; play(t) starts it at second t.
// The player loads only then. YouTube refuses to play without a referrer.
function player({ id, len }, title, img = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`) {
  const button = make('button', { type: 'button' }, make('img', { src: img, alt: '' }));
  button.setAttribute('aria-label', `${title} 영상 재생`);
  const box = make('div', { className: 'player' }, button, make('p', { className: 'sub' }, len && `${len} · `, make('a', { href: watch(id), textContent: '유튜브에서 보기' })));
  const play = (t = 0) => box.firstChild.replaceWith(make('iframe', { src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1${t ? `&start=${t}` : ''}`, title, allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture', referrerPolicy: 'strict-origin-when-cross-origin' }));
  button.onclick = () => play();
  return { box, play };
}
export { films, make, player, watch };
