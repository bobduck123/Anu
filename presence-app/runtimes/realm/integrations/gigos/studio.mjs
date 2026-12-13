// Compose the pinned GigOS sources at startup. Never serve the source tree, its
// standalone dist, evidence, media or database from the shared realm.
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';

const here=fileURLToPath(new URL('.',import.meta.url));
const root=path.resolve(here,'../..');
const text=file=>readFile(file,'utf8');
const prefix='/ballroom';
const types={'.hdr':'application/octet-stream','.json':'application/json','.bin':'application/octet-stream','.glb':'model/gltf-binary','.webp':'image/webp','.html':'text/html','.js':'text/javascript','.css':'text/css'};

export async function studioAssets(pilot){
  const pins=JSON.parse(await text(path.join(here,'studio-source.json')));
  const sources=new Map();
  for(const [name,digest] of Object.entries(pins)){
    const bytes=await readFile(path.join(pilot,name));
    if(createHash('sha256').update(bytes).digest('hex')!==digest)
      throw Error('Review the changed GigOS source before using it in rehearsal: '+name);
    sources.set(name,bytes.toString('utf8'));
  }
  const client=path.join(root,'client');
  const html=await text(path.join(client,'index.html'));
  const request=html.match(/<dialog id="request"[\s\S]*?<\/dialog>/)[0];
  const formCSS=(await text(path.join(client,'realm.css'))).split('\n')
    .filter(line=>line.startsWith('#request')||line.startsWith('#walkthrough,#request')).join('\n');
  // The mount owns its relative URLs. Scope all event API, QR and share paths.
  // No changes to event validation, pricing, role checks or booking state.
  const port=s=>s.replaceAll('/api/',prefix+'/api/').replaceAll('${location.origin}', '${location.origin}'+prefix);
  const result=await build({
    absWorkingDir:root, external:['/ballroom/doors.js'], bundle:true,write:false,minify:true,format:'esm',target:'es2022',
    outdir:'studio',entryPoints:{app:path.join(pilot,'app/main.js'),fallback:path.join(pilot,'app/fallback.js'),
      guest:path.join(pilot,'app/guest.js'),styles:path.join(pilot,'app/styles.css'),'guest-styles':path.join(pilot,'app/guest.css')},
    plugins:[{name:'presence-event',setup(b){
      b.onResolve({filter:/^presence-shell$/},()=>({path:path.join(here,'studio-shell.js')}));
      b.onResolve({filter:/^three(\/|$)/},args=>args.pluginData==='realm-three'?undefined:b.resolve(args.path,{kind:args.kind,resolveDir:root,pluginData:'realm-three'}));
      b.onLoad({filter:/\.(js|css)$/},async({path:file})=>{
        const name=path.relative(pilot,file).split(path.sep).join('/');
        if(!name.startsWith('app/')&&!name.startsWith('engine/'))return;
        if(!sources.has(name))throw Error('Unpinned pilot input '+name);
        let contents=sources.get(name);
        if(name.startsWith('app/'))contents=port(contents);
        if(name==='app/main.js'){
          contents=contents.replace('if (!webglOK() || q.get("fallback") === "1") location.replace("./fallback.html");','');
          contents='import {sharedSetting,startDesign} from "presence-shell"; const presenceSetting=await sharedSetting();\n'+contents.replace('new DesignStore(initialDesign())','new DesignStore(startDesign(initialDesign(),presenceSetting,q))');
          contents+='\nimport {mountStudio} from "presence-shell"; mountStudio({ctx,store,saveDesign,openPanel,modeNav});';
        }
        if(name==='app/fallback.js')contents+='\nimport {mountPlan} from "presence-shell"; mountPlan();';
        if(name==='app/styles.css')contents+='\n'+formCSS+'\n'+await text(path.join(here,'studio.css'));
        return {contents,loader:name.endsWith('.css')?'css':'js'};
      });
    }}]
  });
  const assets=new Map(result.outputFiles.map(f=>['/'+path.basename(f.path),f.contents]));
  assets.set('/enter.js',`const c=document.createElement('canvas');
    let gl;try{gl=c.getContext('webgl2');}catch{}
    if(!gl||new URLSearchParams(location.search).get('fallback')==='1')location.replace('./fallback.html');
    else{gl.getExtension('WEBGL_lose_context')?.loseContext();import('./app.js').catch(()=>location.replace('./fallback.html'));}`);
  for(const name of ['index','fallback','upload','seat']){
    let body=sources.get('app/'+name+'.html').replaceAll('"/guest','"/ballroom/guest');
    if(name==='index'||name==='fallback'){
      body=body.replace('./app.js','./enter.js').replace('<title>','<title>Presence · ')
        .replace('</body>',request+'</body>');
    }
    assets.set('/'+name+'.html',body);
  }
  return assets;
}

export async function createStudio(directory=process.env.DOLTONE_PILOT||'C:/Dev/gig-os-doltone/venues/doltone-hyde-park',connections=false){
  const pilot=path.resolve(directory);
  const assets=await studioAssets(pilot);
  if(connections)await (await import('../places/assets.mjs')).installPlaces(assets);
  const {createApp,openStore}=await import(pathToFileURL(path.join(pilot,'server/server.mjs')));
  const mediaDir=await mkdtemp(path.join(tmpdir(),'presence-hyde-'));
  const db=openStore(':memory:');
  const eventService=createApp({db,mediaDir});
  return {
    connections,
    async serve(req,res,url){
      let route=url.pathname.slice(prefix.length);
      if(route.startsWith('/api/')){
        req.url=route+url.search;
        return eventService(req,res);
      }
      if(route==='/')route='/index.html';
      if(/^\/u\/[A-Za-z0-9_-]{24}$/.test(route))route='/upload.html';
      if(/^\/g\/[A-Za-z0-9_-]{24}$/.test(route))route='/seat.html';
      if(!assets.has(route)||req.method!=='GET'){res.writeHead(404);res.end();return;}
      let bytes=assets.get(route);
      if(typeof bytes==='function'){
        try{bytes=await bytes();}catch{res.writeHead(404);res.end();return;}
      }
      res.writeHead(200,{'content-type':types[path.extname(route)]+(/\.(glb|webp|bin|hdr)$/.test(route)?'':'; charset=utf-8'),'cache-control':'no-store',
        'permissions-policy':'camera=(), microphone=(), geolocation=(), payment=()',
        'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
      res.end(bytes);
    },
    async close(){
      db.close();
      if(path.dirname(mediaDir)===path.resolve(tmpdir())&&/^presence-hyde-[a-z0-9]{6}$/i.test(path.basename(mediaDir)))
        await rm(mediaDir,{force:true,recursive:true});
    }
  };
}
