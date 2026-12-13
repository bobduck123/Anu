import { build } from 'esbuild';
import { cp, mkdir, readdir, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = new URL('../dist/', import.meta.url);
await mkdir(dist, {recursive:true});
const result=await build({
  absWorkingDir:root, external:['/ballroom/doors.js','/ballroom/apex.js'], entryPoints:{app:'client/app.js','chunks/generateMeshBVH.worker':'node_modules/three-mesh-bvh/src/workers/generateMeshBVH.worker.js'}, bundle:true, splitting:true,
  format:'esm', target:'es2022', outdir:'dist', chunkNames:'chunks/[name]-[hash]',
  entryNames:'[dir]/[name]', minify:true, legalComments:'eof',metafile:true
});
for (const name of ['index.html','realm.css']) {
  await cp(new URL('../client/'+name, import.meta.url), new URL(name, dist));
}
await cp(new URL('../assets/', import.meta.url), new URL('assets/', dist), {recursive:true});
await cp(new URL('../integrations/capture/THIRD-PARTY-NOTICES.txt', import.meta.url), new URL('THIRD-PARTY-NOTICES.txt', dist));

// Repeated builds otherwise retain every superseded shader/renderer bundle.
// Only hashed esbuild chunks in this generated directory belong to this step.
const chunks=new URL('chunks/',dist);
for(const entry of await readdir(chunks,{withFileTypes:true})){
  if(entry.isFile() && /-[A-Z0-9]{8}\.js$/.test(entry.name) && !Object.hasOwn(result.metafile.outputs,'dist/chunks/'+entry.name)){
    await unlink(new URL(entry.name,chunks));
  }
}
