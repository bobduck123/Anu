"""Prepare anonymous A/B review boards without resizing either submitted frame."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
from random import SystemRandom

from PIL import Image, ImageDraw


def prepare(baseline: Path, candidate: Path, out: Path) -> None:
    if out.exists():
        raise FileExistsError(f"Choose a new review directory: {out}")
    out.mkdir(parents=True)
    key = {}
    for filename in sorted(baseline.glob("*.jpg")):
        match = candidate / filename.name
        if not match.is_file():
            key[filename.stem] = {"unmatched": "missing candidate"}
            continue
        inputs = [("baseline", filename), ("candidate", match)]
        SystemRandom().shuffle(inputs)
        with Image.open(inputs[0][1]) as first, Image.open(inputs[1][1]) as second:
            if first.size != second.size:
                key[filename.stem] = {"unmatched": "dimensions differ", "sizes": [first.size, second.size]}
                continue
            width, height = first.size
            board = Image.new("RGB", (width * 2, height + 30), "#161616")
            draw = ImageDraw.Draw(board)
            board.paste(first, (0, 30))
            board.paste(second, (width, 30))
            draw.text((10, 8), "A", fill="white")
            draw.text((width + 10, 8), "B", fill="white")
            board.save(out / f"{filename.stem}.png")
            key[filename.stem] = {
                side: {"source": label, "sha256": sha256(path.read_bytes()).hexdigest()}
                for side, (label, path) in zip(("A", "B"), inputs)
            }
    (out / "sealed-key.json").write_text(json.dumps(key, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.baseline, args.candidate, args.output)
