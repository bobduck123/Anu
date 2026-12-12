"""Build compact local texture derivatives from the per-file verified acquisition library."""
import hashlib
import json
from pathlib import Path
import shutil
import sys

from PIL import Image

source = Path(sys.argv[1])
dest = Path(__file__).resolve().parents[1] / "assets"
dest.mkdir(exist_ok=True)
records = json.loads((source / "provenance.json").read_text(encoding="utf-8-sig"))
for record in records:
    for name, item in record.get("maps", {"environment": record["original"]}).items():
        src = source / item["file"]
        if hashlib.sha256(src.read_bytes()).hexdigest() != item["sha256"]:
            raise ValueError(f"Source changed: {src.name}")
        if name == "environment":
            out = dest / "studio.hdr"
            shutil.copyfile(src, out)
        else:
            out = dest / f"{record['id']}-{name}.webp"
            with Image.open(src) as texture:
                texture.thumbnail((768, 768), Image.Resampling.LANCZOS)
                texture.save(out, quality=91 if name == "normal" else 85, method=6)
        item["runtimeFile"] = out.name
        item["runtimeSha256"] = hashlib.sha256(out.read_bytes()).hexdigest()
        item["runtimeBytes"] = out.stat().st_size
(dest / "sources.json").write_text(json.dumps(records, indent=2) + "\n", encoding="utf-8")
