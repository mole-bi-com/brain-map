"""Tie the two editions together: Korean at the top, English in en/ under the same file names.
Run: python3 tools/editions.py   after the note tools and before the commit. Running it twice changes nothing.
It first makes the English list pages from the Korean ones (english_lists.py), then adds to every page the switch in the menu, the language links in the head and watch.js, and it never touches the Korean text.
A page that has no twin links to the other edition's first page. An English page goes live by being put in en/, no list to keep."""
import re
from pathlib import Path

import english_lists

SITE = Path(__file__).resolve().parents[1]
URL = "https://mole-bi-com.github.io/brain-map/"


def pages(top):
    return sorted([*top.glob("*.html"), *(top / "notes").glob("*.html")])


def tie(page, here, there, lang, name):
    rel = page.relative_to(here)
    up = "../" * (len(page.relative_to(SITE).parts) - 1)
    twin = (there / rel).exists()
    target = up + ((there / (rel if twin else "index.html")).relative_to(SITE).as_posix())
    old = text = page.read_bytes().decode()
    text = re.sub(r'<a class="edition"[^>]*>[^<]*</a>', "", text)
    text = re.sub(r'<link rel="alternate" hreflang[^>]*>\n', "", text)
    text, n = re.subn(r"(<nav aria-label=[^>]*>.*?)</nav>", lambda m: f'{m[1]}<a class="edition" href="{target}" hreflang="{lang}" lang="{lang}">{name}</a></nav>', text, count=1, flags=re.S)
    assert n, f"no menu in {page}"
    if twin:
        ko = URL + rel.as_posix().replace("index.html", "")
        en = URL + "en/" + rel.as_posix().replace("index.html", "")
        text = text.replace("</head>", f'<link rel="alternate" hreflang="ko" href="{ko}">\n<link rel="alternate" hreflang="en" href="{en}">\n<link rel="alternate" hreflang="x-default" href="{en}">\n</head>', 1)
    if "watch.js" not in text and 'class="days"' not in text and ('class="notes"' in text or 'class="note"' in text):
        text = text.replace("</body>", f'<script type="module" src="{up}watch.js"></script>\n</body>', 1)
    if text != old:
        page.write_bytes(text.encode())
    return text != old, twin


if __name__ == "__main__":
    en = SITE / "en"
    before = {p: p.read_bytes() for p in pages(en)}
    english_lists.build()  # the English list pages, made from the Korean ones
    ko = [tie(p, SITE, en, "en", "English") for p in pages(SITE)]
    for p in pages(en):
        tie(p, en, SITE, "ko", "한국어")
    changed = sum(p.read_bytes() != before.get(p) for p in pages(en))
    print(f"Korean {len(ko)} pages ({sum(c for c, _ in ko)} changed, {sum(t for _, t in ko)} with an English twin), English {len(pages(en))} pages ({changed} changed)")
