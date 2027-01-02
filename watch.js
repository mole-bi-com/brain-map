// YouTube films beside the notes. Every address lives in videos/youtube.txt, one line per film; nothing else has to change.
const base = new URL('.', import.meta.url);
const films = {};
for (const raw of (await (await fetch(new URL('videos/youtube.txt', base))).text()).split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const [note, url = '', len = '', at = ''] = line.split('|').map((s) => s.trim());
  const id = url.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/)?.[1];
  if (id) (films[note] ??= []).push({ id, len, at }); else console.warn(`youtube.txt: ${line}`);
}
const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const watch = (id) => `https://www.youtube.com/watch?v=${id}`;

// A list page: a small picture beside each note that has a film.
for (const a of document.querySelectorAll('.notes a')) {
  const list = films[a.getAttribute('href').match(/notes\/([\w-]+)\.html$/)?.[1]];
  if (!list) continue;
  const label = list.length > 1 ? `영상 ${list.length}편` : `영상 ${list[0].len}`.trim();
  const link = make('a', { className: 'film', href: watch(list[0].id) },
    make('img', { src: `https://i.ytimg.com/vi/${list[0].id}/mqdefault.jpg`, alt: '', loading: 'lazy' }), make('em', { textContent: label }));
  link.setAttribute('aria-label', `${a.querySelector('b').textContent} ${label}, 유튜브에서 보기`);
  a.after(link);
  a.parentNode.classList.add('has-film');
}

// A note page: the film under the title, or above the section whose heading starts with the last field.
const here = films[location.pathname.match(/\/notes\/([\w-]+)(?:\.html)?$/)?.[1]] ?? [];
const title = document.querySelector('h1')?.textContent;
for (const { id, len, at } of here) {
  const head = at && [...document.querySelectorAll('.note h2, .note h3')].find((h) => h.textContent.trim().startsWith(at));
  if (at && !head) console.warn(`youtube.txt: no section "${at}"`);
  const play = make('button', { type: 'button' }, make('img', { src: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, alt: '' }));
  play.setAttribute('aria-label', `${title} 영상 재생`);
  // The player loads only after a press. YouTube refuses to play without a referrer.
  play.onclick = () => play.replaceWith(make('iframe', { src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`, title, allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture', referrerPolicy: 'strict-origin-when-cross-origin' }));
  const box = make('div', { className: 'player' }, play, make('p', { className: 'sub' }, len && `${len} · `, make('a', { href: watch(id), textContent: '유튜브에서 보기' })));
  if (head) head.after(box); else document.querySelector('.toc').before(box);
}
