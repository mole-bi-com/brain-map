"""Build the overseas edition's list pages (home, by date, three subjects) from the Korean ones.
Same menu, same groups, same order, because every page is made from its Korean twin. Called by editions.py.
English wording: english_lists.tsv (Korean, tab, English). A line missing there stays Korean on the page and is printed.
A row whose note or film has an English page links to it. Any other row links to the Korean page and says so."""
import re
from datetime import date
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
EN = SITE / "en"
LISTS = ["index.html", "days.html", "body-and-brain.html", "llm.html", "robot.html"]
# Notes with passages the overseas edition leaves out (company reviews, questions to companies, in English and Chinese too).
# They are listed without a link until their English page exists.
NO_LINK = {"hand-retarget", "heuristic-robot", "heuristic-robot-quiz", "agent-code-hands", "humanoid-balance", "surgery-autonomy"}
HANGUL = re.compile("[가-힣]")
FOOT = """<footer>
<p>Personal study material, not medical advice. It may contain mistakes. All narration in the films is synthetic, made with AI.</p>
<p>The layout of the brain map and the brain lecture notes follow lectures by Park Mun-ho (박문호), rearranged for study. The lecturer did not make or review this material. <a href="credits.html">Sources and licences</a></p>
</footer>"""
n_of = lambda n, one, many: f"{n} {one if n == '1' else many}"


def rules(s):
    """Labels made of a number and a fixed word."""
    if m := re.fullmatch(r"(\d+)년 (\d+)월 (\d+)일 \(.\)", s):
        d = date(*map(int, m.groups()))
        return f"{d:%A}, {d.day} {d:%B %Y}"
    if m := re.fullmatch(r"노트(?: ([\d-]+))?(?: (심화|과제))?", s):
        return "Note" + (f" {m[1]}" if m[1] else "") + {"심화": ", advanced", "과제": ", exercises"}.get(m[2], "")
    if m := re.fullmatch(r"(\d+)(?:~(\d+))?장(?: (심화|읽을거리))?", s):
        return (f"Chapters {m[1]} to {m[2]}" if m[2] else f"Chapter {m[1]}") + {"심화": ", advanced", "읽을거리": ", reading"}.get(m[3], "")
    if m := re.fullmatch(r"영상 ([\d:]+)", s):
        return f"Film {m[1]}"
    parts = []
    for p in s.split(", "):
        if p == "3D 뷰어": parts.append("3D viewers")
        elif m := re.fullmatch(r"(노트|영상|3D) (\d+)[편개]", p):
            parts.append(n_of(m[2], *{"노트": ("note", "notes"), "영상": ("film", "films"), "3D": ("3D view", "3D views")}[m[1]]))
        else: return None
    return ", ".join(parts)


