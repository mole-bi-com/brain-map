// The films on YouTube. Every address lives in videos/youtube.txt; site.js, watch.js and days.html read it through here.
const base = new URL('.', import.meta.url);
const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const lang = document.documentElement.lang === 'en' ? 'en' : 'ko';
const say = {
  ko: { film: '영상', many: (n) => `영상 ${n}편`, on: '유튜브에서 보기', play: '영상 재생' },
  en: { film: 'Film', many: (n) => `${n} films`, on: 'Watch on YouTube', play: 'play film' },
}[lang];
const watch = (id) => `https://www.youtube.com/watch?v=${id}`;

const films = {};   // name of a note or a film -> [{ id, len, at }], for the edition this page belongs to
const korean = {};  // the same for the Korean films: an English page shows one where no English film is listed yet
const text = await fetch(new URL('videos/youtube.txt', base)).then((r) => (r.ok ? r.text() : ''), () => '');
for (const raw of text.split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const [name, url = '', len = '', at = '', edition = ''] = line.split('|').map((s) => s.trim());
  const id = url.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/)?.[1];
  if (!id || !['', 'ko', 'en'].includes(edition)) { console.warn(`youtube.txt: ${line}`); continue; }
  for (const [list, of] of [[films, lang], [korean, 'ko']]) if ((edition || 'ko') === of) (list[name] ??= []).push({ id, len, at });
}
const hosted = (name) => (films[name] ?? korean[name])?.[0];   // one of the seven films that have their own place on a page

// A picture that becomes the YouTube player after a press; play(t) starts it at second t.
// The player loads only then. YouTube refuses to play without a referrer.
function player({ id, len }, title, img = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`) {
  const button = make('button', { type: 'button' }, make('img', { src: img, alt: '' }));
  button.setAttribute('aria-label', `${title} ${say.play}`);
  const box = make('div', { className: 'player' }, button, make('p', { className: 'sub' }, len && `${len} · `, make('a', { href: watch(id), textContent: say.on })));
  const play = (t = 0) => box.firstChild.replaceWith(make('iframe', { src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1${t ? `&start=${t}` : ''}`, title, allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture', referrerPolicy: 'strict-origin-when-cross-origin' }));
  button.onclick = () => play();
  return { box, play };
}
export { films, hosted, make, player, say, watch };
