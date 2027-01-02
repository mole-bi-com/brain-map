"""Refresh the public site from the working folders: viewer/ and videos/. Only what is listed here is copied.
Run: python3 tools/build.py   (needs ffmpeg), or "python3 tools/build.py videos" for the videos only. The pages in the top folder are edited by hand."""
import sys
import json, re, shutil, struct, subprocess
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
SRC = SITE.parent
V = SRC / "09_해부학_뷰어"
OUT = SITE / "viewer"

APP = ["index.html", "body.html", "style.css", "main.js", "pane.js", "brain.js", "body.js"]
DATA = ["ours_brain", "pairs_brain", "real_fix", "massp", "notes_brain", "ours_body", "pairs_body", "notes_body"]
MODELS = ["hra_brain/brain.glb", "hra_cord/cord.glb", "zanatomy/License.txt"]
ZFILES = ["cardiovascular", "visceral", "nervous", "muscular", "lymphatic", "skeletal"]
THREE = ["LICENSE", "package.json", "build/three.module.js", "build/three.core.js"] + ["examples/jsm/" + p for p in (
    "utils/SkeletonUtils.js", "utils/BufferGeometryUtils.js", "controls/OrbitControls.js", "loaders/GLTFLoader.js", "loaders/DRACOLoader.js",
    "libs/draco/gltf/draco_decoder.js", "libs/draco/gltf/draco_decoder.wasm", "libs/draco/gltf/draco_wasm_wrapper.js")]

# file name on the site -> (source without extension, poster second)
VIDEOS = {
    "neuralink": ("05_BCI/neuralink_video/out/neuralink_final", 280),
    "brain-flat-map": ("01_뇌구조/out/brain_final", 672),
    "brain-3d-board": ("02_뇌3D/ch-brain3d/out/brain3d_final", 400),
    "brain-3d-draw": ("02_뇌3D/ch-brain3d-deep-en/out/ep1_final", 324),
    "brain-3d-draw-2": ("02_뇌3D/ch-brain3d-deep-en/out/ep2_final", 441),
    "brain-3d-draw-3": ("02_뇌3D/ch-brain3d-deep-en/out/ep3_final", 258),
    "brain-3d-tracts": ("02_뇌3D/ch-tracts3d/out/tracts3d_final", 690),
}
NON_COMMERCIAL = re.compile(r"kidney|renal|ureter|cochlea|vestib|incus|malleus|stapes", re.I)


def copy(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


def strip_glb(src, dst, keep):
    """Write a GLB holding only the meshes of the nodes `keep` accepts. Their bytes go too, not just their names."""
    raw = src.read_bytes()
    n = struct.unpack("<I", raw[12:16])[0]
    g = json.loads(raw[20:20 + n])
    blob = raw[20 + n + 8:]
    for node in g["nodes"]:
        node.pop("extras", None)
        if "mesh" in node and not keep(node.get("name", "")):
            del node["mesh"]
        if "mesh" not in node:
            node.pop("name", None)  # the node stays: its children need its transform
    used = sorted({x["mesh"] for x in g["nodes"] if "mesh" in x})
    names = {}
    for x in g["nodes"]:
        if "mesh" in x:
            names.setdefault(x["mesh"], x["name"])
            x["mesh"] = used.index(x["mesh"])
    accessors, views, data = [], [], bytearray()
    amap, vmap = {}, {}

    def view(i):
        if i not in vmap:
            v = dict(g["bufferViews"][i])
            start = v.get("byteOffset", 0)
            data.extend(b"\0" * (-len(data) % 4))
            v["byteOffset"] = len(data)
            data.extend(blob[start:start + v["byteLength"]])
            vmap[i] = len(views)
            views.append(v)
        return vmap[i]

    def accessor(i):
        if i not in amap:
            a = dict(g["accessors"][i])
            assert "sparse" not in a
            if "bufferView" in a:
                a["bufferView"] = view(a["bufferView"])
            amap[i] = len(accessors)
            accessors.append(a)
        return amap[i]

    meshes = []
    for m in used:
        mesh = {"name": names[m], "primitives": []}
        for p in g["meshes"][m]["primitives"]:
            assert "targets" not in p
            p["attributes"] = {k: accessor(a) for k, a in p["attributes"].items()}
            if "indices" in p:
                p["indices"] = accessor(p["indices"])
            d = p.get("extensions", {}).get("KHR_draco_mesh_compression")
            if d:
                d["bufferView"] = view(d["bufferView"])
            mesh["primitives"].append(p)
        meshes.append(mesh)
    assert not {"images", "textures", "skins", "animations"} & set(g), src
    data.extend(b"\0" * (-len(data) % 4))
    g.update(meshes=meshes, accessors=accessors, bufferViews=views, buffers=[{"byteLength": len(data)}])
    text = json.dumps(g, ensure_ascii=False, separators=(",", ":")).encode()
    assert not NON_COMMERCIAL.search(text.decode()), (src.name, NON_COMMERCIAL.search(text.decode()))
    text += b" " * (-len(text) % 4)
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(data)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(data), b"BIN\0") + data)
    print(f"  {src.name}: {len(raw):,} -> {dst.stat().st_size:,} bytes, {len(meshes)} meshes")


