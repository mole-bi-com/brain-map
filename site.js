// Chapter buttons under each video.
const chapters = await (await fetch('videos/chapters.json')).json();
for (const v of document.querySelectorAll('video[data-id]')) {
  const ul = document.createElement('ul');
  ul.className = 'chapters';
  for (const [t, title] of chapters[v.dataset.id]) {
    const b = document.createElement('button'), s = document.createElement('span');
    s.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    b.append(s, title);
    b.onclick = () => { v.currentTime = t; v.play(); v.scrollIntoView({ block: 'nearest' }); };
    ul.append(Object.assign(document.createElement('li'), {}));
    ul.lastChild.append(b);
  }
  v.after(ul);
}