def build():
    table = dict(l.split("\t") for l in (SITE / "tools/english_lists.tsv").read_text().splitlines() if l)
    missing = []
    films = {}  # English films on YouTube, by name: their length
    for l in (SITE / "videos/youtube.txt").read_text().splitlines():
        f = [x.strip() for x in l.split("|")]
        if not l.startswith("#") and len(f) > 4 and f[4] == "en" and f[1]: films[f[0]] = f[2]
    ids = {p: set(re.findall(r' id="([^"]+)"', (EN / p).read_text())) for p in ("brain.html",)}
    noted = {p.stem for p in (EN / "notes").glob("*.html")}

    def say(s):
        t = s.strip()
        if not HANGUL.search(t): return s
        num = re.match(r"(\d+\. )(.+)", t)
        out = table.get(t) or rules(t) or (num and table.get(num[2]) and num[1] + table[num[2]])
        if not out:
            missing.append(t)
            return s
        return s.replace(t, out)

    def goes(url):
        """Where a link of the Korean page leads from here, and whether that is an English page."""
        if re.match(r"https?:|#|data:", url): return url, True
        path, _, frag = url.partition("#")
        if path in LISTS + ["credits.html"] or url in ids or (path.startswith("notes/") and (EN / path).exists()) or frag in ids.get(path, ()): return url, True
        return "../" + url, path.startswith(("viewer/", "camera/", "img/"))

    def link(m):
        url, here = goes(m[2])
        return f'{m[1]}"{url}"' + ("" if here or m[1] != "href=" else ' hreflang="ko"')

    def row(m):
        """One line of a list: its link, and what the reader will find behind it."""
        a, inner = m[1], m[2]
        url = re.search(r'href="([^"]+)"', a)[1]
        to, here = goes(url)
        name = re.sub(r".*(?:/|#)|\.html$", "", url)
        mark = ""
        inner = re.sub(r"<i>(?!영상 재생)([^<]*)</i>", lambda m: f"<i>{say(m[1])}</i>", inner)
        if "#" in url:
            if here and name in films: inner = re.sub(r"Film [\d:]+", f"Film {films[name]}".strip(), inner)
            else: mark = "Korean voice" if here else "in Korean"
            if not here: a = re.sub(r' data-film="[^"]*"', "", a)
        elif not here:
            mark = "English to come" if name in NO_LINK else "in Korean"
        if mark == "English to come": a = re.sub(r' href="[^"]*"', "", a)
        if "data-film" not in a: inner = inner.replace("<i>영상 재생</i>", "<i>Film</i>")
        inner = inner.replace("<i>영상 재생</i>", "<i>Play</i>")
        if mark: inner = re.sub(r"</i>", f" · {mark}</i>", inner, count=1) if "<i>" in inner else inner.replace("</b>", f"</b><i>{mark}</i>", 1)
        return f"<li><a{a}>{inner}</a></li>"

    for page in LISTS:
        ko = (SITE / page).read_text()
        ko = re.sub(r'<a class="edition"[^>]*>[^<]*</a>|<link rel="alternate" hreflang[^>]*>\n', "", ko)
        # Films marked data-ko are for the Korean edition only: no row here, and the first page does not count them.
        ko = re.sub(r"<li[^>]* data-ko>.*?</li>", "", ko)
        if page == "index.html":
            only_ko = (SITE / "body-and-brain.html").read_text().count(" data-ko>")
            ko = re.sub(r'(body-and-brain\.html">뇌와 몸</a></h2>.*?영상 )(\d+)', lambda m: m[1] + str(int(m[2]) - only_ko), ko, count=1)
        head, rest = ko.split("<main>", 1)
        main, tail = rest.split("</main>", 1)
        head = head.replace('<html lang="ko">', '<html lang="en">').replace('aria-label="사이트"', 'aria-label="Site"').replace('href="site.css"', 'href="../site.css"')
        head = re.sub(r"<title>(.*?)</title>", lambda m: "<title>" + " · ".join(say(x) for x in m[1].split(" · ")) + "</title>", head)
        head = re.sub(r'(name="description" content=")([^"]*)', lambda m: m[1] + say(m[2]).replace('"', "&quot;"), head)
        nav = lambda s: re.sub(r">([^<>]+)<", lambda m: f">{say(m[1])}<", s)
        cut = head.index("<nav")
        main = re.sub(r"(<p[^>]*>)(.*?)(</p>)", lambda m: m[1] + say(m[2]) + m[3], main, flags=re.S)
        if page == "index.html":  # how much of each subject is in English
            def count(m):
                own = set(re.findall(r'notes/([\w-]+)\.html', (SITE / m[1]).read_text().split("<main>")[1]))
                k = len(own & noted)
                return m[0][:-4] + (f"; {k} in English so far</p>" if k else "; in Korean for now</p>")
            main = re.sub(r'<h2><a href="([\w-]+\.html)">.*?<p class="sub">[^<]*</p>', count, main, flags=re.S)
            first = ['<a href="brain.html">Draw the brain in boxes</a>'] + [f'<a href="notes/{p.name}">{re.search(r"<h1>(.*?)</h1>", p.read_text())[1]}</a>' for p in sorted((EN / "notes").glob("*.html"))[:5]]
            main = main.replace("<h2>", f'<p class="sub">English pages are being added one at a time. Ready now: {"; ".join(first)}.</p>\n<h2>', 1)
        else:
            extra = ' "English to come" means the note is not open in this edition yet.' if page in ("days.html", "robot.html") else ""
            main = re.sub(r"(</h1>\n<p[^>]*>.*?</p>)", lambda m: m[1] + f'\n<p class="sub">Rows marked "in Korean" open the Korean edition.{extra}</p>', main, count=1, flags=re.S)
        main = re.sub(r"<li><a( [^>]*)>(<b>.*?)</a></li>", row, main)
        main = re.sub(r'((?:href|src)=)"([^"]+)"', link, main)
        main = re.sub(r">([^<>]+)<", lambda m: f">{say(m[1])}<", main)
        script = ""
        if page == "days.html":
            script = re.search(r"<script type=\"module\">.*?</script>\n", tail, re.S)[0].replace("`videos/", "`../videos/").replace("{ films, player } from './films.js'", "{ hosted, player } from '../films.js'").replace("films[name][0]", "hosted(name)").replace("films[name]", "hosted(name)")
            assert "hosted(name)" in script and "'../films.js'" in script, "the script of days.html changed: look at this replacement"
        out = head[:cut] + nav(head[cut:]) + "<main>" + main + "</main>\n" + FOOT + "\n" + script + "</body>\n</html>\n"
        (EN / page).write_text(out)
    for t in dict.fromkeys(missing): print("No English yet, add it to tools/english_lists.tsv:", t)
    return missing
