"""Grade the licensed photographic linen neutral while retaining measured yarn variation."""
import hashlib
import json
import sys
from pathlib import Path
from PIL import Image, ImageStat

source = Path(sys.argv[1])
dest = Path(__file__).resolve().parents[1] / "assets"
files = json.loads((source / "rough_linen-files.json").read_text())
record = dict(id="rough_linen", source="https://polyhaven.com/a/rough_linen",
              authors=["colormass (photography)", "Rico Cilliers (processing)"],
              license="CC0-1.0", licenseEvidence="https://polyhaven.com/license", tileMetres=.27, maps={})
for channel, semantic in [("Diffuse", "albedo"), ("nor_gl", "normal"), ("Rough", "roughness")]:
    item = files[channel]["1k"]["jpg"]
    raw = source / item["url"].split("/")[-1]
    data = raw.read_bytes()
    if len(data) != item["size"] or hashlib.md5(data).hexdigest() != item["md5"]:
        raise ValueError(raw.name)
    with Image.open(raw) as src:
        img = src.convert("L" if semantic != "normal" else "RGB")
        if semantic == "albedo":
            mean = ImageStat.Stat(img).mean[0]
            img = img.point(lambda v: round(max(0, min(255, 222 + 1.12*(v-mean)))))
        img.thumbnail((768,768), Image.Resampling.LANCZOS)
        output = dest / f"linen-{semantic}.webp"
        img.save(output, quality=88, method=6)
    record["maps"][semantic] = {**item, "sha256":hashlib.sha256(data).hexdigest(),
                                "runtimeFile":output.name,"runtimeSha256":hashlib.sha256(output.read_bytes()).hexdigest()}
(dest/"linen-source.json").write_text(json.dumps(record, indent=2)+"\n", encoding="utf8")
