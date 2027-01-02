// YouTube films beside the notes. Every address lives in videos/youtube.txt, one line per film; nothing else has to change.
import { films, make, player, say, watch } from './films.js';

// A list page: a small picture beside each note or film that is on YouTube.
for (const a of document.querySelectorAll('.notes a[href]')) {
  if (a.closest('.days')) continue;
  const list = films[a.getAttribute('href').match(/(?:notes\/([\w-]+)\.html|#([\w-]+))$/)?.slice(1).find(Boolean)];
  if (!list) continue;
  const label = list.length > 1 ? say.many(list.length) : `${say.film} ${list[0].len}`.trim();
  const link = make('a', { className: 'film', href: watch(list[0].id) },
    make('img', { src: `https://i.ytimg.com/vi/${list[0].id}/mqdefault.jpg`, alt: '', loading: 'lazy' }), make('em', { textContent: label }));
  link.setAttribute('aria-label', `${a.querySelector('b').textContent} ${label}, ${say.on}`);
  a.after(link);
  a.parentNode.classList.add('has-film');
}

// A note page: the film under the title, or above the section whose heading starts with the last field.
const here = films[location.pathname.match(/\/notes\/([\w-]+)(?:\.html)?$/)?.[1]] ?? [];
const title = document.querySelector('h1')?.textContent;
for (const { id, len, at } of here) {
  const head = at && [...document.querySelectorAll('.note h2, .note h3')].find((h) => h.textContent.trim().startsWith(at));
  if (at && !head) console.warn(`youtube.txt: no section "${at}"`);
  const { box } = player({ id, len }, title);
  if (head) head.after(box); else document.querySelector('.toc').before(box);
}
