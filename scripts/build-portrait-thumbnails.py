"""Build navigation-only WebP derivatives; never rewrite source artwork."""
from pathlib import Path
from PIL import Image, ImageOps
from io import BytesIO
import hashlib
import json
import subprocess

root = Path("images/thumbnails")
root.mkdir(parents=True, exist_ok=True)
# Only assets already in the public character/library directories.
paths = sorted(p for folder in ("images/characters", "images/library")
               for p in Path(folder).glob("*")
               if p.is_file() and p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"))
total_before = total_after = count = 0
for path in paths:
    raw = path.read_bytes()
    sha = hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()
    # Confirm the derivative uses the real Git object identity.
    assert subprocess.check_output(["git", "hash-object", str(path)], text=True).strip() == sha
    with Image.open(BytesIO(raw)) as opened:
        image = ImageOps.exif_transpose(opened)
        image.thumbnail((640, 640), Image.Resampling.LANCZOS)
        image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
        buf = BytesIO()
        image.save(buf, "WEBP", quality=85, method=6)
        data = buf.getvalue()
    if len(data) >= len(raw):
        continue
    dest = root / (sha + ".webp")
    dest.write_bytes(data)
    with Image.open(dest) as verified:
        assert max(verified.size) <= 640 and verified.format == "WEBP"
    count += 1
    total_before += len(raw)
    total_after += len(data)
print("THUMBNAIL_SUMMARY " + json.dumps({"count":count,"originalBytes":total_before,"thumbnailBytes":total_after}))
