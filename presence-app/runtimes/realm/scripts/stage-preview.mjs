import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,readFile,cp} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {installPlaces} from '../integrations/places/assets.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
if(!process.argv[2])throw Error('Supply the presence-app directory in a clean staging export');
const target=path.resolve(process.argv[2]);
const output=path.join(target,'public/realm');
if(target===path.resolve(root,'../..'))throw Error('Use a staging export');
await mkdir(output);
const worlds=[];
for(const prefix of ['','integrations/places/']){
  const records=JSON.parse(execFileSync(process.env.REALM_PYTHON||'python',
    ['scripts/manifest.py','resolve','--worlds',prefix+'worlds','--contracts',prefix+'contracts'],
    {cwd:root,encoding:'utf8',maxBuffer:32*1024*1024}));
  for(const {world,fallback} of records){
    const {id,title,visibility}=world;
    if(visibility!=='public'||!['doltone','signal-room','pantry-kitchen','apex-garage'].includes(id))continue;
    worlds.push({id,title,visibility});
    await writeFile(path.join(output,id+'.json'),JSON.stringify(world));
    await writeFile(path.join(output,id+'.svg'),fallback);
  }
}
if(new Set(worlds.map(w=>w.id)).size!==4)throw Error('Missing destination');
await writeFile(path.join(output,'places.json'),JSON.stringify({worlds}));
await build({absWorkingDir:root,entryPoints:{app:'client/app.js'},outdir:output,
  external:['/ballroom/apex.js','/ballroom/doors.js'],define:{REALM_VISITOR_PREVIEW:'true'},
  format:'esm',splitting:true,bundle:true,minify:true,target:'es2022',chunkNames:'chunks/[name]-[hash]'});
const html=await readFile(path.join(root,'client/index.html'),'utf8');
await writeFile(path.join(output,'index.html'),html.replace('/realm.css','/realm/realm.css').replace('/app.js','/realm/app.js'));
await cp(path.join(root,'client/realm.css'),path.join(output,'realm.css'));
await cp(path.join(root,'assets'),path.join(target,'public/assets'),{recursive:true,force:false,errorOnExist:true});
await cp(path.join(root,'integrations/capture/THIRD-PARTY-NOTICES.txt'),path.join(output,'THIRD-PARTY-NOTICES.txt'));
const assets=new Map();
await installPlaces(assets);
for(const [name,value] of assets){
  const file=path.resolve(target,'public/ballroom','.'+name);
  if(!file.startsWith(path.resolve(target,'public/ballroom')+path.sep))throw Error('Unexpected path');
  await mkdir(path.dirname(file),{recursive:true});
  await writeFile(file,typeof value==='function'?await value():value,{flag:'wx'});
}
const config=JSON.parse(await readFile(path.join(target,'vercel.json'),'utf8'));
config.buildCommand='node runtimes/realm/scripts/preview-config.mjs && npm run build';
await writeFile(path.join(target,'vercel.json'),JSON.stringify(config));
console.log(worlds,assets.size);
