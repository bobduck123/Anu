"""Turn baked light and reflection probes into runtime images: python source/encode.py <work folder> <output folder>"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
WORK, OUT = sys.argv[1:3]; peak = json.load(open(f'{OUT}/light.json'))['peak']
for name in ('interior', 'exterior', 'context'):
    v = np.load(f'{WORK}/light-{name}.npy').astype(np.float32)[::-1]; used = v.sum(-1) > 0
    # Edge-aware smoothing in log space removes the last sampling grain without softening contact shadows.
    g = np.log2(v + .004); lum = g.mean(-1)
    # Single bright or dark texels are sampling error: a real edge has neighbours on its own side.
    middle = nd.median_filter(lum, 5); odd = used & (np.abs(lum - middle) > .22) & (np.abs(nd.median_filter(lum, 3) - middle) < .12)
    smooth = np.stack([nd.median_filter(g[..., c], 5) for c in range(3)], -1); g = np.where(odd[..., None], smooth, g); lum = g.mean(-1)
    for step in (1, 2, 3):
        acc, wsum = np.zeros_like(g), np.zeros(lum.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                sh = (dy * step, dx * step); q = np.roll(g, sh, (0, 1)); w = np.exp(-((q.mean(-1) - lum) / .24) ** 2) * np.roll(used, sh, (0, 1)) * (1 if dx or dy else 1.5); acc += q * w[..., None]; wsum += w
        g = np.where(wsum[..., None] > 0, acc / np.maximum(wsum, 1e-6)[..., None], g); lum = g.mean(-1)
    v = np.maximum(2 ** g - .004, 0)
    if not used.all(): i = nd.distance_transform_edt(~used, return_distances=False, return_indices=True); v = v[i[0], i[1]]
    v = np.clip(v / peak[name], 0, 1); e = np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055)
    Image.fromarray((e * 255 + .5).astype(np.uint8)).save(f'{OUT}/light-{name}.webp', quality=92, method=6); print(name, v.shape, 'used', round(used.mean(), 2), 'median', np.round(np.median(v[used], 0) * peak[name], 3), 'p99', np.round(np.percentile(v[used], 99, axis=0) * peak[name], 2), os.path.getsize(f'{OUT}/light-{name}.webp') // 1024, 'KB')
for n in ('inside', 'outside'):
    open(f'{OUT}/env-{n}.hdr', 'wb').write(open(f'{WORK}/env-{n}.hdr', 'rb').read())
