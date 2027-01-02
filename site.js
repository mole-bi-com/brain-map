// The films on a page: from YouTube when videos/youtube.txt has the film's name, else the file here. Chapter buttons go under each.
import { films, player } from './films.js';
const chapters = await (await fetch('videos/chapters.json')).json();
for (const v of document.querySelectorAll('video[data-id]')) {
  const name = v.dataset.id, film = films[name]?.[0];
  let box = v, play = (t) => { v.currentTime = t; v.play(); };
  if (film) {
    ({ box, play } = player({ id: film.id, len: '' }, v.getAttribute('aria-label'), v.poster));   // the page already gives the length
    v.replaceWith(box);
  }
  const ul = document.createElement('ul');
  ul.className = 'chapters';
  for (const [t, title] of chapters[name]) {
    const b = document.createElement('button'), s = document.createElement('span');
    s.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    b.append(s, title);
    b.onclick = () => { play(t); box.scrollIntoView({ block: 'nearest' }); };
    ul.append(Object.assign(document.createElement('li'), {}));
    ul.lastChild.append(b);
  }
  box.after(ul);
}
