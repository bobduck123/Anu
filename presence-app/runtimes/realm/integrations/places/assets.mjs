// Only the opt-in local rehearsal composes these assets. The browser never
// receives the general demo registry or any private/custom pilot module.
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {demoProfileForSlug} from '../../../../lib/presence/demo/profiles.ts';

const here=fileURLToPath(new URL('.',import.meta.url));
const app=path.resolve(here,'../../../..');
const require=createRequire(path.join(app,'package.json'));
const rooms=[
  ['rooms-underground-dj','Sound room'],
  ['rooms-gallery-painter','Gallery'],
  ['rooms-material-carpenter','Material studio'],
  ['rooms-local-carpenter','Workshop'],
  ['rooms-community-healer','Sanctuary'],
  ['rooms-sharp-consultant','Office']
];

function approvedProfile([slug,kind]){
  const p=demoProfileForSlug(slug);
  if(!p||p.id>=0||p.slug!==slug||!p.metadata?.presence_dna||p.metadata.custom_presence)
    throw Error('Missing or unexpected local fixture');
  return {kind,slug,id:p.id,display_name:p.display_name,node_type:p.node_type,
    accent_color:p.accent_color,tagline:p.tagline,location_label:p.location_label,
    bio:p.bio,short_bio:p.short_bio,availability_status:p.availability_status,
    metadata:{presence_dna:p.metadata.presence_dna},
    works:(p.works??[]).filter(w=>w.is_visible!==false).map(({id,title,year,medium})=>({id,title,year,medium,is_visible:true})),
    services:(p.services??[]).filter(s=>s.is_visible!==false).map(({id,title,description,price_label,duration_label})=>
      ({id,title,description,price_label,duration_label,is_visible:true})),
    proof_items:(p.proof_items??[]).map(({title,outcome,testimonial})=>({title,outcome,testimonial})),
    media_embeds:[],links:[]};
}

export async function installPlaces(assets){
  const profiles=rooms.map(approvedProfile);
  const cssFile=path.join(app,'app/globals.css');
  const css=(await readFile(cssFile,'utf8')).replace('@import "tailwindcss";',
    '@import "tailwindcss" source(none);\n@source "../components/presence/world";\n@source "../components/presence/blueprints";\n@source "../components/presence/signatures";');
  const styles=await require('postcss')([require('@tailwindcss/postcss')({base:app,optimize:true})])
    .process(css,{from:cssFile,to:undefined,map:false});
  const result=await build({absWorkingDir:app,entryPoints:[path.join(here,'places.jsx')],write:false,
    format:'esm',bundle:true,minify:true,target:'es2022',jsx:'automatic',tsconfig:path.join(app,'tsconfig.json'),
    define:{'process.env.NODE_ENV':'"production"'},
    alias:{'next/link':path.join(here,'local-link.jsx'),'next/image':path.join(here,'local-image.jsx'),
      '@/components/portfolio/PublicEnquiryDialog':path.join(here,'local-link.jsx')}});
  assets.set('/places.css',styles.css.replaceAll(':root',':host')+'\n'+await readFile(path.join(here,'places.css'),'utf8'));
  assets.set('/places.js',result.outputFiles[0].contents);
  assets.set('/doors.js','const rooms='+JSON.stringify(profiles)+';\n'+await readFile(path.join(here,'doors.js'),'utf8'));
}
