"""Build the offline homework archive and extract a clean copy for UI checks."""
from pathlib import Path
from tempfile import mkdtemp
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output"
TMP = ROOT / "tmp"
FILES = [
    "products.js", "advice.js", "advice.css", "tour.js", "tour.css",
    "scene.js", "studio.js", "report.js", "walk.js", "paint.js", "v2.css", "report.css", "paint.css",
    "README.md", "index.html", "app.css", "app.js", "visual.js", "catalog.js",
    "engine.js", "assets/mark.svg", "assets/example.png", "assets/bedroom.jpg",
    "assets/rooms/CREDITS.md",
    *(f"assets/rooms/{room}-{style}.jpg" for room in ("living", "bed") for style in range(3)),
]


def build():
    OUT.mkdir(exist_ok=True)
    TMP.mkdir(exist_ok=True)
    test_dir = Path(mkdtemp(prefix="unpacked-", dir=TMP))
    archive = test_dir / "CosyRoomAI_MVP.zip"
    with ZipFile(archive, "w", ZIP_DEFLATED, compresslevel=9) as bundle:
        for name in FILES:
            source = ROOT / name
            if source.resolve() != source or not source.is_file():
                raise ValueError(f"Expected local project file {name}")
            bundle.write(source, name)
    with ZipFile(archive) as bundle:
        if bundle.namelist() != FILES or bundle.testzip() is not None:
            raise ValueError("Unexpected archive contents")
        bundle.extractall(test_dir)
    for name in FILES:
        if (test_dir / name).read_bytes() != (ROOT / name).read_bytes():
            raise ValueError(f"Different content for {name}")
    archive.replace(OUT / archive.name)
    print(test_dir / "index.html")


if __name__ == "__main__":
    build()
