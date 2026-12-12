"""Bundle the existing frontend into a portable offline HTML document."""
import base64
import hashlib
import html
import json
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "tmp" / "desktop" / "CosyRoomAI.html"
MIME = {".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png"}


def image(name: str) -> str:
    path = ROOT / "assets" / name
    data = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{MIME[path.suffix]};base64,{data}"


def embed_photos(source: str) -> str:
    # Replace the photo URLs used both directly and inside UI template literals.
    source = source.replace("'assets/bedroom.jpg'", "roomPhotos.bed")
    source = source.replace("'assets/example.png'", "roomPhotos.living")
    source = source.replace("`assets/rooms/${project.room}-${project.style}.jpg`",
                            "roomPhotos[project.room + project.style]")
    for style in ("i", "p.style"):
        source = source.replace(
            'src="assets/rooms/${p.room}-${' + style + '}.jpg"',
            'src="${roomPhotos[p.room + ' + style + ']}"',
        )
    if "assets/" in source:
        raise ValueError("Check new runtime asset references in app.js")
    photos = {"bed": image("bedroom.jpg"), "living": image("example.png")}
    for room in ("bed", "living"):
        for style in range(3):
            photos[f"{room}{style}"] = image(f"rooms/{room}-{style}.jpg")
    return "'use strict';\nconst roomPhotos = " + json.dumps(photos) + ";\n" + source


def bundle() -> str:
    page = (ROOT / "index.html").read_text(encoding="utf-8")
    page = page.replace("assets/mark.svg", image("mark.svg"))
    def stylesheet(match):
        css = (ROOT / match.group(1)).read_text(encoding="utf-8")
        if "</style" in css.lower() or "url(" in css or "@import" in css:
            raise ValueError("Check stylesheet dependencies before bundling")
        return f"<style>{css}</style>"

    page = re.sub(r'<link rel="stylesheet" href="([\w.-]+\.css)">', stylesheet, page)

    # Inline scripts execute after the UI exists. Hash exactly the LF-normalised
    # script text that browsers will see, keeping arbitrary injected JS blocked.
    tags = []
    hashes = []
    pattern = r'  <script defer src="([\w.-]+\.js)"></script>\n'
    names = re.findall(pattern, page)
    if "app.js" not in names:
        raise ValueError("Missing application entry point in index.html")
    page = re.sub(pattern, "", page)
    for name in names:
        source = (ROOT / name).read_text(encoding="utf-8")
        if name == "app.js":
            source = embed_photos(source)
        if "</script" in source.lower():
            raise ValueError(f"Unexpected closing script tag in {name}")
        sha = hashlib.sha256(source.encode("utf-8")).digest()
        hashes.append("'sha256-" + base64.b64encode(sha).decode("ascii") + "'")
        tags.append(f"<script>{source}</script>")
    policy = (
        "default-src 'none'; script-src " + " ".join(hashes) +
        "; img-src data: blob:; style-src 'unsafe-inline'; connect-src 'none'; "
        "object-src 'none'; base-uri 'none'; form-action 'none'"
    )
    page, count = re.subn(
        r'<meta http-equiv="Content-Security-Policy" content="[^"]*">',
        f'<meta http-equiv="Content-Security-Policy" content="{policy}">', page,
    )
    if count != 1 or re.search(r'<script\b|<link rel="stylesheet"|assets/', page):
        raise ValueError("Check index.html for unbundled dependencies")
    credits = (ROOT / "assets/rooms/CREDITS.md").read_text(encoding="utf-8")
    tags.append('<template id="image-credits">' + html.escape(credits) + '</template>')
    return page.replace("</body>", "\n".join(tags) + "\n</body>")


def build() -> Path:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(bundle().encode("utf-8"))
    return OUT


if __name__ == "__main__":
    print(build())
