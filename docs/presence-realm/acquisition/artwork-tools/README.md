# Rebuilding the venue artwork

These scripts rebuild six locally served venue files. Run the scripts in this directory with originals under `assets/`. Generated art goes into `output/`. `venue-provenance.json` lists the source names, URLs and SHA-256 digests. The acquisition workspace contains the original inputs. Keep the original sources from each supplier, including the additional alpha images. The Jacaranda source buffer is 208,307,808 bytes.

The reference workstation used Node 24.12.0, Pillow 12.1.1, glTF Transform 4.5.1, Three 0.187.0 and Chromium 147.0.7727.15. The lockfile covers the Node asset pipeline. Set `ESBUILD_MODULE` and `PLAYWRIGHT_MODULE` to the paths of local esbuild and Playwright packages for the single orthographic tree bake. The product has esbuild 0.25.12. The source GLBs, RGBE files and textures undergo the same read-only conversions regardless of runtime lighting.

```sh
npm ci --ignore-scripts
python rasters.py raster
node prepare-botanical.mjs
python prepare-cut-atlas.py
node prepare-cut.mjs
node prepare-rose.mjs
node prepare-tree.mjs
node prepare-outlook.mjs assets/autumn_forest_04_2k.hdr assets/forest.ppm
node prepare-outlook.mjs assets/kloofendal_48d_partly_cloudy_1k.hdr assets/sky.ppm
python rasters.py panorama
node bake-tree-card.mjs
python rasters.py silhouette
```

The botanical keeps the small variant and combines the original diffuse image and alpha. The flower mesh uses a 220-colour RGBA palette. The rose keeps the source shape, UVs and 512px base/normal maps. The tree retains simplified original wood geometry and samples its actual canopy into 3,337 clusters of photographed leaves. Four nearby trees retain 3D volume. Four background trees use a lower-cost silhouette generated in a transparent orthographic render. The dome blends the sky and horizon with forest below. The park layout, sky and weather are illustrative.

The pure geometry and image outputs can be checked using the runtime SHA-256 values. Different browser or GPU versions can change individual pixels in the orthographic canopy silhouette. The original input files and source hashes remain authoritative for that bake.

The cut-botanical GLB contains two periwinkle, two stinkkruid and two gazania specimen meshes. The simplified stems retain their source shapes, UVs, photographed colour and opacity. The runtime combines the stems into a low guest compote, a taller urn and a trailing bridal arrangement. Flower selection and season are illustrative. The adjacent production runtime has a separate three-channel rough-linen recipe in `scripts/prepare-linen.py` and its own source/output digests in `assets/linen-source.json`.