def viewer():
    shutil.rmtree(OUT, ignore_errors=True)
    for f in APP:
        copy(V / "app" / f, OUT / "app" / f)
    for f in DATA:
        copy(V / "data" / f"{f}.json", OUT / "data" / f"{f}.json")
    for f in MODELS:
        copy(V / "models" / f, OUT / "models" / f)
    for f in THREE:
        copy(V / "vendor/three/package" / f, OUT / "vendor/three/package" / f)
    for f in ("index.html", "body.html"):
        p = OUT / "app" / f
        s = p.read_text(encoding="utf-8")
        for old, new in (("<header>\n", '<header>\n  <a class="home" href="../../index.html">처음으로</a>\n'),
                         ("<summary>자료 출처</summary>\n", '<summary>자료 출처</summary>\n    <p><a href="../../credits.html">출처와 사용 조건 전체 보기</a></p>\n')):
            assert s.count(old) == 1, (f, old)
            s = s.replace(old, new)
        s, n = re.subn(r'<script type="module" src="chat\.js"></script>.*\n', "", s)  # the chat needs the server on this Mac
        assert n == 1 and "chat" not in s, f
        p.write_text(s, encoding="utf-8")
    with open(OUT / "app/style.css", "a", encoding="utf-8") as h:
        h.write("\n.home,.credit a{color:var(--sub)}\n")
    pairs = json.loads((V / "data/pairs_body.json").read_text(encoding="utf-8"))
    wanted = {n for r in pairs.values() for n in r["real"]}
    other = re.compile(re.search(r"const OTHER = /(.+)/;", (V / "app/body.js").read_text(encoding="utf-8")).group(1))
    leave = re.compile(re.search(r"const LEAVE_OUT = /(.+)/;", (V / "app/body.js").read_text(encoding="utf-8")).group(1))
    for f in ZFILES:
        bone = f == "skeletal"
        strip_glb(V / f"models/zanatomy/{f}.glb", OUT / f"models/zanatomy/{f}.glb", lambda n: not leave.search(n) if bone else n in wanted or bool(other.search(n)))
    for f in ("brain.mjs", "body.mjs"):
        copy(V / "tests" / f, SITE / "tests" / f)


def videos():
    """Poster and chapters of the films that play from YouTube. No film file is copied: new films go to YouTube first (README)."""
    out = SITE / "videos"
    may = (out / "SHA256SUMS").read_text().split()[1::2]
    extra = [str(p.relative_to(SITE)) for p in SITE.rglob("*") if p.suffix.lower() in (".mp4", ".mov", ".webm", ".m4v", ".mkv") and p.relative_to(out if p.parent == out else SITE).as_posix() not in may]
    assert not extra, ("new films go to YouTube, not into this repository", extra)
    linked = {l.split("|")[0].strip() for l in (out / "youtube.txt").read_text(encoding="utf-8").splitlines() if "|" in l and not l.startswith("#")}
    index = json.loads((out / "chapters.json").read_text(encoding="utf-8"))
    for name, (src, at) in VIDEOS.items():
        if name not in linked:   # still plays the file here, which may be older than the original: its poster and chapters stay
            continue
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(at), "-i", str(SRC / f"{src}.mp4"), "-frames:v", "1", "-vf", "scale=1280:-1", "-q:v", "4", str(out / f"{name}.jpg")], check=True)
        chapters = []
        for line in (SRC / f"{src}.chapters.txt").read_text(encoding="utf-8").splitlines():
            t, title = line.split(" ", 1)
            m, s = t.split(":")
            chapters.append([int(m) * 60 + int(s), title])
        index[name] = chapters[1:]
    (out / "chapters.json").write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")


if sys.argv[1:] != ["videos"]:
    viewer()
videos()
